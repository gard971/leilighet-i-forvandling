import { Component, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Color, DoubleSide, Object3D, Plane, Shape, Vector3, type InstancedMesh, type PerspectiveCamera } from "three";
import type { OrbitControls as Controls } from "three-stdlib";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAction } from "@/hooks/use-action";
import { saveFurniture, saveWallPaint } from "@/lib/floorplan.functions";
import { joinRoomWalls, modelFrame, modelWallSegments, pointInPolygon, polygonArea, snapToWall, standPoint, wallFaces, wallPieces } from "@/lib/floorplan-geometry";
import { FURNITURE, furnitureType } from "@/lib/furniture";
import { PAINTS } from "@/lib/paints";
import type { Floorplan, FurnitureItem, Point, Room, WallPaint } from "@/lib/types";

const WALL = "#eee5d5";
const WOOD_FLOOR = "#c8a67c";
const LOW_WALL = 0.65;
const WALL_THICKNESS = 0.12;

class ModelBoundary extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? <p role="alert" className="p-6 text-sm">3D-visningen kunne ikke startes på denne enheten. Bruk 2D-visningen.</p> : this.props.children; }
}

interface Box { x: number; y: number; z: number; w: number; h: number; d: number; rot: number; color: string }
type Pointer = (e: ThreeEvent<PointerEvent>) => void;

/** Every box in one draw call, each with its own colour. */
function Boxes({ boxes, onClick, onPointerDown, onPointerMove, onPointerUp }: { boxes: Box[]; onClick?: (e: ThreeEvent<MouseEvent>) => void; onPointerDown?: Pointer; onPointerMove?: Pointer; onPointerUp?: Pointer }) {
  const mesh = useRef<InstancedMesh>(null);
  const { invalidate } = useThree();
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const object = new Object3D(), color = new Color();
    boxes.forEach((b, i) => {
      object.position.set(b.x, b.y + b.h / 2, b.z);
      object.rotation.set(0, b.rot, 0);
      object.scale.set(b.w, b.h, b.d);
      object.updateMatrix();
      m.setMatrixAt(i, object.matrix);
      m.setColorAt(i, color.set(b.color));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    invalidate();
  }, [boxes, invalidate]);
  if (!boxes.length) return null;
  const events = { ...(onClick ? { onClick } : {}), ...(onPointerDown ? { onPointerDown } : {}), ...(onPointerMove ? { onPointerMove } : {}), ...(onPointerUp ? { onPointerUp } : {}) };
  return <instancedMesh ref={mesh} args={[undefined, undefined, boxes.length]} key={boxes.length} {...events}>
    <boxGeometry />
    <meshStandardMaterial roughness={0.9} />
  </instancedMesh>;
}

function Ready({ host }: { host: React.RefObject<HTMLDivElement | null> }) {
  const frames = useRef(0);
  const { invalidate, gl, scene, camera } = useThree();
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __three: { gl, scene, camera } });
    return () => { if (import.meta.env.DEV) Reflect.deleteProperty(window, "__three"); };
  }, [gl, scene, camera]);
  useFrame(() => {
    frames.current++;
    if (frames.current === 1) invalidate();
    if (frames.current === 2) host.current?.setAttribute("data-scene-ready", "true");
  });
  return null;
}

const LOOK_SPEED = 0.005;
const WALK_SPEED = 4;

/** Standing in a room: drag to look around, and walk towards the floor point in `walk`. */
function Look({ at, eye, home, walk, busy }: { at: Point; eye: number; home: [number, number, number]; walk: React.RefObject<Point | null>; busy: React.RefObject<boolean> }) {
  const { camera, gl, invalidate } = useThree();
  const view = useRef({ yaw: 0, pitch: 0 });
  useEffect(() => {
    const cam = camera as PerspectiveCamera;
    cam.fov = 75;
    cam.rotation.order = "YXZ";
    cam.updateProjectionMatrix();
    const el = gl.domElement;
    let last: { x: number; y: number; id: number } | null = null;
    const down = (e: PointerEvent) => { last = { x: e.clientX, y: e.clientY, id: e.pointerId }; };
    const move = (e: PointerEvent) => {
      if (!last || last.id !== e.pointerId) return;
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      last.x = e.clientX; last.y = e.clientY;
      if (busy.current) return;
      view.current.yaw += dx * LOOK_SPEED;
      view.current.pitch = Math.max(-1.2, Math.min(1.2, view.current.pitch + dy * LOOK_SPEED));
      invalidate();
    };
    const up = () => { last = null; };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      cam.fov = 45;
      cam.rotation.order = "XYZ";
      cam.position.set(...home);
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix();
    };
  }, [camera, gl, invalidate, busy, home]);
  const [ax, az] = at;
  useEffect(() => {
    camera.position.set(ax, eye, az);
    walk.current = null;
    invalidate();
  }, [camera, ax, az, eye, walk, invalidate]);
  useFrame((_, delta) => {
    camera.rotation.set(view.current.pitch, view.current.yaw, 0);
    const target = walk.current;
    if (!target) return;
    const dx = target[0] - camera.position.x, dz = target[1] - camera.position.z;
    const distance = Math.hypot(dx, dz), step = WALK_SPEED * Math.min(delta, 0.05);
    if (distance <= step) { camera.position.set(target[0], eye, target[1]); walk.current = null; }
    else camera.position.set(camera.position.x + (dx / distance) * step, eye, camera.position.z + (dz / distance) * step);
    invalidate();
  });
  return null;
}

function cssHex(css: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "#bd7650";
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  return "#" + Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map((n) => n.toString(16).padStart(2, "0")).join("");
}

const cm = (m: number) => Math.round(m * 100);

export default function Floorplan3D({ plan, rooms, openTasks }: { plan: Floorplan; rooms: Room[]; openTasks: Record<string, number> }) {
  const drawn = rooms.filter((r) => r.polygon && r.polygon.length >= 3);
  const design = plan.design;
  const host = useRef<HTMLDivElement>(null);
  const controls = useRef<Controls>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [low, setLow] = useState(true);
  const [lost, setLost] = useState(false);
  // Where the visitor stands; null means the overview from above.
  const [standing, setStanding] = useState<Point | null>(null);
  const [walls, setWalls] = useState<Record<string, WallPaint>>(design?.walls ?? {});
  const [items, setItems] = useState<FurnitureItem[]>(design?.furniture ?? []);
  const latest = useRef(items);
  const [picked, setPicked] = useState<string | null>(null);
  const [snap, setSnap] = useState(true);
  const [group, setGroup] = useState<"mobler" | "kjokken">("mobler");
  const drag = useRef<{ id: string; dx: number; dz: number } | null>(null);
  const busy = useRef(false);
  const walk = useRef<Point | null>(null);
  const savePaint = useAction(saveWallPaint, [["floorplan"]]);
  const saveItems = useAction(saveFurniture, [["floorplan"]]);

  const frame = useMemo(() => modelFrame(plan, drawn, design?.scale), [plan, rooms]);
  const joined = useMemo(() => joinRoomWalls(drawn.map((room) => ({ ...room, polygon: (room.polygon ?? []).map(frame.toModel) }))), [rooms, frame]);
  const polygons = useMemo(() => joined.map((r) => r.polygon ?? []), [joined]);
  const ceiling = design?.ceiling ?? 2.4;
  const inside = standing !== null;
  const height = inside || !low ? ceiling : LOW_WALL;
  const eye = Math.min(1.6, ceiling * 0.7);
  const home = useMemo((): [number, number, number] => [frame.size * 0.8, frame.size * 0.95, frame.size * 1.05], [frame]);
  const ground = useMemo(() => new Plane(new Vector3(0, 1, 0), 0), []);
  const hit = useMemo(() => new Vector3(), []);

  const floors = useMemo(() => joined.map((room) => {
    const shape = new Shape();
    (room.polygon ?? []).forEach(([x, z], i) => i === 0 ? shape.moveTo(x, z) : shape.lineTo(x, z));
    shape.closePath();
    return { room, shape, color: cssHex(room.color) };
  }), [joined]);

  const wallBoxes = useMemo((): Box[] => {
    const doors = plan.doors ?? [];
    const piece = (p: { start: Point; end: Point; bottom: number; height: number }, shift: Point, d: number, color: string): Box => ({
      x: (p.start[0] + p.end[0]) / 2 + shift[0], z: (p.start[1] + p.end[1]) / 2 + shift[1], y: p.bottom,
      w: Math.hypot(p.end[0] - p.start[0], p.end[1] - p.start[1]), h: p.height, d,
      rot: -Math.atan2(p.end[1] - p.start[1], p.end[0] - p.start[0]), color,
    });
    const structure = modelWallSegments(joined).flatMap(({ start, end }) => wallPieces(start, end, doors, frame.toModel, height).map((p) => piece(p, [0, 0], WALL_THICKNESS, WALL)));
    // Paint is a thin layer on the room's own side of each wall, so two rooms can differ on a shared wall.
    const paint = joined.flatMap((room) => {
      const colour = walls[room.id]?.hex;
      if (!colour) return [];
      return wallFaces(room.polygon ?? []).flatMap((face) => wallPieces(face.a, face.b, doors, frame.toModel, height).map((p) => piece(p, [face.normal[0] * 0.075, face.normal[1] * 0.075], 0.02, colour)));
    });
    return [...structure, ...paint];
  }, [joined, plan, frame, height, walls]);

  const furniture = useMemo(() => {
    const boxes: Box[] = [], owners: string[] = [];
    for (const item of items) {
      const type = furnitureType(item.type);
      if (!type) continue;
      const [px, pz] = frame.toModel([item.x, item.y]);
      const cos = Math.cos(item.rot), sin = Math.sin(item.rot);
      for (const part of type.parts) {
        boxes.push({ x: px + part.x * cos + part.z * sin, z: pz - part.x * sin + part.z * cos, y: part.y, w: part.w, h: part.h, d: part.d, rot: item.rot, color: part.color });
        owners.push(item.id);
      }
    }
    return { boxes, owners };
  }, [items, frame]);

  const active = drawn.find((r) => r.id === selected);
  const activeModel = joined.find((r) => r.id === selected);
  const pickedItem = items.find((i) => i.id === picked);
  const pickedType = pickedItem ? furnitureType(pickedItem.type) : undefined;
  const pickedAt = pickedItem ? frame.toModel([pickedItem.x, pickedItem.y]) : null;

  function update(next: FurnitureItem[], store: boolean) {
    latest.current = next;
    setItems(next);
    if (store) saveItems.mutate({ items: next });
  }

  /** Moves a piece, keeps it inside the rooms and lets it rest against a nearby wall. */
  function place(id: string, to: Point, store: boolean) {
    const item = latest.current.find((i) => i.id === id);
    const type = item ? furnitureType(item.type) : undefined;
    if (!item || !type || !polygons.some((poly) => pointInPolygon(to, poly))) return;
    const snapped = snap ? snapToWall(to, type.d, polygons) : null;
    const [x, y] = frame.toPlan(snapped?.pos ?? to);
    update(latest.current.map((i) => (i.id === id ? { ...i, x, y, rot: snapped?.rot ?? i.rot } : i)), store);
  }

  function add(typeId: string) {
    const room = activeModel ?? joined[0];
    const type = furnitureType(typeId);
    if (!room?.polygon || !type || latest.current.length >= 200) return;
    const [x, y] = frame.toPlan(standPoint(room.polygon));
    const id = crypto.randomUUID();
    update([...latest.current, { id, type: typeId, x, y, rot: 0 }], true);
    setPicked(id);
  }

  function paint(roomId: string, colour: WallPaint | null) {
    setWalls((list) => {
      const next = { ...list };
      if (colour) next[roomId] = colour;
      else delete next[roomId];
      return next;
    });
    savePaint.mutate({ roomId, paint: colour });
  }

  function enter(room: Room | undefined) {
    if (!room?.polygon) return;
    setSelected(room.id);
    setPicked(null);
    setStanding(standPoint(room.polygon));
  }

  const itemAt = (e: ThreeEvent<PointerEvent | MouseEvent>) => furniture.owners[e.instanceId ?? -1];
  const dragStart: Pointer = (e) => {
    const id = itemAt(e);
    const item = items.find((i) => i.id === id);
    const point = e.ray.intersectPlane(ground, hit);
    // The first tap only selects, so turning the view never moves furniture by accident.
    if (!id || !item || id !== picked || !point) return;
    e.stopPropagation();
    const [px, pz] = frame.toModel([item.x, item.y]);
    drag.current = { id, dx: point.x - px, dz: point.z - pz };
    busy.current = true;
    if (controls.current) controls.current.enabled = false;
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
  };
  const dragMove: Pointer = (e) => {
    const d = drag.current;
    const point = d ? e.ray.intersectPlane(ground, hit) : null;
    if (!d || !point) return;
    e.stopPropagation();
    place(d.id, [point.x - d.dx, point.z - d.dz], false);
  };
  const dragEnd: Pointer = (e) => {
    if (!drag.current) return;
    drag.current = null;
    busy.current = false;
    if (controls.current) controls.current.enabled = true;
    (e.target as unknown as Element).releasePointerCapture(e.pointerId);
    saveItems.mutate({ items: latest.current });
  };

  if (!drawn.length) return <p className="rounded-2xl bg-card p-5 text-sm">Tegn inn minst ett rom for å se modellen i 3D.</p>;
  const area = activeModel?.polygon && frame.calibrated ? polygonArea(activeModel.polygon).toFixed(1).replace(".", ",") : null;
  const currentPaint = active ? walls[active.id] : undefined;

  return <div className="grid gap-3">
    <div className="flex flex-wrap items-center gap-2">
      {inside ? <Button variant="default" onClick={() => setStanding(null)}>Til oversikten</Button> : <>
        <Button variant="outline" onClick={() => controls.current?.reset()}>Tilbakestill visning</Button>
        <Button variant="outline" aria-pressed={!low} onClick={() => setLow(!low)}>{low ? "Vis hele vegger" : "Vis lave vegger"}</Button>
        <Button variant="default" onClick={() => enter(activeModel ?? joined[0])}>Stå i rommet</Button>
      </>}
    </div>
    <div ref={host} data-testid="model-view" data-view={inside ? "inside" : "overview"} className="relative h-[440px] overflow-hidden rounded-2xl border border-border bg-secondary touch-none">
      {lost ? <div role="alert" className="p-6 text-sm">3D-visningen kunne ikke startes. Bruk 2D-visningen, eller last siden på nytt.</div> :
      <ModelBoundary><Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ position: home, fov: 45, near: 0.1, far: 200 }}
        fallback={<div className="p-6 text-sm">Denne enheten støtter ikke 3D. Bruk 2D-visningen.</div>}
        onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", () => setLost(true), { once: true })}>
        <color attach="background" args={["#f0ece3"]} />
        <hemisphereLight args={["#ffffff", "#8b806e", 1]} />
        <directionalLight position={[4, 10, 6]} intensity={1.5} />
        {/* Indoors nothing casts shadows, so even light keeps walls that face away from the sun readable. */}
        {inside ? <ambientLight intensity={1.6} /> : null}
        {floors.map(({ room, shape, color }) => <group key={room.id}>
          <mesh rotation={[Math.PI / 2, 0, 0]} onClick={(e) => {
            e.stopPropagation();
            if (e.delta >= 8) return;
            setSelected(room.id);
            setPicked(null);
            if (inside) walk.current = [e.point.x, e.point.z];
          }}>
            <extrudeGeometry args={[shape, { depth: 0.12, bevelEnabled: false }]} />
            <meshStandardMaterial color={inside ? WOOD_FLOOR : color} side={DoubleSide} roughness={0.85} emissive={!inside && selected === room.id ? color : "#000000"} emissiveIntensity={0.2} />
          </mesh>
          {inside ? <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, ceiling, 0]}>
            <shapeGeometry args={[shape]} />
            <meshBasicMaterial color="#f4f1ea" side={DoubleSide} />
          </mesh> : null}
        </group>)}
        <Boxes boxes={wallBoxes} />
        <Boxes boxes={furniture.boxes} onClick={(e) => { e.stopPropagation(); const id = itemAt(e); if (id && e.delta < 8) setPicked(id); }} onPointerDown={dragStart} onPointerMove={dragMove} onPointerUp={dragEnd} />
        {pickedType && pickedItem && pickedAt ? <mesh position={[pickedAt[0], 0.01, pickedAt[1]]} rotation={[-Math.PI / 2, 0, pickedItem.rot]}>
          <planeGeometry args={[pickedType.w + 0.16, pickedType.d + 0.16]} />
          <meshBasicMaterial color="#b4552d" transparent opacity={0.45} depthWrite={false} />
        </mesh> : null}
        {inside && standing ? <Look at={standing} eye={eye} home={home} walk={walk} busy={busy} /> :
          <OrbitControls ref={controls} makeDefault enableDamping={false} minDistance={frame.size / 4} maxDistance={frame.size * 3.5} maxPolarAngle={Math.PI / 2.15} zoomSpeed={0.5} rotateSpeed={0.65} zoomToCursor />}
        <Ready host={host} />
      </Canvas></ModelBoundary>}
    </div>
    <p className="text-xs text-muted-foreground">{inside
      ? "Dra for å se deg rundt. Trykk på gulvet for å gå dit. Trykk på et møbel for å velge det, og dra det for å flytte."
      : "Dra med én finger for å snu. Bruk to fingre for å zoome og flytte. Trykk på et rom eller et møbel."}</p>
    {!frame.calibrated ? <p className="rounded-2xl bg-brand-soft px-4 py-3 text-sm text-foreground">Målestokken er ikke satt, så størrelsene er bare omtrentlige. Trykk «Sett målestokk» under modellen for ekte mål og for å kunne sette inn møbler.</p> : null}
    <div className="flex flex-wrap gap-2" aria-label="Velg rom i modellen">{drawn.map((r) => <Button key={r.id} variant={selected === r.id ? "default" : "outline"} aria-label={`Velg ${r.name} i 3D`} onClick={() => { setSelected(r.id); if (inside) enter(joined.find((j) => j.id === r.id)); }}><span className="size-2 rounded-full" style={{ backgroundColor: r.color }} />{r.name}</Button>)}</div>

    {pickedItem && pickedType ? <section className="grid gap-3 rounded-2xl border border-primary bg-card p-4" aria-label="Valgt møbel">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0"><p className="truncate font-semibold">{pickedType.label}</p><p className="text-sm text-muted-foreground">{cm(pickedType.w)} × {cm(pickedType.d)} cm, {cm(pickedType.h)} cm høy</p></div>
        <Button variant="outline" onClick={() => { update(latest.current.filter((i) => i.id !== pickedItem.id), true); setPicked(null); }}>Fjern</Button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => update(latest.current.map((i) => (i.id === pickedItem.id ? { ...i, rot: i.rot + Math.PI / 2 } : i)), true)}>Roter 90°</Button>
        <Button variant="outline" onClick={() => update(latest.current.map((i) => (i.id === pickedItem.id ? { ...i, rot: i.rot + Math.PI / 12 } : i)), true)}>Roter 15°</Button>
      </div>
      <div className="grid grid-cols-4 gap-2" aria-label="Flytt møbelet 10 cm">
        {([["←", "venstre", -0.1, 0], ["↑", "bakover", 0, -0.1], ["↓", "fremover", 0, 0.1], ["→", "høyre", 0.1, 0]] as const).map(([sign, name, dx, dz]) =>
          <Button key={name} variant="outline" aria-label={`Flytt 10 cm ${name}`} onClick={() => { if (pickedAt) place(pickedItem.id, [pickedAt[0] + dx, pickedAt[1] + dz], true); }}>{sign}</Button>)}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <label htmlFor="snap-wall" className="min-w-0 text-sm"><span className="font-semibold text-foreground">Fest til vegg</span><span className="block text-xs text-muted-foreground">Møbelet snur ryggen mot veggen og legger seg inntil når det er nær.</span></label>
        <Switch id="snap-wall" checked={snap} onCheckedChange={setSnap} />
      </div>
    </section> : null}

    {active ? <section className="grid gap-3 rounded-2xl border border-border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0"><p className="truncate font-semibold">{active.name}</p><p className="text-sm text-muted-foreground">{openTasks[active.id] ?? 0} åpne gjøremål{area ? ` · ca. ${area} m²` : ""}</p></div>
        <Button asChild variant="outline"><Link to="/rom/$roomId" params={{ roomId: active.id }}>Åpne rom</Link></Button>
      </div>
      <div className="grid gap-2">
        <h3 className="text-sm font-semibold">Veggfarge</h3>
        <p className="text-xs text-muted-foreground">{currentPaint ? currentPaint.label : "Ingen farge valgt"}</p>
        <div className="flex flex-wrap gap-2">
          {PAINTS.map((p) => <button key={p.label} type="button" title={p.label} aria-label={p.label} aria-pressed={currentPaint?.label === p.label}
            className={`size-9 rounded-full border-2 ${currentPaint?.label === p.label ? "border-primary ring-2 ring-ring" : "border-border"}`} style={{ backgroundColor: p.hex }}
            onClick={() => paint(active.id, p)} />)}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <label className="flex min-w-0 items-center gap-2 text-sm">
            <input type="color" aria-label="Egen veggfarge" className="size-9 shrink-0 rounded border border-border bg-card" value={currentPaint?.hex ?? WALL}
              onChange={(e) => setWalls((list) => ({ ...list, [active.id]: { hex: e.target.value, label: `Egen farge ${e.target.value}` } }))}
              onBlur={(e) => { if (walls[active.id]?.hex === e.target.value) savePaint.mutate({ roomId: active.id, paint: { hex: e.target.value, label: `Egen farge ${e.target.value}` } }); }} />
            <span className="min-w-0">Egen farge</span>
          </label>
          <Button variant="ghost" disabled={!currentPaint} onClick={() => paint(active.id, null)}>Fjern farge</Button>
        </div>
      </div>
    </section> : <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">Velg et rom for å stå i det, male veggene eller sette inn møbler.</p>}

    {frame.calibrated ? <section className="grid gap-3 rounded-2xl border border-border bg-card p-4">
      <h3 className="text-sm font-semibold">Sett inn{active ? ` i ${active.name}` : ""}</h3>
      <div className="grid grid-cols-2 gap-2">
        <Button variant={group === "mobler" ? "default" : "outline"} aria-pressed={group === "mobler"} onClick={() => setGroup("mobler")}>Møbler</Button>
        <Button variant={group === "kjokken" ? "default" : "outline"} aria-pressed={group === "kjokken"} onClick={() => setGroup("kjokken")}>Kjøkken</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {FURNITURE.filter((f) => f.group === group).map((f) => <Button key={f.id} variant="outline" size="sm" aria-label={`Sett inn ${f.label}`} onClick={() => add(f.id)}>{f.label}</Button>)}
      </div>
      <p className="text-xs text-muted-foreground">Møbelet havner midt i rommet. Trykk på det i modellen for å velge det, og dra det dit du vil ha det.</p>
    </section> : null}

    <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">Forenklet modell uten dørsving og vinduer. Nærliggende vegger møtes på midten for å lukke små mellomrom; rompunktene på plantegningen endres ikke. {frame.calibrated ? "Målene bygger på veggen du målte opp og er omtrentlige." : "Vegghøyde og størrelser er illustrative til målestokken er satt."} Fargene er skjermtilnærminger hentet fra uavhengige fargeoversikter, ikke offisielle verdier fra Jotun – se alltid en fargeprøve på veggen før du kjøper maling.</p>
  </div>;
}
