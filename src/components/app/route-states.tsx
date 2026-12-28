import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export function RouteError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="px-6 py-16 text-center">
      <h1 className="text-xl font-bold text-foreground">Dette lot seg ikke laste</h1>
      <p className="mt-2 text-sm text-muted-foreground">Sjekk nettforbindelsen og prøv igjen.</p>
      <Button
        className="mt-5"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Prøv igjen
      </Button>
    </div>
  );
}

export function RouteNotFound() {
  return (
    <div className="px-6 py-16 text-center">
      <h1 className="text-xl font-bold text-foreground">Fant ikke dette</h1>
      <p className="mt-2 text-sm text-muted-foreground">Det kan ha blitt slettet.</p>
      <Button asChild className="mt-5">
        <Link to="/gjoremal">Til gjøremål</Link>
      </Button>
    </div>
  );
}
