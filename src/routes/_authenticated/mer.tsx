import { useEffect, useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Bell, Check, Copy, LogOut, Pencil, Plus, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Field, FormSheet, PageHeader, PersonDot } from "@/components/app/basics";
import { Confirm } from "@/components/app/confirm";
import { useEnablePush } from "@/components/app/push-prompt";
import { RouteError, RouteNotFound } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useAction, useSimpleAction } from "@/hooks/use-action";
import { createInviteFn, logoutFn, mergeMembersFn, regenerateCodeFn, removeMemberFn, renameMemberFn } from "@/lib/auth.functions";
import { NOTIFICATION_TYPES } from "@/lib/constants";
import { deleteRoom, saveRoom } from "@/lib/data.functions";
import { pageHead } from "@/lib/head";
import { sendTestPush, setPushPref } from "@/lib/push.functions";
import { getPushStatus, type PushStatus } from "@/lib/push-client";
import { membersQuery, pushQuery, roomsQuery } from "@/lib/queries";
import type { MemberInfo, Room } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/mer")({
  head: () => pageHead("Mer", "Rom, medlemmer, invitasjon og varsler."),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(roomsQuery),
      context.queryClient.ensureQueryData(membersQuery),
      context.queryClient.ensureQueryData(pushQuery),
    ]),
  component: MorePage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2 px-4">
      <h2 className="px-1 text-sm font-semibold text-muted-foreground">{title}</h2>
      <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">{children}</div>
    </section>
  );
}

function RoomRow({ room }: { room: Room }) {
  const [name, setName] = useState(room.name);
  const save = useAction(saveRoom, [["rooms"]]);
  const remove = useAction(deleteRoom, [["rooms"], ["tasks"], ["topics"], ["shopping"]]);
  const changed = name.trim() !== room.name && name.trim().length > 0;
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
      <span className="size-3 rounded-full" style={{ backgroundColor: room.color }} />
      <Input value={name} onChange={(e) => setName(e.target.value)} aria-label={`Navn på ${room.name}`} className="h-10 text-base" />
      <span className="flex items-center">
        {changed ? (
          <Button size="icon" variant="ghost" aria-label="Lagre navn" disabled={save.isPending} onClick={() => save.mutate({ id: room.id, name: name.trim() })}>
            <Check className="size-4" />
          </Button>
        ) : null}
        <Confirm
          trigger={
            <Button size="icon" variant="ghost" className="text-muted-foreground" aria-label={`Slett ${room.name}`}>
              <Trash2 className="size-4" />
            </Button>
          }
          title={`Slette ${room.name}?`}
          text="Gjøremål, temaer og varer som hører til rommet beholdes, men står da uten rom."
          action="Slett"
          onConfirm={() => remove.mutate({ id: room.id })}
        />
      </span>
    </li>
  );
}

// Names shown on tasks, items and topics come from the member, so those lists refresh too.
const MEMBER_KEYS = [["members"], ["session"], ["tasks"], ["shopping"], ["topics"], ["topic"]];

function MemberSheet({
  member,
  others,
  isMe,
  onClose,
}: {
  member: MemberInfo;
  others: MemberInfo[];
  isMe: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(member.name);
  const [into, setInto] = useState("");
  const rename = useAction(renameMemberFn, MEMBER_KEYS);
  const merge = useAction(mergeMembersFn, MEMBER_KEYS);
  const remove = useAction(removeMemberFn, MEMBER_KEYS);
  const target = others.find((o) => o.id === into);
  const busy = rename.isPending || merge.isPending || remove.isPending;

  // The signed-in person's own name is part of the page context, which is read again here.
  function done(res: { ok: boolean; error?: string }, message: string) {
    if (!res.ok) {
      toast.error(res.error === "taken" ? "Navnet er allerede i bruk. Slå dem sammen i stedet." : "Det gikk ikke. Prøv igjen.");
      return;
    }
    toast.success(message);
    void router.invalidate();
    onClose();
  }

  return (
    <div className="grid gap-6">
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || name.trim() === member.name) return;
          rename.mutate({ id: member.id, name: name.trim() }, { onSuccess: (res) => done(res, "Navnet er endret") });
        }}
      >
        <Field label="Navn" htmlFor="edit-member-name">
          <Input id="edit-member-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="h-11 text-base" />
        </Field>
        <Button type="submit" disabled={busy || !name.trim() || name.trim() === member.name}>
          Lagre navn
        </Button>
      </form>

      {others.length > 0 ? (
        <div className="grid gap-3 border-t border-border pt-5">
          <div className="grid gap-1">
            <p className="text-sm font-medium text-foreground">Samme person med to navn?</p>
            <p className="text-sm text-muted-foreground">
              Slå sammen, så flyttes alt {member.name} har lagt inn, og enhetene som er logget inn som {member.name}, over til navnet du velger.
            </p>
          </div>
          <Select value={into} onValueChange={setInto}>
            <SelectTrigger className="h-11 w-full text-base" aria-label="Slå sammen med">
              <SelectValue placeholder="Velg navn" />
            </SelectTrigger>
            <SelectContent>
              {others.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {target ? (
            <Confirm
              trigger={
                <Button variant="secondary" disabled={busy}>
                  Slå sammen med {target.name}
                </Button>
              }
              title={`Slå sammen ${member.name} og ${target.name}?`}
              text={`${member.name} forsvinner fra listen, og alt blir stående under ${target.name}. Dette kan ikke angres.`}
              action="Slå sammen"
              onConfirm={() => merge.mutate({ fromId: member.id, intoId: target.id }, { onSuccess: (res) => done(res, "Slått sammen") })}
            />
          ) : null}
        </div>
      ) : null}

      {!isMe ? (
        <div className="grid gap-3 border-t border-border pt-5">
          <p className="text-sm text-muted-foreground">
            Fjerner du {member.name}, logges enhetene deres ut. Det de har lagt inn beholdes, men uten navn.
          </p>
          <Confirm
            trigger={
              <Button variant="outline" className="gap-2 text-destructive" disabled={busy}>
                <Trash2 className="size-4" /> Fjern {member.name}
              </Button>
            }
            title={`Fjerne ${member.name}?`}
            text="Enhetene deres logges ut, og det de har lagt inn står igjen uten navn. De kan bli med igjen med koden."
            action="Fjern"
            onConfirm={() => remove.mutate({ id: member.id }, { onSuccess: (res) => done(res, "Fjernet") })}
          />
        </div>
      ) : null}
    </div>
  );
}

const STATUS_TEXT: Record<PushStatus, string> = {
  granted: "Varsler er skrudd på for denne enheten.",
  default: "Varsler er ikke skrudd på for denne enheten ennå.",
  denied: "Varsler er blokkert. Tillat dem for appen i telefonens innstillinger.",
  "needs-install": "På iPhone må appen legges til på hjemskjermen og åpnes derfra før varsler kan skrus på.",
  preview: "Varsler virker ikke i forhåndsvisningen. Åpne den ferdige appen fra hjemskjermen.",
  unsupported: "Denne nettleseren støtter ikke varsler.",
};

function MorePage() {
  const { member } = Route.useRouteContext();
  const { data: rooms } = useSuspenseQuery(roomsQuery);
  const { data: members } = useSuspenseQuery(membersQuery);
  const { data: push } = useSuspenseQuery(pushQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [newRoom, setNewRoom] = useState("");
  const [invite, setInvite] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = members.find((m) => m.id === editingId);
  const addRoom = useAction(saveRoom, [["rooms"]]);
  const setPref = useAction(setPushPref, [["push"]]);
  const createInvite = useSimpleAction(createInviteFn);
  const newCode = useSimpleAction(regenerateCodeFn);
  const logout = useSimpleAction(logoutFn);
  const test = useSimpleAction(sendTestPush);
  const enable = useEnablePush();

  useEffect(() => setStatus(getPushStatus()), []);

  // Someone else merged or removed this person: read who is signed in again.
  const router = useRouter();
  const known = members.some((m) => m.id === member.id);
  useEffect(() => {
    if (known) return;
    void queryClient.invalidateQueries({ queryKey: ["session"] }).then(() => router.invalidate());
  }, [known, queryClient, router]);

  async function share(link: string) {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Rom for rom", text: "Bli med i oppussingsplanen vår", url: link });
        return;
      } catch {
        // The share sheet was closed: fall back to copying.
      }
    }
    await navigator.clipboard.writeText(link);
    toast.success("Lenken er kopiert");
  }

  return (
    <div className="grid gap-6 pb-6">
      <PageHeader title="Mer" subtitle={member.homeName} />

      <Card title="Rom">
        {rooms.length > 0 ? (
          <ul className="grid gap-2">
            {rooms.map((r) => (
              <RoomRow key={r.id} room={r} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Ingen rom ennå. Legg til rom her, eller last opp en plantegning.</p>
        )}
        <form
          className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newRoom.trim()) return;
            addRoom.mutate({ id: null, name: newRoom.trim() }, { onSuccess: () => setNewRoom("") });
          }}
        >
          <Input value={newRoom} onChange={(e) => setNewRoom(e.target.value)} placeholder="Nytt rom, f.eks. Kjøkken" aria-label="Nytt rom" className="h-11 text-base" />
          <Button type="submit" className="h-11 gap-1" disabled={addRoom.isPending || !newRoom.trim()}>
            <Plus className="size-4" /> Legg til
          </Button>
        </form>
      </Card>

      <Card title="Husstanden">
        <ul className="grid gap-2">
          {members.map((m) => (
            <li key={m.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 text-base text-foreground">
              <PersonDot name={m.name} color={m.color} />
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate">{m.name}</span>
                {m.id === member.id ? <span className="shrink-0 text-xs text-muted-foreground">(deg)</span> : null}
              </span>
              <Button size="icon" variant="ghost" className="text-muted-foreground" aria-label={`Endre ${m.name}`} onClick={() => setEditingId(m.id)}>
                <Pencil className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
        <Button
          variant="secondary"
          className="gap-2"
          disabled={createInvite.isPending}
          onClick={() =>
            createInvite.mutate(undefined, {
              onSuccess: (res) => {
                const link = `${window.location.origin}/bli-med/${res.token}`;
                setInvite(link);
                void share(link);
              },
            })
          }
        >
          <Share2 className="size-4" /> Inviter noen
        </Button>
        {invite ? (
          <div className="grid gap-1.5">
            <p className="text-xs text-muted-foreground">Lenken virker i 7 dager. Den som åpner den, skriver bare navnet sitt.</p>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <Input readOnly value={invite} aria-label="Invitasjonslenke" className="h-10 text-sm" onFocus={(e) => e.target.select()} />
              <Button variant="outline" size="icon" aria-label="Kopier lenke" onClick={() => void navigator.clipboard.writeText(invite).then(() => toast.success("Lenken er kopiert"))}>
                <Copy className="size-4" />
              </Button>
            </div>
          </div>
        ) : null}
        <Confirm
          trigger={
            <Button variant="ghost" className="justify-start px-0 text-muted-foreground">
              Lag ny husstandskode
            </Button>
          }
          title="Lage ny husstandskode?"
          text="Den gamle koden slutter å virke, og alle andre må bli med på nytt med ny kode eller invitasjon."
          action="Lag ny kode"
          onConfirm={() => newCode.mutate(undefined, { onSuccess: (res) => setCode(res.code) })}
        />
        {code ? (
          <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-foreground">
            Ny kode: <strong className="font-display tracking-widest">{code}</strong>. Ta vare på den – den vises bare nå.
          </p>
        ) : null}
      </Card>

      <Card title="Varsler">
        <p className="flex items-start gap-2 text-sm text-foreground">
          <Bell className="mt-0.5 size-4 shrink-0 text-brand" />
          <span>{status ? STATUS_TEXT[status] : "Sjekker varsler …"}</span>
        </p>
        {status === "default" ? (
          <Button onClick={() => void enable().then(() => setStatus(getPushStatus()))}>Skru på varsler</Button>
        ) : null}
        {status === "granted" ? (
          <Button
            variant="outline"
            disabled={test.isPending}
            onClick={() =>
              void enable().then((ok) => {
                if (ok) test.mutate(undefined, { onSuccess: (res) => toast(res.sent > 0 ? "Testvarsel sendt" : "Fant ingen enhet å sende til") });
              })
            }
          >
            Send testvarsel
          </Button>
        ) : null}
        <ul className="grid gap-3 border-t border-border pt-3">
          {NOTIFICATION_TYPES.map((t) => (
            <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <label htmlFor={`pref-${t.id}`} className="text-base text-foreground">
                {t.label}
              </label>
              <Switch
                id={`pref-${t.id}`}
                checked={push.prefs[t.id] !== false}
                disabled={setPref.isPending}
                onCheckedChange={(enabled) => setPref.mutate({ type: t.id, enabled })}
              />
            </li>
          ))}
        </ul>
      </Card>

      <FormSheet open={Boolean(editing)} onOpenChange={(open) => (open ? null : setEditingId(null))} title={editing ? `Endre ${editing.name}` : "Endre"}>
        {editing ? (
          <MemberSheet
            key={editing.id}
            member={editing}
            others={members.filter((m) => m.id !== editing.id)}
            isMe={editing.id === member.id}
            onClose={() => setEditingId(null)}
          />
        ) : null}
      </FormSheet>

      <div className="px-4">
        <Button
          variant="ghost"
          className="w-full gap-2 text-muted-foreground"
          disabled={logout.isPending}
          onClick={() =>
            logout.mutate(undefined, {
              onSuccess: () => {
                queryClient.clear();
                void navigate({ to: "/logg-inn" });
              },
            })
          }
        >
          <LogOut className="size-4" /> Logg ut på denne enheten
        </Button>
      </div>
    </div>
  );
}
