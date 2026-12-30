import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AuthShell } from "@/components/app/auth-shell";
import { NamePicker } from "@/components/app/name-picker";
import { RouteError, RouteNotFound } from "@/components/app/route-states";
import { Button } from "@/components/ui/button";
import { joinInviteFn, namesForInviteFn } from "@/lib/auth.functions";
import { pageHead } from "@/lib/head";
import { sessionQuery } from "@/lib/queries";

const ERRORS = {
  blocked: "For mange forsøk. Vent litt og prøv igjen.",
  wrong: "Invitasjonen er ugyldig eller utløpt. Be om en ny lenke.",
} as const;

// Looked up once per visit: every lookup counts against the attempt limit.
const inviteQuery = (token: string) =>
  queryOptions({
    queryKey: ["invite", token],
    queryFn: () => namesForInviteFn({ data: { token } }),
    staleTime: Infinity,
    retry: false,
  });

export const Route = createFileRoute("/bli-med/$token")({
  head: () => ({
    ...pageHead("Bli med", "Du er invitert til husstandens oppussingsplan."),
    meta: [...pageHead("Bli med", "Du er invitert til husstandens oppussingsplan.").meta, { name: "robots", content: "noindex" }],
  }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(inviteQuery(params.token)),
  component: InvitePage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function InvitePage() {
  const { token } = Route.useParams();
  const { data: invite } = useSuspenseQuery(inviteQuery(token));
  const join = useServerFn(joinInviteFn);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(name: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await join({ data: { token, name } });
      if (res.ok) {
        await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
        await navigate({ to: "/gjoremal" });
      } else {
        setError(ERRORS[res.error]);
      }
    } catch {
      setError("Noe gikk galt. Prøv igjen.");
    } finally {
      setBusy(false);
    }
  }

  if (!invite.ok) {
    return (
      <AuthShell title="Lenken virker ikke" text={ERRORS[invite.error]}>
        <Button asChild size="lg" className="w-full">
          <Link to="/logg-inn">Bli med med husstandskode</Link>
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Bli med i boligen" text="Du er invitert til husstandens oppussingsplan. Velg navnet ditt hvis du har vært med før, eller skriv et nytt.">
      <NamePicker members={invite.members} busy={busy} error={error} onPick={(name) => void pick(name)} />
    </AuthShell>
  );
}
