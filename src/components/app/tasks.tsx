import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useAction } from "@/hooks/use-action";
import { addTask, deleteTask, setTaskDone, updateTask } from "@/lib/data.functions";
import type { Attachment, Room, Task } from "@/lib/types";
import { AttachmentView, Field, FilePicker, FormSheet, RoomChip, RoomSelect } from "./basics";

const KEYS = [["tasks"]];

function TaskForm({
  task,
  rooms,
  defaultRoomId,
  onDone,
}: {
  task: Task | null;
  rooms: Room[];
  defaultRoomId: string | null;
  onDone: () => void;
}) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [roomId, setRoomId] = useState<string | null>(task ? task.roomId : defaultRoomId);
  const [file, setFile] = useState<Attachment | null>(task?.file ?? null);
  const add = useAction(addTask, KEYS);
  const update = useAction(updateTask, KEYS);
  const remove = useAction(deleteTask, KEYS);
  const busy = add.isPending || update.isPending || remove.isPending;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    const data = { title: clean, roomId, fileId: file?.fileId ?? null };
    if (task) update.mutate({ id: task.id, ...data }, { onSuccess: onDone });
    else add.mutate(data, { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Gjøremål" htmlFor="task-title">
        <Input id="task-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="F.eks. Sparkle veggen" className="h-11 text-base" autoComplete="off" />
      </Field>
      <Field label="Rom" htmlFor="task-room">
        <RoomSelect id="task-room" rooms={rooms} value={roomId} onChange={setRoomId} />
      </Field>
      <Field label="Bilde (valgfritt)">
        <FilePicker value={file} onChange={setFile} imagesOnly label="Legg til bilde" />
      </Field>
      <Button type="submit" size="lg" disabled={busy || !title.trim()}>
        {task ? "Lagre" : "Legg til gjøremål"}
      </Button>
      {task ? (
        <Button type="button" variant="ghost" className="text-destructive" disabled={busy} onClick={() => remove.mutate({ id: task.id }, { onSuccess: onDone })}>
          Slett gjøremål
        </Button>
      ) : null}
    </form>
  );
}

function TaskRow({ task, room, onOpen }: { task: Task; room: Room | undefined; onOpen: () => void }) {
  const toggle = useAction(setTaskDone, KEYS);
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5">
      <Checkbox
        checked={task.done}
        disabled={toggle.isPending}
        onCheckedChange={(v) => toggle.mutate({ id: task.id, done: v === true })}
        aria-label={`${task.done ? "Angre" : "Fullfør"}: ${task.title}`}
        className="size-6 rounded-full"
      />
      <button type="button" onClick={onOpen} className="min-w-0 text-left">
        <span className={`block truncate text-base ${task.done ? "text-muted-foreground line-through" : "font-medium text-foreground"}`}>
          {task.title}
        </span>
        {room ? (
          <span className="mt-0.5 block">
            <RoomChip room={room} />
          </span>
        ) : null}
      </button>
      {task.file ? <AttachmentView file={task.file} className="size-11" /> : <span />}
    </li>
  );
}

export function TaskSection({
  tasks,
  rooms,
  defaultRoomId = null,
  grouped = false,
  showRoom = true,
}: {
  tasks: Task[];
  rooms: Room[];
  defaultRoomId?: string | null;
  grouped?: boolean;
  showRoom?: boolean;
}) {
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [showDone, setShowDone] = useState(false);
  const roomOf = (id: string | null) => rooms.find((r) => r.id === id);
  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);

  const groups: { key: string; label: string | null; items: Task[] }[] = grouped
    ? [
        ...rooms.map((r) => ({ key: r.id, label: r.name, items: open.filter((t) => t.roomId === r.id) })),
        { key: "none", label: "Uten rom", items: open.filter((t) => !roomOf(t.roomId)) },
      ].filter((g) => g.items.length > 0)
    : [{ key: "all", label: null, items: open }];

  const list = (items: Task[]) => (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      {items.map((t) => (
        <TaskRow key={t.id} task={t} room={showRoom && !grouped ? roomOf(t.roomId) : undefined} onOpen={() => setEditing(t)} />
      ))}
    </ul>
  );

  return (
    <div className="grid gap-3 px-4">
      <Button variant="outline" className="h-12 justify-start gap-2 border-dashed bg-card text-base" onClick={() => setEditing("new")}>
        <Plus className="size-5 text-brand" /> Nytt gjøremål
      </Button>
      {open.length === 0 ? (
        <p className="rounded-2xl bg-card/60 px-4 py-6 text-center text-sm text-muted-foreground">
          {done.length > 0 ? "Alt er gjort her. Godt jobbet!" : "Ingen gjøremål ennå."}
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.key} className="grid gap-1.5">
            {g.label ? <h2 className="px-1 text-sm font-semibold text-muted-foreground">{g.label}</h2> : null}
            {list(g.items)}
          </section>
        ))
      )}
      {done.length > 0 ? (
        <section className="grid gap-1.5">
          <button type="button" onClick={() => setShowDone((v) => !v)} className="flex items-center gap-1 px-1 text-sm font-semibold text-muted-foreground" aria-expanded={showDone}>
            <ChevronDown className={`size-4 transition-transform ${showDone ? "" : "-rotate-90"}`} /> Ferdig ({done.length})
          </button>
          {showDone ? list(done) : null}
        </section>
      ) : null}
      <FormSheet open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing === "new" ? "Nytt gjøremål" : "Gjøremål"}>
        {editing !== null ? (
          <TaskForm key={editing === "new" ? "new" : editing.id} task={editing === "new" ? null : editing} rooms={rooms} defaultRoomId={defaultRoomId} onDone={() => setEditing(null)} />
        ) : null}
      </FormSheet>
    </div>
  );
}
