import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { AuthShell } from "@/components/app/auth-shell";
import { Field } from "@/components/app/basics";
import { Confirm } from "@/components/app/confirm";
import { RouteError, RouteNotFound } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAction, useSimpleAction } from "@/hooks/use-action";
import {
  adminSignInFn,
  adminSignOutFn,
  createAiCodeFn,
  deleteHomeFn,
  getAdminOverview,
  getAdminState,
  grantScansFn,
  resetAiFn,
  revokeAiCodeFn,
} from "@/lib/admin.functions";
import { pageHead } from "@/lib/head";
import type { AdminHome, AiCodeInfo } from "@/lib/types";

const stateQuery = queryOptions({ queryKey: ["admin-state"], queryFn: () => getAdminState(), staleTime: 10_000 });
const overviewQuery = queryOptions({ queryKey: ["admin-overview"], queryFn: () => getAdminOverview(), staleTime: 5000 });
const OVERVIEW = [["admin-overview"]];

export const Route = createFileRoute("/admin")({
  head: () => {
    const head = pageHead("Administrasjon", "Administrasjon av Rom for rom.");
    return { meta: [...head.meta, { name: "robots", content: "noindex" }] };
  },
  loader: async ({ context }) => {
    const state = await context.queryClient.fetchQuery(stateQuery);
    if (state.signedIn) await context.queryClient.ensureQueryData(overviewQuery);
    return null;
  },
  component: AdminPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const date = (iso: string) => new Date(iso).toLocaleDateString("nb-NO", { day: "numeric", month: "short", year: "numeric" });
const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toLocaleString("nb-NO", { maximumFractionDigits: 1 })} MB`;

function AdminPage() {
  const { data: state } = useSuspenseQuery(stateQuery);
  if (!state.configured) {
    return (
      <AuthShell title="Administrasjon" text="Siden er stengt til et administratorpassord er satt opp på serveren.">
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-foreground shadow-card">
          Legg inn <code className="font-semibold">ADMIN_PASSWORD</code> med minst 12 tegn i serverens innstillinger, og start serveren på nytt.
        </p>
      </AuthShell>
    );
  }
  return state.signedIn ? <Dashboard /> : <SignIn />;
}

function SignIn() {
  const signIn = useServerFn(adminSignInFn);
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await signIn({ data: { password } });
      if (res.ok) {
        await queryClient.prefetchQuery(overviewQuery);
        await queryClient.invalidateQueries({ queryKey: stateQuery.queryKey });
      } else {
        setError(
          res.error === "blocked"
            ? "For mange forsøk. Vent litt og prøv igjen."
            : res.error === "not_set"
              ? "Administratorpassord er ikke satt opp på serveren."
              : "Passordet stemmer ikke.",
        );
      }
    } catch {
      setError("Noe gikk galt. Prøv igjen.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Administrasjon" text="Logg inn med administratorpassordet.">
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Administratorpassord" htmlFor="admin-password">
          <Input id="admin-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 text-base" autoComplete="current-password" />
        </Field>
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={busy || !password}>
          Logg inn
        </Button>
      </form>
    </AuthShell>
  );
}

function Section({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <div>
        <h2 className="font-display text-xl font-semibold text-foreground">{title}</h2>
        {text ? <p className="mt-0.5 text-sm text-muted-foreground">{text}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Dashboard() {
  const { data } = useSuspenseQuery(overviewQuery);
  const queryClient = useQueryClient();
  const signOut = useSimpleAction(adminSignOutFn);
  const s = data.stats;
  const tiles: [string, string][] = [
    ["Boliger", String(s.homes)],
    ["Medlemmer", String(s.members)],
    ["AI-lesinger brukt", String(s.aiScans)],
    ["Gjøremål", `${s.tasksDone} av ${s.tasks} gjort`],
    ["Handlelistevarer", String(s.shoppingItems)],
    ["Drøftingstemaer", String(s.topics)],
    ["Filer", `${s.files} (${megabytes(s.fileBytes)})`],
    ["Enheter med varsler", String(s.devicesWithPush)],
  ];
  return (
    <div className="mx-auto grid max-w-3xl gap-8 px-4 py-8">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-3xl font-bold text-foreground">Administrasjon</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Rom for rom</p>
        </div>
        <Button
          variant="outline"
          disabled={signOut.isPending}
          onClick={() => signOut.mutate(undefined, { onSuccess: () => queryClient.invalidateQueries({ queryKey: stateQuery.queryKey }) })}
        >
          Logg ut
        </Button>
      </header>

      <Section title="Statistikk" text="Bare totaltall. Siden viser aldri medlemsnavn, innhold eller filer, og appen sporer ikke besøkende.">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-border bg-card p-4 shadow-card">
              <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
              <dd className="mt-1 font-display text-xl font-semibold text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title="AI-koder" text="Hver bolig får én AI-lesing gratis. En kode gir flere, og virker én gang per bolig.">
        <NewCode />
        {data.codes.length > 0 ? (
          <ul className="grid gap-2">
            {data.codes.map((c) => (
              <CodeRow key={c.id} code={c} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Ingen koder ennå.</p>
        )}
      </Section>

      <Section title="Boliger" text="Navn, opprettet og antall – ikke hvem som bor der eller hva de har skrevet.">
        {data.homes.length > 0 ? (
          <ul className="grid gap-2">
            {data.homes.map((h) => (
              <HomeRow key={h.id} home={h} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Ingen boliger ennå.</p>
        )}
      </Section>
    </div>
  );
}

function NewCode() {
  const create = useAction(createAiCodeFn, OVERVIEW);
  const [label, setLabel] = useState("");
  const [maxHomes, setMaxHomes] = useState("1");
  const [scans, setScans] = useState("10");
  const [code, setCode] = useState<string | null>(null);
  const homes = Number.parseInt(maxHomes, 10);
  const count = scans.trim() === "" ? null : Number.parseInt(scans, 10);
  const valid = label.trim().length > 0 && homes >= 1 && homes <= 1000 && (count === null || (count >= 1 && count <= 1000));

  return (
    <form
      className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-card"
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate(
          { label: label.trim(), maxHomes: homes, scans: count },
          {
            onSuccess: (res) => {
              setCode(res.code);
              setLabel("");
            },
          },
        );
      }}
    >
      <Field label="Hva er koden til?" htmlFor="code-label">
        <Input id="code-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="F.eks. Testgruppe januar" className="h-11 text-base" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Antall boliger" htmlFor="code-homes">
          <Input id="code-homes" inputMode="numeric" value={maxHomes} onChange={(e) => setMaxHomes(e.target.value)} className="h-11 text-base" />
        </Field>
        <Field label="Lesinger per bolig" htmlFor="code-scans">
          <Input id="code-scans" inputMode="numeric" value={scans} onChange={(e) => setScans(e.target.value)} placeholder="Ubegrenset" className="h-11 text-base" />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">La «Lesinger per bolig» stå tomt for ubegrenset.</p>
      <Button type="submit" disabled={!valid || create.isPending}>
        Lag kode
      </Button>
      {code ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-brand-soft px-3 py-2">
          <p className="min-w-0 text-sm text-foreground">
            Ny kode: <strong className="font-display tracking-widest" data-testid="new-ai-code">{code}</strong>
            <span className="block text-xs text-muted-foreground">Ta vare på den – den vises bare nå.</span>
          </p>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Kopier koden"
            onClick={() => void navigator.clipboard.writeText(code).then(() => toast.success("Koden er kopiert"))}
          >
            <Copy className="size-4" />
          </Button>
        </div>
      ) : null}
    </form>
  );
}

function CodeRow({ code }: { code: AiCodeInfo }) {
  const revoke = useAction(revokeAiCodeFn, OVERVIEW);
  const usedUp = code.uses >= code.maxHomes;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="min-w-0">
        <p className="truncate text-base font-medium text-foreground">{code.label}</p>
        <p className="text-sm text-muted-foreground">
          Brukt av {code.uses} av {code.maxHomes} boliger · {code.scans === null ? "ubegrenset" : `${code.scans} lesinger`} per bolig · laget {date(code.createdAt)}
        </p>
      </div>
      {code.revoked ? (
        <span className="shrink-0 text-sm font-medium text-muted-foreground">Trukket tilbake</span>
      ) : usedUp ? (
        <span className="shrink-0 text-sm font-medium text-muted-foreground">Brukt opp</span>
      ) : (
        <Confirm
          trigger={
            <Button variant="outline" size="sm" aria-label={`Trekk tilbake ${code.label}`}>
              Trekk tilbake
            </Button>
          }
          title="Trekke tilbake koden?"
          text="Koden kan ikke brukes av flere boliger. Boliger som allerede har brukt den, beholder lesingene sine."
          action="Trekk tilbake"
          onConfirm={() => revoke.mutate({ id: code.id })}
        />
      )}
    </li>
  );
}

function HomeRow({ home }: { home: AdminHome }) {
  const grant = useAction(grantScansFn, OVERVIEW);
  const reset = useAction(resetAiFn, OVERVIEW);
  const remove = useAction(deleteHomeFn, OVERVIEW);
  return (
    <li className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-card">
      <div className="min-w-0">
        <p className="truncate text-base font-medium text-foreground">{home.name}</p>
        <p className="text-sm text-muted-foreground">
          Opprettet {date(home.createdAt)} · {home.members} {home.members === 1 ? "medlem" : "medlemmer"} · {megabytes(home.fileBytes)} filer
        </p>
        <p className="text-sm text-foreground">
          AI-lesinger: {home.aiScans} brukt av {home.aiLimit === null ? "ubegrenset" : home.aiLimit}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={grant.isPending} aria-label={`Gi ${home.name} 5 lesinger`} onClick={() => grant.mutate({ homeId: home.id, count: 5 })}>
          + 5 lesinger
        </Button>
        <Button variant="outline" size="sm" disabled={reset.isPending} aria-label={`Fjern ekstra lesinger for ${home.name}`} onClick={() => reset.mutate({ homeId: home.id })}>
          Fjern ekstra lesinger
        </Button>
        <Confirm
          trigger={
            <Button variant="ghost" size="sm" className="text-destructive" aria-label={`Slett ${home.name}`}>
              Slett bolig
            </Button>
          }
          title={`Slette ${home.name}?`}
          text="Boligen slettes med alle medlemmer, rom, gjøremål, drøftinger, handleliste og filer. Dette kan ikke angres."
          action="Slett bolig"
          onConfirm={() => remove.mutate({ homeId: home.id })}
        />
      </div>
    </li>
  );
}
