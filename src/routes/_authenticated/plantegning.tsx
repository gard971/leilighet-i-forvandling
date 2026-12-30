import { lazy, Suspense, useRef, useState } from "react";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Pencil, Ruler, Upload } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/basics";
import { FloorplanEditor, FloorplanView, RoomLinks, type EditRoom } from "@/components/app/floorplan";
import { RouteError, RouteNotFound } from "@/components/app/route-states";
import { ScaleEditor } from "@/components/app/scale-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COLORS } from "@/lib/constants";
import { scanFloorplanFn, unlockAiFn } from "@/lib/floorplan.functions";
import { pageHead } from "@/lib/head";
import { floorplanQuery, roomsQuery, tasksQuery } from "@/lib/queries";
import type { Floorplan, Room } from "@/lib/types";
import { pdfFirstPageToImage, prepareImage, uploadBlob } from "@/lib/upload";

const Floorplan3D = lazy(() => import("@/components/app/floorplan-3d"));

export const Route = createFileRoute("/_authenticated/plantegning")({
  validateSearch: (s): { view?: string } => typeof s["view"] === "string" ? { view: s["view"] } : {},
  head: () => pageHead("Plantegning", "Plantegningen av boligen med rom du kan trykke på."),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(floorplanQuery),
      context.queryClient.ensureQueryData(roomsQuery),
      context.queryClient.ensureQueryData(tasksQuery),
    ]),
  component: FloorplanPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

interface Editing {
  image: Floorplan;
  rooms: EditRoom[];
  notice: string | null;
}

function fromExisting(rooms: Room[]): EditRoom[] {
  return rooms.map((r) => ({ key: r.id, id: r.id, name: r.name, color: r.color, polygon: r.polygon }));
}

function FloorplanPage() {
  const { view } = Route.useSearch();
  const { data: plan } = useSuspenseQuery(floorplanQuery);
  const { data: rooms } = useSuspenseQuery(roomsQuery);
  const { data: tasks } = useSuspenseQuery(tasksQuery);
  const scan = useServerFn(scanFloorplanFn);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const unlock = useServerFn(unlockAiFn);
  const [locked, setLocked] = useState(false);
  const [master, setMaster] = useState("");
  const [unlocking, setUnlocking] = useState(false);

  async function submitMaster(e: React.FormEvent) {
    e.preventDefault();
    setUnlocking(true);
    try {
      const res = await unlock({ data: { code: master } });
      if (res.ok) {
        setLocked(false);
        setMaster("");
        toast.success("Boligen har fått flere AI-lesinger. Prøv igjen.");
      } else {
        toast.error(
          res.error === "blocked"
            ? "For mange forsøk. Vent litt og prøv igjen."
            : res.error === "not_set"
              ? "Ingen AI-koder er satt opp ennå."
              : "Koden stemmer ikke eller er brukt opp.",
        );
      }
    } catch {
      toast.error("Noe gikk galt. Prøv igjen.");
    } finally {
      setUnlocking(false);
    }
  }

  const masterCard = locked ? (
    <form onSubmit={submitMaster} className="grid gap-2 rounded-2xl border border-border bg-card p-4 shadow-card">
      <h2 className="text-sm font-semibold text-foreground">AI-lesingen er brukt opp</h2>
      <p className="text-xs text-muted-foreground">Hver bolig får én AI-lesing. Skriv inn en AI-kode for å få flere, eller tegn inn rom og dører selv.</p>
      <label htmlFor="master-code" className="sr-only">AI-kode</label>
      <Input id="master-code" value={master} onChange={(e) => setMaster(e.target.value)} placeholder="AI-kode" className="h-11 text-base" autoComplete="off" />
      <Button type="submit" disabled={unlocking || !master.trim()}>Lås opp</Button>
    </form>
  ) : null;

  const openTasks: Record<string, number> = {};
  for (const t of tasks) if (!t.done && t.roomId) openTasks[t.roomId] = (openTasks[t.roomId] ?? 0) + 1;

  async function handleFile(file: File | undefined) {
    if (!file) return;
    try {
      setBusy("Laster opp plantegningen …");
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      const source = isPdf ? await pdfFirstPageToImage(file) : file;
      const prepared = await prepareImage(source, 2000);
      const uploaded = await uploadBlob(prepared.blob, "plantegning.jpg");
      setBusy("Leser plantegningen og finner rommene …");
      const result = await scan({ data: { fileId: uploaded.fileId } });
      const image: Floorplan = { fileId: uploaded.fileId, width: prepared.width, height: prepared.height, doors: result.ok ? result.doors : [] };
      // Rooms that already exist keep their tasks: a found room with the same name is the same room.
      const existing = fromExisting(rooms).map((r) => ({ ...r, polygon: null as EditRoom["polygon"] }));
      const list: EditRoom[] = [];
      if (!result.ok && result.reason === "limit") setLocked(true);
      if (result.ok) {
        result.rooms.forEach((found, i) => {
          const match = existing.find((r) => r.name.toLowerCase() === found.name.toLowerCase() && !list.includes(r));
          if (match) list.push({ ...match, polygon: found.polygon });
          else list.push({ key: crypto.randomUUID(), id: null, name: found.name, color: COLORS[(rooms.length + i) % COLORS.length] ?? COLORS[0], polygon: found.polygon });
        });
      }
      const used = new Set(list.map((r) => r.id));
      list.push(...existing.filter((r) => !used.has(r.id)));
      setEditing({
        image,
        rooms: list,
        notice: result.ok
          ? `Fant ${result.rooms.length} rom. Rett navn og juster feltene før du lagrer.`
          : result.reason === "limit"
            ? "Boligen har brukt sin ene AI-lesing. Tegn inn rommene selv med «Legg til rom», eller få flere med en AI-kode på Plantegning-siden."
          : result.reason === "no_key"
            ? "Automatisk lesing er ikke satt opp ennå. Tegn inn rommene selv med «Legg til rom»."
            : "Klarte ikke å lese tegningen automatisk. Tegn inn rommene selv med «Legg til rom».",
      });
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Kunne ikke laste opp plantegningen");
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  }

  async function findDoors() {
    if (!plan) return;
    setBusy("Finner døråpningene …");
    try {
      const result = await scan({ data: { fileId: plan.fileId } });
      if (!result.ok && result.reason === "limit") {
        setLocked(true);
        return;
      }
      if (!result.ok) {
        toast.error(result.reason === "no_key" ? "Automatisk lesing er ikke satt opp. Legg til dører i «Rediger rom»." : "Kunne ikke finne dørene. Legg dem til i «Rediger rom».");
        return;
      }
      setEditing({ image: { ...plan, doors: result.doors }, rooms: fromExisting(rooms), notice: `Fant ${result.doors.length} døråpninger. Romfeltene er beholdt. Kontroller dørpunktene før du lagrer. Dette erstatter tidligere dørpunkter når du lagrer.` });
    } catch { toast.error("Kunne ikke lese døråpningene. Prøv igjen."); }
    finally { setBusy(null); }
  }

  const picker = (
    <input
      ref={input}
      type="file"
      accept="image/*,application/pdf"
      className="sr-only"
      aria-hidden
      tabIndex={-1}
      data-testid="plan-input"
      onChange={(e) => void handleFile(e.target.files?.[0])}
    />
  );

  if (editing) {
    return (
      <div className="pb-6">
        <PageHeader title="Gå gjennom rommene" />
        <FloorplanEditor image={editing.image} initial={editing.rooms} notice={editing.notice} onClose={() => setEditing(null)} />
      </div>
    );
  }

  if (measuring && plan) {
    return (
      <div className="pb-6">
        <PageHeader title="Sett målestokk" />
        <ScaleEditor plan={plan} rooms={rooms} onClose={() => setMeasuring(false)} />
      </div>
    );
  }

  if (busy) {
    return (
      <>
        <PageHeader title="Plantegning" />
        <div className="mx-4 flex flex-col items-center gap-3 rounded-2xl bg-card px-5 py-14 text-center shadow-card" role="status">
          <Loader2 className="size-8 animate-spin text-brand" />
          <p className="text-base font-medium text-foreground">{busy}</p>
        </div>
      </>
    );
  }

  if (!plan) {
    return (
      <>
        <PageHeader title="Plantegning" />
        {picker}
        <div className="mx-4 rounded-2xl border border-dashed border-border bg-card/70 px-5 py-10 text-center">
          <p className="font-display text-xl font-semibold text-foreground">Last opp plantegningen</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Velg et bilde eller en PDF. Appen finner rommene, og du går gjennom dem før de lagres.
          </p>
          <Button size="lg" className="mt-5 gap-2" onClick={() => input.current?.click()}>
            <Upload className="size-5" /> Velg plantegning
          </Button>
        </div>
        {masterCard ? <div className="mt-4 px-4">{masterCard}</div> : null}
        {rooms.length > 0 ? (
          <div className="mt-6 grid gap-2 px-4">
            <h2 className="px-1 text-sm font-semibold text-muted-foreground">Rom</h2>
            <RoomLinks rooms={rooms} openTasks={openTasks} />
          </div>
        ) : null}
      </>
    );
  }

  const notDrawn = rooms.filter((r) => !r.polygon);
  return (
    <div className="pb-6">
      <PageHeader title="Plantegning" subtitle="Trykk på et rom for å åpne det" />
      {picker}
      <div className="grid gap-3 px-4">
        <div className="grid grid-cols-2 gap-2" aria-label="Visning av plantegningen">
          <Button asChild variant={view === "3d" ? "outline" : "default"}><Link to="/plantegning" search={{ view: "2d" }}>2D-plantegning</Link></Button>
          <Button asChild variant={view === "3d" ? "default" : "outline"}><Link to="/plantegning" search={{ view: "3d" }}>3D-modell</Link></Button>
        </div>
        {view === "3d" ? <ClientOnly fallback={<p role="status">Laster 3D-visning …</p>}><Suspense fallback={<p role="status">Laster 3D-visning …</p>}><Floorplan3D plan={plan} rooms={rooms} openTasks={openTasks} /></Suspense></ClientOnly> : <FloorplanView plan={plan} rooms={rooms} openTasks={openTasks} />}
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" className="gap-2" onClick={() => setEditing({ image: plan, rooms: fromExisting(rooms), notice: null })}>
            <Pencil className="size-4" /> Rediger rom
          </Button>
          <Button variant="outline" className="gap-2" onClick={() => input.current?.click()}>
            <Upload className="size-4" /> Bytt plantegning
          </Button>
        </div>
        <Button variant="outline" className="gap-2" onClick={() => setMeasuring(true)}>
          <Ruler className="size-4" /> {plan.design?.scale ? `Endre målestokk (målt vegg: ${String(plan.design.scale.meters).replace(".", ",")} m)` : "Sett målestokk"}
        </Button>
        <Button variant="outline" onClick={() => void findDoors()}>Finn døråpninger med AI</Button>
        {masterCard}
        {notDrawn.length > 0 ? (
          <div className="grid gap-2">
            <h2 className="px-1 text-sm font-semibold text-muted-foreground">Rom som ikke er tegnet inn</h2>
            <RoomLinks rooms={notDrawn} openTasks={openTasks} />
          </div>
        ) : null}
      </div>
    </div>
  );
}
