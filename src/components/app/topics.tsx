import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, ChevronRight, MessageCircle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAction } from "@/hooks/use-action";
import { CATEGORIES, categoryLabel } from "@/lib/constants";
import { addTopic, updateTopic } from "@/lib/data.functions";
import type { Room, TopicSummary } from "@/lib/types";
import { Field, FormSheet, RoomChip, RoomSelect } from "./basics";

export function TopicForm({ rooms, defaultRoomId, onDone, topic }: { rooms: Room[]; defaultRoomId: string | null; onDone: () => void; topic?: TopicSummary }) {
  const [title, setTitle] = useState(topic?.title ?? "");
  const [category, setCategory] = useState<string>(topic?.category ?? "mobler");
  const [roomId, setRoomId] = useState<string | null>(topic?.roomId ?? defaultRoomId);
  const add = useAction(addTopic, [["topics"]]);
  const edit = useAction(updateTopic, [["topics"], ["topic", topic?.id]]);
  const navigate = useNavigate();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    if (topic) {
      edit.mutate({ id: topic.id, title: title.trim(), category, roomId }, { onSuccess: onDone });
      return;
    }
    add.mutate(
      { title: title.trim(), category, roomId },
      {
        onSuccess: (res) => {
          onDone();
          void navigate({ to: "/drofting/$topicId", params: { topicId: res.id } });
        },
      },
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Hva skal drøftes?" htmlFor="topic-title">
        <Input id="topic-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="F.eks. Sofa til stua" className="h-11 text-base" autoComplete="off" />
      </Field>
      <Field label="Kategori" htmlFor="topic-category">
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger id="topic-category" className="h-11 w-full text-base" aria-label="Kategori">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CATEGORIES.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label="Rom (valgfritt)" htmlFor="topic-room">
        <RoomSelect id="topic-room" rooms={rooms} value={roomId} onChange={setRoomId} />
      </Field>
      <Button type="submit" size="lg" disabled={add.isPending || edit.isPending || !title.trim()}>
        {topic ? "Lagre endringer" : "Opprett tema"}
      </Button>
    </form>
  );
}

function TopicRow({ topic, room }: { topic: TopicSummary; room: Room | undefined }) {
  return (
    <li>
      <Link
        to="/drofting/$topicId"
        params={{ topicId: topic.id }}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
      >
        <span className="min-w-0">
          <span className="block truncate text-base font-medium text-foreground">{topic.title}</span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span className="rounded-full bg-brand-soft px-2 py-0.5 font-medium text-foreground">{categoryLabel(topic.category)}</span>
            <RoomChip room={room} />
            <span>
              {topic.proposals} forslag
            </span>
            <span className="inline-flex items-center gap-0.5">
              <MessageCircle className="size-3.5" /> {topic.comments}
            </span>
          </span>
        </span>
        {topic.decided ? <CheckCircle2 className="size-5 text-success" aria-label="Avgjort" /> : <ChevronRight className="size-5 text-muted-foreground" />}
      </Link>
    </li>
  );
}

export function TopicSection({ topics, rooms, defaultRoomId = null }: { topics: TopicSummary[]; rooms: Room[]; defaultRoomId?: string | null }) {
  const [creating, setCreating] = useState(false);
  const open = topics.filter((t) => !t.decided);
  const decided = topics.filter((t) => t.decided);
  const roomOf = (id: string | null) => (defaultRoomId ? undefined : rooms.find((r) => r.id === id));

  const list = (rows: TopicSummary[]) => (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      {rows.map((t) => (
        <TopicRow key={t.id} topic={t} room={roomOf(t.roomId)} />
      ))}
    </ul>
  );

  return (
    <div className="grid gap-3 px-4">
      <Button variant="outline" className="h-12 justify-start gap-2 border-dashed bg-card text-base" onClick={() => setCreating(true)}>
        <Plus className="size-5 text-brand" /> Nytt tema
      </Button>
      {topics.length === 0 ? (
        <p className="rounded-2xl bg-card/60 px-4 py-6 text-center text-sm text-muted-foreground">
          Ingen temaer ennå. Start en drøfting om møbler, farger eller løsninger.
        </p>
      ) : null}
      {open.length > 0 ? (
        <section className="grid gap-1.5">
          <h2 className="px-1 text-sm font-semibold text-muted-foreground">Åpne</h2>
          {list(open)}
        </section>
      ) : null}
      {decided.length > 0 ? (
        <section className="grid gap-1.5">
          <h2 className="px-1 text-sm font-semibold text-muted-foreground">Avgjort</h2>
          {list(decided)}
        </section>
      ) : null}
      <FormSheet open={creating} onOpenChange={setCreating} title="Nytt tema">
        {creating ? <TopicForm rooms={rooms} defaultRoomId={defaultRoomId} onDone={() => setCreating(false)} /> : null}
      </FormSheet>
    </div>
  );
}
