import { z } from "zod";
import { q } from "./db.server";
import type { DoorOpening, Point } from "./types";

export interface ScannedRoom {
  name: string;
  polygon: Point[];
}

export type ScanResult =
  | { ok: true; rooms: ScannedRoom[]; doors: DoorOpening[] }
  | { ok: false; reason: "no_key" | "failed" | "limit" };

const scanPoint = z.tuple([z.number().min(0).max(1000), z.number().min(0).max(1000)]);
const schema = z.object({
  doors: z.array(z.object({ start: scanPoint, end: scanPoint })).max(120).default([]),
  rooms: z.array(
    z.object({
      name: z.string().min(1).max(60),
      polygon: z.array(z.tuple([z.number().min(0).max(1000), z.number().min(0).max(1000)])).min(3).max(40),
    }),
  ),
});

const PROMPT = `Du får et bilde av en plantegning for en bolig. Finn hvert rom (stue, kjøkken, soverom, bad, gang, bod, balkong osv.).
Svar KUN med JSON på formen {"rooms":[{"name":"Stue","polygon":[[x,y],[x,y],...]}],"doors":[{"start":[x,y],"end":[x,y]}]}.
- name: romnavnet slik det står på tegningen, på norsk. Mangler navn, gi et passende norsk navn. Like navn nummereres (Soverom 1, Soverom 2).
- polygon: hjørnene til rommets gulvflate i rekkefølge på en normalisert skala fra 0 til 1000 for HELE bildet, inkludert hvite marger. x = vannrett posisjon / hele bildets bredde * 1000, y = loddrett posisjon / hele bildets høyde * 1000. Hvert punkt er [x,y], ALDRI [y,x]. Øverst til venstre er [0,0], nederst til høyre er [1000,1000], midten er [500,500]. Ikke bruk piksler eller prosent (0–100), og ikke regn fra et utsnitt av bildet. Bruk 4-8 punkter per rom og følg veggene; bruk flere hjørner for rom som ikke er firkantede.
- doors: Finn døråpningene som er synlige på tegningen. start og end er de to endene av selve åpningen langs veggen, på nøyaktig samme 0–1000-skala og [x,y]-rekkefølge som rommene. Ikke bruk dørbladet eller buen for dørsving som åpning. Ikke gjett åpninger som ikke er synlige. Ingen dørsving, vinduer eller møbler. Mangler dører, svar med en tom doors-liste.`;

// The editor uses percentages; the model is explicitly asked for a 0–1000 scale.
const toPercent = (n: number) => Math.round(n) / 10;

/** Reads a floor plan image with the household's own AI provider key (OpenAI-compatible API). */
export async function scanFloorplan(homeId: string, fileId: string): Promise<ScanResult> {
  const key = process.env["AI_API_KEY"];
  if (!key) return { ok: false, reason: "no_key" };
  const base = (process.env["AI_BASE_URL"] ?? "https://generativelanguage.googleapis.com/v1beta/openai").replace(/\/$/, "");
  const model = process.env["AI_MODEL"] ?? "gemini-3.5-flash-lite";
  const rows = await q<{ mime: string; data: Uint8Array }>(
    `select mime, data from files where id = $1 and home_id = $2`,
    [fileId, homeId],
  );
  const file = rows[0];
  if (!file) return { ok: false, reason: "failed" };
  const dataUrl = `data:${file.mime};base64,${Buffer.from(file.data).toString("base64")}`;
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: PROMPT },
              { type: "image_url", image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) {
      console.error(`Floor plan scan failed [${res.status}]: ${await res.text()}`);
      return { ok: false, reason: "failed" };
    }
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = json.choices?.[0]?.message?.content ?? "";
    // Opt-in only: the response may contain private room names and coordinates.
    if (process.env["AI_SCAN_DEBUG"] === "1") console.info("Floor plan scan raw response:", content);
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    const parsed = schema.parse(JSON.parse(content.slice(start, end + 1)));
    return {
      ok: true,
      doors: parsed.doors.map((d) => ({ start: [toPercent(d.start[0]), toPercent(d.start[1])], end: [toPercent(d.end[0]), toPercent(d.end[1])] })),
      rooms: parsed.rooms.map((r) => ({
        name: r.name,
        polygon: r.polygon.map(([x, y]): Point => [toPercent(x), toPercent(y)]),
      })),
    };
  } catch (err) {
    console.error("Floor plan scan failed", err);
    return { ok: false, reason: "failed" };
  }
}
