import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  GripVertical,
  Link2,
  LockKeyhole,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAction } from "@/hooks/use-action";
import {
  addTask,
  deleteTask,
  moveTask,
  moveTaskTo,
  setTaskDone,
  unlinkTask,
  updateTask,
} from "@/lib/data.functions";
import {
  completionBlocker,
  reopenBlocker,
  taskBlocks,
  type TaskMoveDirection,
  type TaskPlacement,
} from "@/lib/task-order";
import type { Attachment, Room, Task } from "@/lib/types";
import { AttachmentView, Field, FilePicker, FormSheet, RoomChip, RoomSelect } from "./basics";

const KEYS = [["tasks"]];
const NO_LINK = "__none__";

type TaskDragHandlers = {
  onPointerDown: (event: React.PointerEvent<HTMLLIElement>) => void;
  onPointerMove: (event: React.PointerEvent<HTMLLIElement>) => void;
  onPointerUp: (event: React.PointerEvent<HTMLLIElement>) => void;
  onPointerCancel: (event: React.PointerEvent<HTMLLIElement>) => void;
  onContextMenu: (event: React.MouseEvent<HTMLLIElement>) => void;
};

interface DragState {
  id: string;
  groupId: string | null;
  overId: string | null;
  placement: TaskPlacement;
}

interface DragGesture {
  pointerId: number;
  id: string;
  groupId: string | null;
  element: HTMLLIElement;
  startX: number;
  startY: number;
  active: boolean;
  timer: number | null;
  overId: string | null;
  placement: TaskPlacement;
}

function TaskForm({
  task,
  tasks,
  rooms,
  defaultRoomId,
  onDone,
}: {
  task: Task | null;
  tasks: Task[];
  rooms: Room[];
  defaultRoomId: string | null;
  onDone: () => void;
}) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [roomId, setRoomId] = useState<string | null>(task ? task.roomId : defaultRoomId);
  const [file, setFile] = useState<Attachment | null>(task?.file ?? null);
  const [linkTo, setLinkTo] = useState(NO_LINK);
  const add = useAction(addTask, KEYS);
  const update = useAction(updateTask, KEYS);
  const remove = useAction(deleteTask, KEYS);
  const unlink = useAction(unlinkTask, KEYS);
  const busy = add.isPending || update.isPending || remove.isPending || unlink.isPending;
  const group = task?.groupId ? tasks.filter((t) => t.groupId === task.groupId) : [];
  const candidates = tasks.filter((t) => t.id !== task?.id && (task?.groupId ? !t.groupId : true));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    const data: { title: string; roomId: string | null; fileId: string | null; linkTo?: string } = {
      title: clean,
      roomId,
      fileId: file?.fileId ?? null,
      ...(linkTo !== NO_LINK ? { linkTo } : {}),
    };
    if (task) update.mutate({ id: task.id, ...data }, { onSuccess: onDone });
    else add.mutate(data, { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Gjøremål" htmlFor="task-title">
        <Input
          id="task-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="F.eks. Sparkle veggen"
          className="h-11 text-base"
          autoComplete="off"
        />
      </Field>
      <Field label="Rom" htmlFor="task-room">
        <RoomSelect id="task-room" rooms={rooms} value={roomId} onChange={setRoomId} />
      </Field>
      <Field label="Bilde (valgfritt)">
        <FilePicker value={file} onChange={setFile} imagesOnly label="Legg til bilde" />
      </Field>
      {task?.groupId && group.length > 1 ? (
        <section className="grid gap-2 rounded-2xl border border-brand/25 bg-brand/5 p-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Link2 className="size-4 text-brand" /> Koblet rekkefølge
          </h3>
          <ol className="grid gap-1 text-sm text-muted-foreground">
            {group.map((item, index) => (
              <li
                key={item.id}
                className={item.id === task.id ? "font-medium text-foreground" : ""}
              >
                {index + 1}. {item.title}
                {item.done ? " (ferdig)" : ""}
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">
            Disse flyttes sammen og må gjøres i denne rekkefølgen.
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-start px-0 text-destructive"
            disabled={busy}
            onClick={() => unlink.mutate({ id: task.id }, { onSuccess: onDone })}
          >
            Fjern dette gjøremålet fra koblingen
          </Button>
        </section>
      ) : null}
      {candidates.length > 0 ? (
        <Field label="Koble til et annet gjøremål" htmlFor="task-link">
          <Select value={linkTo} onValueChange={setLinkTo}>
            <SelectTrigger
              id="task-link"
              className="h-11 w-full text-base"
              aria-label="Koble til et annet gjøremål"
            >
              <SelectValue placeholder="Ikke koblet" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_LINK}>Ikke koblet</SelectItem>
              {candidates.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {task?.groupId
              ? "Det valgte gjøremålet legges rett etter dette i koblingen. Koblede gjøremål flyttes sammen."
              : "Dette gjøremålet legges rett etter det valgte. Koblede gjøremål flyttes sammen."}
          </p>
        </Field>
      ) : null}
      <Button type="submit" size="lg" disabled={busy || !title.trim()}>
        {task ? "Lagre" : "Legg til gjøremål"}
      </Button>
      {task ? (
        <Button
          type="button"
          variant="ghost"
          className="text-destructive"
          disabled={busy}
          onClick={() => remove.mutate({ id: task.id }, { onSuccess: onDone })}
        >
          Slett gjøremål
        </Button>
      ) : null}
    </form>
  );
}

function TaskRow({
  task,
  room,
  onOpen,
  groupSize,
  groupIndex,
  blockedBy,
  reopenBlockedBy,
  canMoveUp,
  canMoveDown,
  onMove,
  movePending,
  reorderable,
  dragHandlers,
  isDragging,
  dropPlacement,
}: {
  task: Task;
  room: Room | undefined;
  onOpen: () => void;
  groupSize: number;
  groupIndex: number;
  blockedBy: string | null;
  reopenBlockedBy: string | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: TaskMoveDirection) => void;
  movePending: boolean;
  reorderable: boolean;
  dragHandlers: TaskDragHandlers | null;
  isDragging: boolean;
  dropPlacement: TaskPlacement | null;
}) {
  const toggle = useAction(setTaskDone, KEYS);
  const blocked = !task.done && blockedBy !== null;
  const reopenBlocked = task.done && reopenBlockedBy !== null;
  return (
    <li
      data-task-id={task.id}
      {...(dragHandlers ?? {})}
      title={reorderable && !task.done ? "Hold inne og dra for å flytte" : undefined}
      className={`grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 px-3 py-2.5 ${reorderable && !task.done ? "select-none [-webkit-touch-callout:none]" : ""} ${groupSize > 1 ? "bg-brand/5" : ""} ${isDragging ? "opacity-50" : ""} ${dropPlacement === "before" ? "border-t-2 border-brand" : dropPlacement === "after" ? "border-b-2 border-brand" : ""}`}
      style={reorderable && !task.done ? { touchAction: "pan-y" } : undefined}
    >
      <Checkbox
        checked={task.done}
        disabled={toggle.isPending || blocked || reopenBlocked}
        onCheckedChange={(v) => {
          if (!blocked && !reopenBlocked) toggle.mutate({ id: task.id, done: v === true });
        }}
        aria-label={`${task.done ? "Angre" : "Fullfør"}: ${task.title}`}
        data-no-drag
        className="size-6 rounded-full"
      />
      <div className="min-w-0">
        <div className="flex min-w-0 items-start gap-1">
          {reorderable && !task.done ? (
            <span
              data-drag-handle
              className="mt-0.5 shrink-0 p-1 text-muted-foreground"
              style={{ touchAction: "none" }}
            >
              <GripVertical className="size-4" />
            </span>
          ) : null}
          <button type="button" onClick={onOpen} className="block min-w-0 flex-1 text-left">
            <span
              className={`block truncate text-base ${task.done ? "text-muted-foreground line-through" : "font-medium text-foreground"}`}
            >
              {task.title}
            </span>
            {room ? (
              <span className="mt-0.5 block">
                <RoomChip room={room} />
              </span>
            ) : null}
          </button>
        </div>
        {groupSize > 1 ? (
          <span className="mt-1 flex items-center gap-1 text-xs font-medium text-brand">
            <Link2 className="size-3" /> Steg {groupIndex + 1} av {groupSize} · flyttes sammen
          </span>
        ) : null}
        {blocked ? (
          <span className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
            <LockKeyhole className="mt-0.5 size-3 shrink-0" /> Fullfør «{blockedBy}» først
          </span>
        ) : null}
        {reopenBlocked ? (
          <span className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
            <LockKeyhole className="mt-0.5 size-3 shrink-0" /> Gjør «{reopenBlockedBy}» om til å
            gjøre først
          </span>
        ) : null}
      </div>
      {task.file ? (
        <span data-no-drag>
          <AttachmentView file={task.file} className="size-11" />
        </span>
      ) : (
        <span className="size-1" />
      )}
      {reorderable && !task.done ? (
        <div className="flex flex-col gap-0.5" data-no-drag>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            disabled={movePending || !canMoveUp}
            aria-label={`Flytt ${task.title} opp`}
            onClick={() => onMove("up")}
          >
            <ArrowUp className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            disabled={movePending || !canMoveDown}
            aria-label={`Flytt ${task.title} ned`}
            onClick={() => onMove("down")}
          >
            <ArrowDown className="size-4" />
          </Button>
        </div>
      ) : (
        <span className="size-1" />
      )}
    </li>
  );
}

export function TaskSection({
  tasks,
  allTasks,
  rooms,
  defaultRoomId = null,
  grouped = false,
  showRoom = true,
}: {
  tasks: Task[];
  /** The complete home list, needed when a linked group spans rooms or filters. */
  allTasks?: Task[];
  rooms: Room[];
  defaultRoomId?: string | null;
  grouped?: boolean;
  showRoom?: boolean;
}) {
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragGesture = useRef<DragGesture | null>(null);
  const suppressClick = useRef<string | null>(null);
  const move = useAction(moveTask, KEYS);
  const moveTo = useAction(moveTaskTo, KEYS);
  const orderedAll = allTasks ?? tasks;
  const roomOf = (id: string | null) => rooms.find((r) => r.id === id);
  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);
  const blocks = taskBlocks(orderedAll);
  const movePending = move.isPending || moveTo.isPending;

  function beginDrag(event: React.PointerEvent<HTMLLIElement>, task: Task) {
    if (movePending || (event.pointerType === "mouse" && event.button !== 0)) return;
    if ((event.target as Element).closest("[data-no-drag]")) return;
    const element = event.currentTarget;
    const gesture: DragGesture = {
      pointerId: event.pointerId,
      id: task.id,
      groupId: task.groupId,
      element,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      timer: null,
      overId: null,
      placement: "before",
    };
    gesture.timer = window.setTimeout(() => {
      if (dragGesture.current !== gesture) return;
      gesture.active = true;
      element.style.touchAction = "none";
      element.setPointerCapture(gesture.pointerId);
      suppressClick.current = gesture.id;
      setDrag({ id: gesture.id, groupId: gesture.groupId, overId: null, placement: "before" });
    }, 400);
    dragGesture.current = gesture;
  }

  function moveDrag(event: React.PointerEvent<HTMLLIElement>) {
    const gesture = dragGesture.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (!gesture.active) {
      if (Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) > 12) {
        if (gesture.timer) window.clearTimeout(gesture.timer);
        dragGesture.current = null;
      }
      return;
    }
    event.preventDefault();
    if (event.clientY < 120) window.scrollBy({ top: -12 });
    else if (event.clientY > window.innerHeight - 120) window.scrollBy({ top: 12 });
    const row = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-task-id]");
    const overId = row?.dataset["taskId"] ?? null;
    if (!overId || overId === gesture.id) return;
    const target = orderedAll.find((item) => item.id === overId);
    if (target?.groupId && target.groupId === gesture.groupId) return;
    const rect = row?.getBoundingClientRect();
    if (!rect) return;
    gesture.overId = overId;
    gesture.placement = event.clientY < rect.top + rect.height / 2 ? "before" : "after";
    setDrag({ id: gesture.id, groupId: gesture.groupId, overId, placement: gesture.placement });
  }

  function endDrag(event: React.PointerEvent<HTMLLIElement>, cancelled = false) {
    const gesture = dragGesture.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    if (gesture.timer) window.clearTimeout(gesture.timer);
    if (gesture.active && !cancelled && gesture.overId) {
      moveTo.mutate({ id: gesture.id, targetId: gesture.overId, placement: gesture.placement });
    }
    dragGesture.current = null;
    setDrag(null);
    gesture.element.style.touchAction = "pan-y";
    if (gesture.element.hasPointerCapture(event.pointerId))
      gesture.element.releasePointerCapture(event.pointerId);
    const draggedId = gesture.id;
    window.setTimeout(() => {
      if (suppressClick.current === draggedId) suppressClick.current = null;
    }, 300);
  }

  function dragHandlers(task: Task): TaskDragHandlers {
    return {
      onPointerDown: (event) => beginDrag(event, task),
      onPointerMove: moveDrag,
      onPointerUp: (event) => endDrag(event),
      onPointerCancel: (event) => endDrag(event, true),
      onContextMenu: (event) => {
        // Long-press must not open the browser's text-selection/callout menu.
        event.preventDefault();
      },
    };
  }

  const groups: { key: string; label: string | null; items: Task[] }[] = grouped
    ? [
        ...rooms.map((r) => ({
          key: r.id,
          label: r.name,
          items: open.filter((t) => t.roomId === r.id),
        })),
        { key: "none", label: "Uten rom", items: open.filter((t) => !roomOf(t.roomId)) },
      ].filter((g) => g.items.length > 0)
    : [{ key: "all", label: null, items: open }];

  const list = (items: Task[], reorderable = false) => (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      {items.map((t) => {
        const blockIndex = blocks.findIndex((block) => block.some((item) => item.id === t.id));
        const group = t.groupId ? orderedAll.filter((item) => item.groupId === t.groupId) : [];
        const groupIndex = group.findIndex((item) => item.id === t.id);
        return (
          <TaskRow
            key={t.id}
            task={t}
            room={showRoom && !grouped ? roomOf(t.roomId) : undefined}
            onOpen={() => {
              if (suppressClick.current === t.id) {
                suppressClick.current = null;
                return;
              }
              setEditing(t);
            }}
            groupSize={group.length}
            groupIndex={groupIndex < 0 ? 0 : groupIndex}
            blockedBy={completionBlocker(orderedAll, t.id)}
            reopenBlockedBy={reopenBlocker(orderedAll, t.id)}
            canMoveUp={blockIndex > 0}
            canMoveDown={blockIndex >= 0 && blockIndex < blocks.length - 1}
            onMove={(direction) => move.mutate({ id: t.id, direction })}
            movePending={movePending}
            reorderable={reorderable}
            dragHandlers={reorderable && !t.done ? dragHandlers(t) : null}
            isDragging={drag?.groupId ? t.groupId === drag.groupId : drag?.id === t.id}
            dropPlacement={drag?.overId === t.id ? drag.placement : null}
          />
        );
      })}
    </ul>
  );

  return (
    <div className="grid gap-3 px-4">
      <Button
        variant="outline"
        className="h-12 justify-start gap-2 border-dashed bg-card text-base"
        onClick={() => setEditing("new")}
      >
        <Plus className="size-5 text-brand" /> Nytt gjøremål
      </Button>
      {open.length > 1 ? (
        <p className="px-1 text-xs text-muted-foreground">
          Hold inne drahåndtaket og dra for å prioritere. Koblede gjøremål flyttes samlet.
        </p>
      ) : null}
      {open.length === 0 ? (
        <p className="rounded-2xl bg-card/60 px-4 py-6 text-center text-sm text-muted-foreground">
          {done.length > 0 ? "Alt er gjort her. Godt jobbet!" : "Ingen gjøremål ennå."}
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.key} className="grid gap-1.5">
            {g.label ? (
              <h2 className="px-1 text-sm font-semibold text-muted-foreground">{g.label}</h2>
            ) : null}
            {list(g.items, true)}
          </section>
        ))
      )}
      {done.length > 0 ? (
        <section className="grid gap-1.5">
          <button
            type="button"
            onClick={() => setShowDone((v) => !v)}
            className="flex items-center gap-1 px-1 text-sm font-semibold text-muted-foreground"
            aria-expanded={showDone}
          >
            <ChevronDown
              className={`size-4 transition-transform ${showDone ? "" : "-rotate-90"}`}
            />{" "}
            Ferdig ({done.length})
          </button>
          {showDone ? list(done) : null}
        </section>
      ) : null}
      <FormSheet
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={editing === "new" ? "Nytt gjøremål" : "Gjøremål"}
      >
        {editing !== null ? (
          <TaskForm
            key={editing === "new" ? "new" : editing.id}
            task={editing === "new" ? null : editing}
            tasks={orderedAll}
            rooms={rooms}
            defaultRoomId={defaultRoomId}
            onDone={() => setEditing(null)}
          />
        ) : null}
      </FormSheet>
    </div>
  );
}
