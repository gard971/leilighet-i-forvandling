import { useState } from "react";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { nb } from "date-fns/locale";
import { ArrowLeft, Check, ExternalLink, Pencil, Plus, Send, ShoppingCart, ThumbsUp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AttachmentView, Field, FilePicker, FormSheet, PersonDot, RoomChip } from "@/components/app/basics";
import { TopicForm } from "@/components/app/topics";
import { Confirm } from "@/components/app/confirm";
import { RouteError, RouteNotFound } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAction } from "@/hooks/use-action";
import { categoryLabel } from "@/lib/constants";
import {
  addComment,
  addProposal,
  chooseProposal,
  deleteProposal,
  deleteTopic,
  proposalToShopping,
  toggleVote,
  updateProposal,
  updateComment,
} from "@/lib/data.functions";
import { pageHead } from "@/lib/head";
import { roomsQuery, topicQuery } from "@/lib/queries";
import { formatKr } from "@/lib/shopping-totals";
import type { Attachment, Proposal, TopicComment } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/drofting/$topicId")({
  head: () => pageHead("Drøfting", "Forslag og kommentarer i temaet."),
  loader: async ({ context, params }) => {
    const [topic] = await Promise.all([
      context.queryClient.ensureQueryData(topicQuery(params.topicId)),
      context.queryClient.ensureQueryData(roomsQuery),
    ]);
    if (!topic) throw notFound();
    return null;
  },
  component: TopicPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function ProposalForm({ topicId, onDone, proposal }: { topicId: string; onDone: () => void; proposal?: Proposal }) {
  const [title, setTitle] = useState(proposal?.title ?? "");
  const [note, setNote] = useState(proposal?.note ?? "");
  const [url, setUrl] = useState(proposal?.url ?? "");
  const [price, setPrice] = useState(proposal?.price != null ? String(proposal.price) : "");
  const [file, setFile] = useState<Attachment | null>(proposal?.file ?? null);
  const add = useAction(addProposal, [["topic", topicId], ["topics"]]);
  const edit = useAction(updateProposal, [["topic", topicId], ["topics"]]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const parsed = Number(price.replace(/\s/g, "").replace(",", "."));
    const values = {
        title: title.trim(), note: note.trim(), url: url.trim(),
        price: price.trim() && Number.isFinite(parsed) && parsed >= 0 ? parsed : null,
        fileId: file?.fileId ?? null,
    };
    if (proposal) {
      edit.mutate({ id: proposal.id, ...values }, { onSuccess: onDone });
      return;
    }
    add.mutate(
      {
        topicId,
        title: title.trim(),
        note: note.trim(),
        url: url.trim(),
        price: price.trim() && Number.isFinite(parsed) && parsed >= 0 ? parsed : null,
        fileId: file?.fileId ?? null,
      },
      { onSuccess: onDone },
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Field label="Forslag" htmlFor="proposal-title">
        <Input id="proposal-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="F.eks. Grå hjørnesofa fra Bolia" className="h-11 text-base" autoComplete="off" />
      </Field>
      <Field label="Bilde eller fil">
        <FilePicker value={file} onChange={setFile} label="Legg ved bilde eller fil" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Pris (kr)" htmlFor="proposal-price">
          <Input id="proposal-price" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0" className="h-11 text-base" autoComplete="off" />
        </Field>
        <Field label="Lenke" htmlFor="proposal-url">
          <Input id="proposal-url" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="https://" className="h-11 text-base" autoComplete="off" />
        </Field>
      </div>
      <Field label="Kommentar" htmlFor="proposal-note">
        <Textarea id="proposal-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="text-base" />
      </Field>
      <Button type="submit" size="lg" disabled={add.isPending || edit.isPending || !title.trim()}>
        {proposal ? "Lagre endringer" : "Legg til forslag"}
      </Button>
    </form>
  );
}

function ProposalCard({ topicId, proposal }: { topicId: string; proposal: Proposal }) {
  const [editing, setEditing] = useState(false);
  const keys = [["topic", topicId], ["topics"]];
  const vote = useAction(toggleVote, keys);
  const choose = useAction(chooseProposal, keys);
  const remove = useAction(deleteProposal, keys);
  const toShopping = useAction(proposalToShopping, [["shopping"]]);
  const link = /^https?:\/\//i.test(proposal.url) ? proposal.url : null;

  return (
    <li className={`overflow-hidden rounded-2xl border bg-card shadow-card ${proposal.chosen ? "border-success ring-2 ring-success/30" : "border-border"}`}>
      {proposal.file ? (
        <div className="p-3 pb-0">
          <AttachmentView file={proposal.file} className="aspect-[4/3] w-full" />
        </div>
      ) : null}
      <div className="grid gap-2 p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-foreground">{proposal.title}</h3>
            <p className="text-xs text-muted-foreground">
              {[proposal.createdBy ? `Foreslått av ${proposal.createdBy}` : "", proposal.price != null ? formatKr(proposal.price) : ""].filter(Boolean).join(" · ")}
            </p>
          </div>
          {proposal.chosen ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success px-2.5 py-1 text-xs font-semibold text-primary-foreground">
              <Check className="size-3.5" /> Valgt
            </span>
          ) : null}
        </div>
        {proposal.note ? <p className="text-sm whitespace-pre-wrap text-foreground">{proposal.note}</p> : null}
        {link ? (
          <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-2">
            <ExternalLink className="size-4" /> Åpne lenke
          </a>
        ) : null}
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Button
            variant={proposal.votedByMe ? "default" : "outline"}
            size="sm"
            className="gap-1.5"
            disabled={vote.isPending}
            aria-pressed={proposal.votedByMe}
            aria-label={`Tommel opp: ${proposal.title}`}
            onClick={() => vote.mutate({ proposalId: proposal.id })}
          >
            <ThumbsUp className="size-4" /> {proposal.votes}
          </Button>
          {proposal.chosen ? (
            <>
              <Button
                size="sm"
                className="gap-1.5"
                disabled={toShopping.isPending}
                onClick={() => toShopping.mutate({ proposalId: proposal.id }, { onSuccess: () => toast.success("Lagt i handlelisten") })}
              >
                <ShoppingCart className="size-4" /> Legg i handleliste
              </Button>
              <Button variant="ghost" size="sm" disabled={choose.isPending} onClick={() => choose.mutate({ topicId, proposalId: null })}>
                Angre valg
              </Button>
            </>
          ) : (
            <Button variant="secondary" size="sm" disabled={choose.isPending} onClick={() => choose.mutate({ topicId, proposalId: proposal.id })}>
              Velg dette
            </Button>
          )}
          <Button variant="ghost" size="sm" aria-label={`Rediger forslag: ${proposal.title}`} onClick={() => setEditing(true)}>
            <Pencil className="size-4" /> Rediger
          </Button>
          <Confirm
            trigger={
              <Button variant="ghost" size="icon" className="ml-auto text-muted-foreground" aria-label={`Slett forslag: ${proposal.title}`}>
                <Trash2 className="size-4" />
              </Button>
            }
            title="Slette forslaget?"
            text="Forslaget og stemmene på det blir borte."
            action="Slett"
            onConfirm={() => remove.mutate({ id: proposal.id })}
          />
        </div>
      </div>
      <FormSheet open={editing} onOpenChange={setEditing} title="Rediger forslag">
        {editing ? <ProposalForm topicId={topicId} proposal={proposal} onDone={() => setEditing(false)} /> : null}
      </FormSheet>
    </li>
  );
}

function CommentForm({ topicId, comment, onDone }: { topicId: string; comment: TopicComment; onDone: () => void }) {
  const [body, setBody] = useState(comment.body);
  const [file, setFile] = useState<Attachment | null>(comment.file);
  const edit = useAction(updateComment, [["topic", topicId], ["topics"]]);
  return (
    <form className="grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      edit.mutate({ id: comment.id, body: body.trim(), fileId: file?.fileId ?? null }, { onSuccess: onDone });
    }}>
      <Field label="Kommentar" htmlFor="edit-comment-body">
        <Textarea id="edit-comment-body" value={body} onChange={(e) => setBody(e.target.value)} rows={4} className="text-base" />
      </Field>
      <FilePicker value={file} onChange={setFile} label="Legg ved bilde eller fil" />
      <Button type="submit" size="lg" disabled={edit.isPending || (!body.trim() && !file)}>Lagre endringer</Button>
    </form>
  );
}

function TopicPage() {
  const { topicId } = Route.useParams();
  const { data: topic } = useSuspenseQuery(topicQuery(topicId));
  const { data: rooms } = useSuspenseQuery(roomsQuery);
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [editingTopic, setEditingTopic] = useState(false);
  const [editingComment, setEditingComment] = useState<TopicComment | null>(null);
  const [body, setBody] = useState("");
  const [file, setFile] = useState<Attachment | null>(null);
  const comment = useAction(addComment, [["topic", topicId], ["topics"]]);
  const removeTopic = useAction(deleteTopic, [["topics"]]);

  if (!topic) return <RouteNotFound />;
  const room = rooms.find((r) => r.id === topic.roomId);

  function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() && !file) return;
    comment.mutate(
      { topicId, body: body.trim(), fileId: file?.fileId ?? null },
      {
        onSuccess: () => {
          setBody("");
          setFile(null);
        },
      },
    );
  }

  return (
    <div className="pb-6">
      <div className="flex items-center justify-between px-2 pt-4">
        <Button asChild variant="ghost" size="sm" className="gap-1 text-muted-foreground">
          <Link to="/drofting">
            <ArrowLeft className="size-4" /> Drøfting
          </Link>
        </Button>
        <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" onClick={() => setEditingTopic(true)}><Pencil className="size-4" /> Rediger tema</Button>
        <Confirm
          trigger={
            <Button variant="ghost" size="sm" className="text-muted-foreground">
              Slett tema
            </Button>
          }
          title="Slette temaet?"
          text="Alle forslag og kommentarer i temaet blir borte."
          action="Slett"
          onConfirm={() => removeTopic.mutate({ id: topicId }, { onSuccess: () => void navigate({ to: "/drofting" }) })}
        />
        </div>
      </div>
      <header className="px-4 pt-1 pb-4">
        <h1 className="text-3xl font-bold text-foreground">{topic.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="rounded-full bg-brand-soft px-2 py-0.5 font-medium text-foreground">{categoryLabel(topic.category)}</span>
          <RoomChip room={room} />
          <span className={`rounded-full px-2 py-0.5 font-medium ${topic.decided ? "bg-success text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>
            {topic.decided ? "Avgjort" : "Åpent"}
          </span>
        </div>
      </header>

      <section className="grid gap-3 px-4">
        <h2 className="text-sm font-semibold text-muted-foreground">Forslag</h2>
        {topic.proposalList.length > 0 ? (
          <ul className="grid gap-3">
            {topic.proposalList.map((p) => (
              <ProposalCard key={p.id} topicId={topicId} proposal={p} />
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl bg-card/60 px-4 py-5 text-center text-sm text-muted-foreground">Ingen forslag ennå.</p>
        )}
        <Button variant="outline" className="h-12 justify-start gap-2 border-dashed bg-card text-base" onClick={() => setAdding(true)}>
          <Plus className="size-5 text-brand" /> Nytt forslag
        </Button>
      </section>

      <section className="mt-6 grid gap-3 px-4">
        <h2 className="text-sm font-semibold text-muted-foreground">Kommentarer</h2>
        {topic.commentList.length > 0 ? (
          <ul className="grid gap-3">
            {topic.commentList.map((c) => (
              <li key={c.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2.5">
                <PersonDot name={c.createdBy ?? "?"} color={c.createdByColor} />
                <div className="min-w-0 rounded-2xl rounded-tl-sm bg-card px-3.5 py-2.5 shadow-card">
                  <p className="text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">{c.createdBy ?? "Ukjent"}</span>{" "}
                    <span suppressHydrationWarning>{formatDistanceToNow(new Date(c.createdAt), { locale: nb, addSuffix: true })}</span>
                  </p>
                  <Button variant="ghost" size="sm" className="mt-1" aria-label={`Rediger kommentar: ${c.body || "Vedlegg"}`} onClick={() => setEditingComment(c)}><Pencil className="size-3.5" /> Rediger</Button>
                  {c.body ? <p className="mt-0.5 text-base whitespace-pre-wrap text-foreground">{c.body}</p> : null}
                  {c.file ? (
                    <div className="mt-2">
                      <AttachmentView file={c.file} className="aspect-[4/3] w-full max-w-xs" />
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <form onSubmit={send} className="grid gap-2 rounded-2xl border border-border bg-card p-3">
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} placeholder="Skriv en kommentar …" aria-label="Kommentar" className="border-0 bg-transparent p-1 text-base shadow-none focus-visible:ring-0" />
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
            <FilePicker value={file} onChange={setFile} label="Legg ved bilde eller fil" />
            <Button type="submit" className="h-11 gap-1.5" disabled={comment.isPending || (!body.trim() && !file)}>
              <Send className="size-4" /> Send
            </Button>
          </div>
        </form>
      </section>

      <FormSheet open={editingTopic} onOpenChange={setEditingTopic} title="Rediger tema">
        {editingTopic ? <TopicForm rooms={rooms} topic={topic} defaultRoomId={topic.roomId} onDone={() => setEditingTopic(false)} /> : null}
      </FormSheet>
      <FormSheet open={editingComment !== null} onOpenChange={(open) => { if (!open) setEditingComment(null); }} title="Rediger kommentar">
        {editingComment ? <CommentForm topicId={topicId} comment={editingComment} onDone={() => setEditingComment(null)} /> : null}
      </FormSheet>
      <FormSheet open={adding} onOpenChange={setAdding} title="Nytt forslag">
        {adding ? <ProposalForm topicId={topicId} onDone={() => setAdding(false)} /> : null}
      </FormSheet>
    </div>
  );
}
