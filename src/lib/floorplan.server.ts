import { z } from "zod";
import { q } from "./db.server";
import type { Point } from "./types";

export interface ScannedRoom {
  name: string;
  polygon: Point[];
}

export type ScanResult =
  | { ok: true; rooms: ScannedRoom[] }
  | { ok: false; reason: "no_key" | "failed" };

const schema = z.object({
  rooms: z.array(
    z.object({
      name: z.string().min(1).max(60),
      polygon: z.array(z.tuple([z.number(), z.number()])).min(3).max(40),
    }),
  ),
});

const PROMPT = `Du får et bilde av en plantegning for en bolig. Finn hvert rom (stue, kjøkken, soverom, bad, gang, bod, balkong osv.).
Svar KUN med JSON på formen {"rooms":[{"name":"Stue","polygon":[[x,y],[x,y],...]}]}.
- name: romnavnet slik det står på tegningen, på norsk. Mangler navn, gi et passende norsk navn. Like navn nummereres (Soverom 1, Soverom 2).
- polygon: hjørnene til rommets gulvflate i rekkefølge, som prosent av bildets bredde (x) og høyde (y), tall mellom 0 og 100, med origo øverst til venstre. Bruk 4-8 punkter per rom og følg veggene.
Ikke ta med annet enn rom.`;

const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;

/** Reads a floor plan image with the household's own AI provider key (OpenAI-compatible API). */
export async function scanFloorplan(homeId: string, fileId: string): Promise<ScanResult> {
  const key = process.env["AI_API_KEY"];
  if (!key) return { ok: false, reason: "no_key" };
  const base = (process.env["AI_BASE_URL"] ?? "https://generativelanguage.googleapis.com/v1beta/openai").replace(/\/$/, "");
  const model = process.env["AI_MODEL"] ?? "gemini-2.5-flash";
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
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    const parsed = schema.parse(JSON.parse(content.slice(start, end + 1)));
    return {
      ok: true,
      rooms: parsed.rooms.map((r) => ({
        name: r.name,
        polygon: r.polygon.map(([x, y]): Point => [clamp(x), clamp(y)]),
      })),
    };
  } catch (err) {
    console.error("Floor plan scan failed", err);
    return { ok: false, reason: "failed" };
  }
}
