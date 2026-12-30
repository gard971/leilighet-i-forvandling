import { useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAction } from "@/hooks/use-action";
import { COLORS } from "@/lib/constants";
import { saveFloorplan } from "@/lib/floorplan.functions";
import { SNAP_DISTANCE, snapCorner } from "@/lib/snap";
import type { DoorOpening, Floorplan, Point, Room } from "@/lib/types";
import { fileUrl } from "@/lib/upload";

export interface EditRoom {
  key: string;
  id: string | null;
  name: string;
  color: string;
  polygon: Point[] | null;
}

const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)) * 10) / 10;
const points = (poly: Point[]) => poly.map(([x, y]) => `${x},${y}`).join(" ");

function center(poly: Point[]): Point {
  const sum = poly.reduce<Point>((acc, [x, y]) => [acc[0] + x, acc[1] + y], [0, 0]);
  return [sum[0] / poly.length, sum[1] / poly.length];
}

const DEFAULT_POLYGON: Point[] = [
  [35, 35],
  [65, 35],
  [65, 65],
  [35, 65],
];

/** The floor plan with rooms you can tap. Pinch or scroll to zoom, drag to move. */
export function FloorplanView({ plan, rooms, openTasks }: { plan: Floorplan; rooms: Room[]; openTasks: Record<string, number> }) {
  const navigate = useNavigate();
  const down = useRef<{ x: number; y: number } | null>(null);
  const drawn = rooms.filter((r) => r.polygon);

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <TransformWrapper minScale={1} maxScale={6} doubleClick={{ disabled: true }}>
        <TransformComponent wrapperStyle={{ width: "100%", touchAction: "none" }} contentStyle={{ width: "100%" }}>
          <div className="relative w-full" style={{ aspectRatio: `${plan.width} / ${plan.height}` }}>
            <img src={fileUrl(plan.fileId)} alt="Plantegning av boligen" className="absolute inset-0 size-full" draggable={false} />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
              {drawn.map((r) => (
                <polygon
                  key={r.id}
                  points={points(r.polygon ?? [])}
                  fill={r.color}
                  fillOpacity={0.28}
                  stroke={r.color}
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className="cursor-pointer"
                  role="link"
                  aria-label={`Åpne ${r.name}`}
                  onPointerDown={(e) => {
                    down.current = { x: e.clientX, y: e.clientY };
                  }}
                  onClick={(e) => {
                    const d = down.current;
                    if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
                    void navigate({ to: "/rom/$roomId", params: { roomId: r.id } });
                  }}
                />
              ))}
              {(plan.doors ?? []).map((d, i) => <line key={`door-${i}`} x1={d.start[0]} y1={d.start[1]} x2={d.end[0]} y2={d.end[1]} stroke="currentColor" strokeWidth={5} vectorEffect="non-scaling-stroke" className="pointer-events-none text-foreground" />)}
            </svg>
            {drawn.map((r) => {
              const [cx, cy] = center(r.polygon ?? []);
              const count = openTasks[r.id] ?? 0;
              return (
                <div
                  key={r.id}
                  className="pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-full bg-card/95 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-foreground shadow-card"
                  style={{ left: `${cx}%`, top: `${cy}%` }}
                >
                  {r.name}
                  {count > 0 ? (
                    <span className="rounded-full bg-brand px-1.5 text-[10px] text-brand-foreground" aria-label={`${count} åpne gjøremål`}>
                      {count}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </TransformComponent>
      </TransformWrapper>
    </div>
  );
}

export function RoomLinks({ rooms, openTasks }: { rooms: Room[]; openTasks: Record<string, number> }) {
  if (rooms.length === 0) return null;
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      {rooms.map((r) => (
        <li key={r.id}>
          <Link to="/rom/$roomId" params={{ roomId: r.id }} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
            <span className="size-3 rounded-full" style={{ backgroundColor: r.color }} />
            <span className="truncate text-base font-medium text-foreground">{r.name}</span>
            <span className="text-sm text-muted-foreground">{openTasks[r.id] ?? 0} gjøremål</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Review and adjust rooms on the plan: rename, remove, add, and drag corners or whole areas. */
export function FloorplanEditor({
  image,
  initial,
  notice,
  onClose,
}: {
  image: Floorplan;
  initial: EditRoom[];
  notice: string | null;
  onClose: () => void;
}) {
  const [rooms, setRooms] = useState<EditRoom[]>(initial);
  const [doors, setDoors] = useState<DoorOpening[]>(image.doors ?? []);
  const doorDrag = useRef<{ index: number; end: "start" | "end" } | null>(null);
  const [selected, setSelected] = useState<string | null>(initial.find((r) => r.polygon)?.key ?? null);
  const box = useRef<HTMLDivElement>(null);
  // raw is where the finger is, before the corner is straightened against its neighbours.
  const drag = useRef<{ key: string; index: number | null; last: Point; raw: Point | null } | null>(null);
  const [snap, setSnap] = useState(true);
  const save = useAction(saveFloorplan, [["rooms"], ["floorplan"]]);

  const toPct = (e: React.PointerEvent): Point => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return [0, 0];
    return [((e.clientX - rect.left) / rect.width) * 100, ((e.clientY - rect.top) / rect.height) * 100];
  };

  const patch = (key: string, change: Partial<EditRoom>) =>
    setRooms((list) => list.map((r) => (r.key === key ? { ...r, ...change } : r)));

  function startDrag(e: React.PointerEvent, key: string, index: number | null) {
    e.stopPropagation();
    e.preventDefault();
    setSelected(key);
    const corner = index === null ? undefined : rooms.find((r) => r.key === key)?.polygon?.[index];
    drag.current = { key, index, last: toPct(e), raw: corner ? [corner[0], corner[1]] : null };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }

  function onMove(e: React.PointerEvent) {
    const movingDoor = doorDrag.current;
    if (movingDoor) {
      const p = toPct(e).map(clamp) as Point;
      setDoors((list) => list.map((d, i) => i === movingDoor.index ? { ...d, [movingDoor.end]: p } : d));
      return;
    }
    const d = drag.current;
    if (!d) return;
    const now = toPct(e);
    const dx = now[0] - d.last[0];
    const dy = now[1] - d.last[1];
    d.last = now;
    if (d.index !== null && d.raw) {
      d.raw = [d.raw[0] + dx, d.raw[1] + dy];
      const target: Point = [clamp(d.raw[0]), clamp(d.raw[1])];
      const index = d.index;
      setRooms((list) =>
        list.map((r) => {
          if (r.key !== d.key || !r.polygon) return r;
          const poly = r.polygon;
          const neighbours = [poly[(index - 1 + poly.length) % poly.length], poly[(index + 1) % poly.length]].filter(
            (p): p is Point => p !== undefined,
          );
          const point = snap ? snapCorner(target, neighbours, SNAP_DISTANCE) : target;
          return { ...r, polygon: poly.map((p, i): Point => (i === index ? point : p)) };
        }),
      );
      return;
    }
    setRooms((list) =>
      list.map((r) => {
        if (r.key !== d.key || !r.polygon) return r;
        const polygon = r.polygon.map(([x, y], i): Point =>
          d.index === null || d.index === i ? [clamp(x + dx), clamp(y + dy)] : [x, y],
        );
        return { ...r, polygon };
      }),
    );
  }

  function addCorner(room: EditRoom) {
    if (!room.polygon) return;
    const poly = room.polygon;
    let best = 0;
    let longest = -1;
    poly.forEach(([x, y], i) => {
      const [nx, ny] = poly[(i + 1) % poly.length] ?? [x, y];
      const len = Math.hypot(nx - x, ny - y);
      if (len > longest) {
        longest = len;
        best = i;
      }
    });
    const [ax, ay] = poly[best] ?? [0, 0];
    const [bx, by] = poly[(best + 1) % poly.length] ?? [0, 0];
    const next = [...poly];
    next.splice(best + 1, 0, [clamp((ax + bx) / 2), clamp((ay + by) / 2)]);
    patch(room.key, { polygon: next });
  }

  function addRoom() {
    const key = crypto.randomUUID();
    const color = COLORS[rooms.length % COLORS.length] ?? COLORS[0];
    setRooms((list) => [...list, { key, id: null, name: "", color, polygon: DEFAULT_POLYGON }]);
    setSelected(key);
  }

  function removeRoom(room: EditRoom) {
    // A room that already exists keeps its tasks; only its area on the plan is removed.
    if (room.id) patch(room.key, { polygon: null });
    else setRooms((list) => list.filter((r) => r.key !== room.key));
    if (selected === room.key) setSelected(null);
  }

  const drawn = rooms.filter((r) => r.polygon);
  const ready = drawn.filter((r) => r.name.trim());
  const unnamed = drawn.length - ready.length;
  const active = rooms.find((r) => r.key === selected);

  return (
    <div className="grid gap-4 px-4">
      {notice ? <p className="rounded-2xl bg-brand-soft px-4 py-3 text-sm text-foreground">{notice}</p> : null}
      <div
        ref={box}
        className="relative w-full overflow-hidden rounded-2xl border border-border bg-card shadow-card select-none"
        style={{ aspectRatio: `${image.width} / ${image.height}` }}
        onPointerMove={onMove}
        onPointerUp={() => { drag.current = null; doorDrag.current = null; }}
        onPointerCancel={() => { drag.current = null; doorDrag.current = null; }}
      >
        <img src={fileUrl(image.fileId)} alt="Plantegning" className="absolute inset-0 size-full" draggable={false} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
          {drawn.map((r) => (
            <polygon
              key={r.key}
              points={points(r.polygon ?? [])}
              fill={r.color}
              fillOpacity={r.key === selected ? 0.4 : 0.22}
              stroke={r.color}
              strokeWidth={r.key === selected ? 3 : 2}
              vectorEffect="non-scaling-stroke"
              style={{ touchAction: r.key === selected ? "none" : "auto", cursor: "move" }}
              aria-label={`Felt for ${r.name || "rom uten navn"}`}
              onPointerDown={(e) => (r.key === selected ? startDrag(e, r.key, null) : setSelected(r.key))}
            />
          ))}
        </svg>
        {doors.map((door, i) => <svg key={`door-line-${i}`} viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full">
          <line x1={door.start[0]} y1={door.start[1]} x2={door.end[0]} y2={door.end[1]} stroke="currentColor" strokeWidth={6} vectorEffect="non-scaling-stroke" className="text-foreground" />
        </svg>)}
        {doors.flatMap((door, i) => (["start", "end"] as const).map((end) => <button key={`${i}-${end}`} type="button" aria-label={`Dør ${i + 1}, ${end === "start" ? "startpunkt" : "sluttpunkt"}`} className="absolute z-10 size-6 -translate-x-1/2 -translate-y-1/2 touch-none rounded border-2 border-card bg-primary shadow-card" style={{ left: `${door[end][0]}%`, top: `${door[end][1]}%` }}
          onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); doorDrag.current = { index: i, end }; e.currentTarget.setPointerCapture(e.pointerId); }}
          onKeyDown={(e) => { const delta = ({ ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] } as Record<string, Point>)[e.key]; if (!delta) return; e.preventDefault(); setDoors((list) => list.map((d, j) => j === i ? { ...d, [end]: [clamp(d[end][0] + delta[0]), clamp(d[end][1] + delta[1])] } : d)); }} />))}
        {drawn.map((r) => {
          const [cx, cy] = center(r.polygon ?? []);
          return (
            <div
              key={r.key}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-card/95 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-foreground"
              style={{ left: `${cx}%`, top: `${cy}%` }}
            >
              {r.name || "Uten navn"}
            </div>
          );
        })}
        {active?.polygon?.map(([x, y], i) => (
          <div
            key={i}
            role="slider"
            aria-label={`Hjørne ${i + 1}`}
            aria-valuenow={Math.round(x)}
            tabIndex={0}
            className="absolute size-7 -translate-x-1/2 -translate-y-1/2 touch-none rounded-full border-2 border-card shadow-card"
            style={{ left: `${x}%`, top: `${y}%`, backgroundColor: active.color, cursor: "grab" }}
            onPointerDown={(e) => startDrag(e, active.key, i)}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Trykk på et felt for å velge det. Dra i feltet for å flytte det, eller i hjørnene for å endre formen.</p>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3">
        <label htmlFor="snap-corners" className="min-w-0 text-sm">
          <span className="font-semibold text-foreground">Rett opp hjørner</span>
          <span className="block text-xs text-muted-foreground">Hjørnet fester seg på linje med de to nabohjørnene når du er nær.</span>
        </label>
        <Switch id="snap-corners" checked={snap} onCheckedChange={setSnap} />
      </div>

      <section className="grid gap-2 rounded-2xl border border-border bg-card p-3">
        <h2 className="text-sm font-semibold">Døråpninger ({doors.length})</h2>
        <p className="text-xs text-muted-foreground">Dra de firkantede punktene til endene av åpningen langs veggen. Dørsving tegnes ikke.</p>
        {doors.map((_, i) => <div key={i} className="flex items-center justify-between text-sm"><span>Dør {i + 1}</span><Button type="button" variant="ghost" aria-label={`Fjern dør ${i + 1}`} onClick={() => setDoors((list) => list.filter((_, j) => j !== i))}>Fjern</Button></div>)}
        <Button type="button" variant="outline" disabled={doors.length >= 120} onClick={() => { const poly = active?.polygon; const a = poly?.[0], b = poly?.[1]; const start: Point = a && b ? [a[0] + (b[0] - a[0]) * 0.4, a[1] + (b[1] - a[1]) * 0.4] : [45, 50]; const end: Point = a && b ? [a[0] + (b[0] - a[0]) * 0.6, a[1] + (b[1] - a[1]) * 0.6] : [55, 50]; setDoors((list) => [...list, { start, end }]); }}>Legg til døråpning</Button>
      </section>
      <ul className="grid gap-2">
        {rooms.map((r) => (
          <li
            key={r.key}
            className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border bg-card p-2 ${r.key === selected ? "border-primary" : "border-border"}`}
          >
            <button type="button" aria-label={`Velg ${r.name || "rom"}`} onClick={() => setSelected(r.key)} className="size-6 rounded-full" style={{ backgroundColor: r.color }} />
            <Input
              value={r.name}
              onChange={(e) => patch(r.key, { name: e.target.value })}
              onFocus={() => setSelected(r.key)}
              placeholder="Navn på rommet"
              aria-label="Romnavn"
              className="h-10 text-base"
            />
            {r.polygon ? (
              <span className="flex items-center">
                {r.key === selected ? (
                  <Button type="button" variant="ghost" size="sm" onClick={() => addCorner(r)}>
                    + hjørne
                  </Button>
                ) : null}
                <Button type="button" variant="ghost" size="icon" aria-label={`Fjern ${r.name || "rom"} fra plantegningen`} onClick={() => removeRoom(r)}>
                  <Trash2 className="size-4" />
                </Button>
              </span>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  patch(r.key, { polygon: DEFAULT_POLYGON });
                  setSelected(r.key);
                }}
              >
                Tegn inn
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" className="h-12 justify-start gap-2 border-dashed bg-card text-base" onClick={addRoom}>
        <Plus className="size-5 text-brand" /> Legg til rom
      </Button>
      {unnamed > 0 ? <p className="text-sm text-destructive">Gi alle rommene på tegningen et navn før du lagrer.</p> : null}
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="outline" size="lg" onClick={onClose}>
          Avbryt
        </Button>
        <Button
          type="button"
          size="lg"
          disabled={save.isPending || unnamed > 0}
          onClick={() =>
            save.mutate(
              {
                fileId: image.fileId,
                width: image.width,
                height: image.height,
                doors,
                rooms: ready.map((r) => ({ id: r.id, name: r.name.trim(), polygon: r.polygon })),
              },
              { onSuccess: onClose },
            )
          }
        >
          Lagre plantegning
        </Button>
      </div>
    </div>
  );
}
