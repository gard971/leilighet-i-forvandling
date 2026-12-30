import { useState } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { RouteError, RouteNotFound } from "@/components/app/route-states";
import { AuthShell } from "@/components/app/auth-shell";
import { Field } from "@/components/app/basics";
import { NamePicker } from "@/components/app/name-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createHomeFn, joinHomeFn, namesForCodeFn } from "@/lib/auth.functions";
import { pageHead } from "@/lib/head";
import { sessionQuery } from "@/lib/queries";
import type { MemberInfo } from "@/lib/types";

const JOIN_ERRORS = {
  blocked: "For mange forsøk. Vent litt og prøv igjen.",
  wrong: "Koden stemmer ikke. Sjekk den og prøv igjen.",
} as const;

export const Route = createFileRoute("/logg-inn")({
  head: () => pageHead("Kom i gang", "Bli med i husstandens oppussingsplan med den felles koden."),
  loader: async ({ context }) => {
    const session = await context.queryClient.fetchQuery(sessionQuery);
    if (session.member) throw redirect({ to: "/gjoremal" });
    return null;
  },
  component: LoginPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function LoginPage() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const createHome = useServerFn(createHomeFn);
  const joinHome = useServerFn(joinHomeFn);
  const namesForCode = useServerFn(namesForCodeFn);
  const [known, setKnown] = useState<MemberInfo[] | null>(null);
  const [homeName, setHomeName] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newCode, setNewCode] = useState<string | null>(null);
  const [mode, setMode] = useState<"join" | "create">(session.homeExists ? "join" : "create");
  const creating = mode === "create";

  async function enter() {
    await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
    await navigate({ to: "/gjoremal" });
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      console.error(err);
      setError("Noe gikk galt. Prøv igjen.");
    } finally {
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void run(async () => {
      if (creating) {
        const res = await createHome({ data: { homeName: homeName.trim(), name: name.trim() } });
        setNewCode(res.code);
      } else {
        const res = await namesForCode({ data: { code } });
        if (res.ok) setKnown(res.members);
        else setError(JOIN_ERRORS[res.error]);
      }
    });
  }

  function join(memberName: string) {
    void run(async () => {
      const res = await joinHome({ data: { code, name: memberName } });
      if (res.ok) await enter();
      else setError(JOIN_ERRORS[res.error]);
    });
  }

  if (newCode) {
    return (
      <AuthShell title="Boligen er klar" text="Dette er husstandens kode. Ta vare på den – den vises bare nå. De andre kan også bli med via en invitasjonslenke fra «Mer».">
        <div className="rounded-2xl border border-border bg-card p-5 text-center shadow-card">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Husstandskode</p>
          <p className="mt-2 font-display text-3xl font-bold tracking-widest text-primary" data-testid="home-code">
            {newCode}
          </p>
          <Button
            variant="outline"
            className="mt-4 gap-2"
            onClick={() => {
              void navigator.clipboard.writeText(newCode).then(() => toast.success("Koden er kopiert"));
            }}
          >
            <Copy className="size-4" /> Kopier koden
          </Button>
        </div>
        <Button size="lg" className="mt-5 w-full" onClick={() => void enter()}>
          Fortsett til appen
        </Button>
      </AuthShell>
    );
  }

  if (known && !creating) {
    return (
      <AuthShell title="Hvem er du?" text="Velg navnet ditt for å fortsette som samme person på denne enheten, eller skriv et nytt navn.">
        <NamePicker members={known} busy={busy} error={error} onPick={join} />
        <Button
          type="button"
          variant="ghost"
          className="mt-2 w-full"
          onClick={() => {
            setError(null);
            setKnown(null);
          }}
        >
          Tilbake
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Rom for rom"
      text={creating ? "Opprett boligen dere skal pusse opp. Du får en egen kode som bare de du deler den med kan bruke for å bli med." : "Skriv inn boligens kode. Du trenger bare gjøre dette én gang på denne enheten."}
    >
      <form onSubmit={submit} className="grid gap-4">
        {creating ? (
          <Field label="Navn på boligen" htmlFor="home-name">
            <Input id="home-name" value={homeName} onChange={(e) => setHomeName(e.target.value)} placeholder="F.eks. Leiligheten i Storgata" className="h-12 text-base" autoComplete="off" />
          </Field>
        ) : (
          <Field label="Husstandskode" htmlFor="home-code">
            <Input id="home-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" className="h-12 text-base tracking-widest uppercase" autoComplete="off" autoCapitalize="characters" />
          </Field>
        )}
        {creating ? (
          <Field label="Navnet ditt" htmlFor="member-name">
            <Input id="member-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Fornavn" className="h-12 text-base" autoComplete="given-name" />
          </Field>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={busy || (creating ? !homeName.trim() || !name.trim() : !code.trim())}>
          {creating ? "Opprett boligen" : "Fortsett"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setError(null);
            setMode(creating ? "join" : "create");
          }}
        >
          {creating ? "Har du en kode? Bli med i en bolig" : "Opprett en ny bolig"}
        </Button>
      </form>
    </AuthShell>
  );
}
