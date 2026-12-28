import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AuthShell } from "@/components/app/auth-shell";
import { Field } from "@/components/app/basics";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { joinInviteFn } from "@/lib/auth.functions";
import { pageHead } from "@/lib/head";
import { sessionQuery } from "@/lib/queries";

export const Route = createFileRoute("/bli-med/$token")({
  head: () => ({
    ...pageHead("Bli med", "Du er invitert til husstandens oppussingsplan."),
    meta: [...pageHead("Bli med", "Du er invitert til husstandens oppussingsplan.").meta, { name: "robots", content: "noindex" }],
  }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  const join = useServerFn(joinInviteFn);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await join({ data: { token, name: name.trim() } });
      if (res.ok) {
        await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
        await navigate({ to: "/gjoremal" });
      } else {
        setError(res.error === "blocked" ? "For mange forsøk. Vent litt og prøv igjen." : "Invitasjonen er ugyldig eller utløpt. Be om en ny lenke.");
      }
    } catch {
      setError("Noe gikk galt. Prøv igjen.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title="Bli med i boligen" text="Du er invitert til husstandens oppussingsplan. Skriv navnet ditt, så er du inne.">
      <form onSubmit={submit} className="grid gap-4">
        <Field label="Navnet ditt" htmlFor="invite-name">
          <Input id="invite-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Fornavn" className="h-12 text-base" autoComplete="given-name" />
        </Field>
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={busy || !name.trim()}>
          Bli med
        </Button>
      </form>
    </AuthShell>
  );
}
