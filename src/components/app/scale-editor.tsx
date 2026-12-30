import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAction } from "@/hooks/use-action";
import { saveScale } from "@/lib/floorplan.functions";
import type { Floorplan, Point, Room } from "@/lib/types";
import { fileUrl } from "@/lib/upload";

const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;
const number = (text: string) => Number(text.trim().replace(",", "."));

/** Starts on the longest drawn wall: the longer the measured wall, the smaller the error elsewhere. */
function longestWall(plan: Floorplan, rooms: Room[]): [Point, Point] {
  const ratio = plan.width / plan.height;
  let best: [Point, Point] = [[30, 50], [70, 50]];
  let longest = 0;
  for (const room of rooms) {
    const poly = room.polygon ?? [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      if (!b) return;
      const length = Math.hypot((b[0] - a[0]) * ratio, b[1] - a[1]);
      if (length > longest) { longest = length; best = [[a[0], a[1]], [b[0], b[1]]]; }
    });
  }
  return best;
}

/** Measure one wall: drag the two points to its ends and type the real length. */
export function ScaleEditor({ plan, rooms, onClose }: { plan: Floorplan; rooms: Room[]; onClose: () => void }) {
  const saved = plan.design?.scale;
  const [ends, setEnds] = useState<[Point, Point]>(() => (saved ? [saved.a, saved.b] : longestWall(plan, rooms)));
  const [meters, setMeters] = useState(saved ? String(saved.meters).replace(".", ",") : "");
  const [ceiling, setCeiling] = useState(String(plan.design?.ceiling ?? 2.4).replace(".", ","));
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<0 | 1 | null>(null);
  const save = useAction(saveScale, [["floorplan"]]);
  const m = number(meters), c = number(ceiling);
  const metersOk = Number.isFinite(m) && m >= 0.3 && m <= 100;
  const ceilingOk = Number.isFinite(c) && c >= 1.8 && c <= 6;
  const ratio = plan.width / plan.height;
  const apart = Math.hypot((ends[1][0] - ends[0][0]) * ratio, ends[1][1] - ends[0][1]) > 2;

  const move = (index: 0 | 1, p: Point) => setEnds((list) => (index === 0 ? [p, list[1]] : [list[0], p]));

  return (
    <div className="grid gap-4 px-4">
      <p className="rounded-2xl bg-brand-soft px-4 py-3 text-sm text-foreground">
        Dra de to punktene til hver sin ende av en vegg du vet lengden på, og skriv inn lengden. Velg gjerne en lang vegg – da blir resten mest nøyaktig.
      </p>
      <div
        ref={box}
        className="relative w-full touch-none overflow-hidden rounded-2xl border border-border bg-card shadow-card select-none"
        style={{ aspectRatio: `${plan.width} / ${plan.height}` }}
        onPointerMove={(e) => {
          const rect = box.current?.getBoundingClientRect();
          if (drag.current === null || !rect) return;
          move(drag.current, [clamp(((e.clientX - rect.left) / rect.width) * 100), clamp(((e.clientY - rect.top) / rect.height) * 100)]);
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
      >
        <img src={fileUrl(plan.fileId)} alt="Plantegning" className="absolute inset-0 size-full" draggable={false} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full text-primary">
          <line x1={ends[0][0]} y1={ends[0][1]} x2={ends[1][0]} y2={ends[1][1]} stroke="currentColor" strokeWidth={4} vectorEffect="non-scaling-stroke" />
        </svg>
        {([0, 1] as const).map((i) => (
          <button
            key={i}
            type="button"
            aria-label={i === 0 ? "Målepunkt 1" : "Målepunkt 2"}
            className="absolute size-8 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full border-2 border-card bg-primary shadow-card"
            style={{ left: `${ends[i][0]}%`, top: `${ends[i][1]}%` }}
            onPointerDown={(e) => { e.preventDefault(); drag.current = i; e.currentTarget.setPointerCapture(e.pointerId); }}
            onKeyDown={(e) => {
              const delta = ({ ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] } as Record<string, Point>)[e.key];
              if (!delta) return;
              e.preventDefault();
              move(i, [clamp(ends[i][0] + delta[0]), clamp(ends[i][1] + delta[1])]);
            }}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-sm font-medium text-foreground">
          Lengde på veggen (meter)
          <Input inputMode="decimal" value={meters} onChange={(e) => setMeters(e.target.value)} placeholder="f.eks. 4,2" className="h-11 text-base" />
        </label>
        <label className="grid gap-1 text-sm font-medium text-foreground">
          Takhøyde (meter)
          <Input inputMode="decimal" value={ceiling} onChange={(e) => setCeiling(e.target.value)} className="h-11 text-base" />
        </label>
      </div>
      {meters.trim() && !metersOk ? <p className="text-sm text-destructive">Lengden må være mellom 0,3 og 100 meter.</p> : null}
      {!ceilingOk ? <p className="text-sm text-destructive">Takhøyden må være mellom 1,8 og 6 meter.</p> : null}
      {!apart ? <p className="text-sm text-destructive">Dra punktene lenger fra hverandre.</p> : null}
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="outline" size="lg" onClick={onClose}>Avbryt</Button>
        <Button
          type="button"
          size="lg"
          disabled={save.isPending || !metersOk || !ceilingOk || !apart}
          onClick={() => save.mutate({ scale: { a: ends[0], b: ends[1], meters: m }, ceiling: c }, { onSuccess: onClose })}
        >
          Lagre målestokk
        </Button>
      </div>
    </div>
  );
}
