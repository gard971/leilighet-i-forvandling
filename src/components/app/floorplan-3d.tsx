import { Component, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { DoubleSide, Object3D, Shape, type InstancedMesh } from "three";
import type { OrbitControls as Controls } from "three-stdlib";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { modelTransform, wallPieces } from "@/lib/floorplan-geometry";
import type { Floorplan, Room } from "@/lib/types";

class ModelBoundary extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? <p role="alert" className="p-6 text-sm">3D-visningen kunne ikke startes på denne enheten. Bruk 2D-visningen.</p> : this.props.children; }
}

function Walls({ plan, rooms, low }: { plan: Floorplan; rooms: Room[]; low: boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  const pieces = useMemo(() => {
    const transform = modelTransform(plan, rooms);
    const seen = new Set<string>();
    return rooms.flatMap((room) => {
      const poly = room.polygon?.map(transform) ?? [];
      return poly.flatMap((a, i) => {
        const b = poly[(i + 1) % poly.length];
        if (!b) return [];
        const key = [a, b].map((p) => p.map((v) => v.toFixed(2)).join(",")).sort().join("|");
        if (seen.has(key)) return [];
        seen.add(key);
        return wallPieces(a, b, plan.doors ?? [], transform, low ? 0.65 : 2.4);
      });
    });
  }, [plan, rooms, low]);
  const { invalidate } = useThree();
  useEffect(() => {
    if (!mesh.current) return;
    const object = new Object3D();
    pieces.forEach((piece, i) => {
      const [ax, az] = piece.start, [bx, bz] = piece.end;
      object.position.set((ax + bx) / 2, piece.bottom + piece.height / 2, (az + bz) / 2);
      object.rotation.set(0, -Math.atan2(bz - az, bx - ax), 0);
      object.scale.set(Math.hypot(bx - ax, bz - az), piece.height, 0.12);
      object.updateMatrix();
      mesh.current?.setMatrixAt(i, object.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
    invalidate();
  }, [pieces, invalidate]);
  return <instancedMesh ref={mesh} args={[undefined, undefined, pieces.length]} key={pieces.length}>
    <boxGeometry />
    <meshStandardMaterial color="#eee5d5" roughness={0.9} />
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

export default function Floorplan3D({ plan, rooms, openTasks }: { plan: Floorplan; rooms: Room[]; openTasks: Record<string, number> }) {
  const drawn = rooms.filter((r) => r.polygon && r.polygon.length >= 3);
  const host = useRef<HTMLDivElement>(null);
  const controls = useRef<Controls>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [low, setLow] = useState(true);
  const [lost, setLost] = useState(false);
  const transform = useMemo(() => modelTransform(plan, drawn), [plan, rooms]);
  const floors = useMemo(() => drawn.map((room) => {
    const poly = (room.polygon ?? []).map(transform);
    const shape = new Shape();
    poly.forEach(([x, z], i) => i === 0 ? shape.moveTo(x, z) : shape.lineTo(x, z));
    shape.closePath();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d");
    let color = "#bd7650";
    if (ctx) { ctx.fillStyle = room.color; ctx.fillRect(0, 0, 1, 1); color = "#" + Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map((n) => n.toString(16).padStart(2, "0")).join(""); }
    return { room, shape, color };
  }), [rooms, transform]);
  const active = drawn.find((r) => r.id === selected);
  if (!drawn.length) return <p className="rounded-2xl bg-card p-5 text-sm">Tegn inn minst ett rom for å se modellen i 3D.</p>;
  return <div className="grid gap-3">
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" onClick={() => controls.current?.reset()}>Tilbakestill visning</Button>
      <Button variant="outline" aria-pressed={!low} onClick={() => setLow(!low)}>{low ? "Vis hele vegger" : "Vis lave vegger"}</Button>
    </div>
    <div ref={host} data-testid="model-view" className="relative h-[440px] overflow-hidden rounded-2xl border border-border bg-secondary touch-none">
      {lost ? <div role="alert" className="p-6 text-sm">3D-visningen kunne ikke startes. Bruk 2D-visningen, eller last siden på nytt.</div> :
      <ModelBoundary><Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ position: [12, 14, 16], fov: 45, near: 0.1, far: 100 }}
        fallback={<div className="p-6 text-sm">Denne enheten støtter ikke 3D. Bruk 2D-visningen.</div>}
        onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", () => setLost(true), { once: true })}>
        <color attach="background" args={["#f0ece3"]} />
        <hemisphereLight args={["#ffffff", "#8b806e", 1]} />
        <directionalLight position={[4, 10, 6]} intensity={1.5} />
        {floors.map(({ room, shape, color }) => <group key={room.id}>
          <mesh rotation={[Math.PI / 2, 0, 0]} onClick={(e) => { e.stopPropagation(); if (e.delta < 8) setSelected(room.id); }}>
            <extrudeGeometry args={[shape, { depth: 0.12, bevelEnabled: false }]} />
            <meshStandardMaterial color={color} side={DoubleSide} roughness={0.85} emissive={selected === room.id ? color : "#000000"} emissiveIntensity={0.2} />
          </mesh>

        </group>)}
        <Walls plan={plan} rooms={drawn} low={low} />
        <OrbitControls ref={controls} makeDefault enableDamping={false} minDistance={4} maxDistance={40} maxPolarAngle={Math.PI / 2.15} zoomSpeed={0.5} rotateSpeed={0.65} zoomToCursor />
        <Ready host={host} />
      </Canvas></ModelBoundary>}
    </div>
    <p className="text-xs text-muted-foreground">Dra med én finger for å snu. Bruk to fingre for å zoome og flytte. Trykk på et rom.</p>
    <div className="flex flex-wrap gap-2" aria-label="Velg rom i modellen">{drawn.map((r) => <Button key={r.id} variant={selected === r.id ? "default" : "outline"} aria-label={`Velg ${r.name} i 3D`} onClick={() => setSelected(r.id)}><span className="size-2 rounded-full" style={{ backgroundColor: r.color }} />{r.name}</Button>)}</div>
    {active ? <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card p-4">
      <div><p className="font-semibold">{active.name}</p><p className="text-sm text-muted-foreground">{openTasks[active.id] ?? 0} åpne gjøremål</p></div>
      <Button asChild><Link to="/rom/$roomId" params={{ roomId: active.id }}>Åpne rom</Link></Button>
    </div> : null}
    <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground">Forenklet modell uten tak og dørsving. Proporsjonene følger tegningen; vegghøyde og tykkelse er illustrative, ikke oppmålte. Dører festes til nærmeste vegg når de ligger nær nok.</p>
  </div>;
}
