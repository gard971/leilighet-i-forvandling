import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { PageHeader } from "@/components/app/basics";
import { RouteError, RouteNotFound } from "@/components/app/route-states";
import { ShoppingSection } from "@/components/app/shopping";
import { pageHead } from "@/lib/head";
import { roomsQuery, shoppingQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/handleliste")({
  head: () => pageHead("Handleliste", "Det som skal kjøpes inn til oppussingen, med butikk og anslått pris."),
  validateSearch: z.object({ vis: z.string().optional() }),
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(shoppingQuery), context.queryClient.ensureQueryData(roomsQuery)]),
  component: ShoppingPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const tab = "flex-1 rounded-full px-3 py-1.5 text-center text-sm font-medium text-muted-foreground";
const tabOn = "flex-1 rounded-full bg-card px-3 py-1.5 text-center text-sm font-semibold text-foreground shadow-card";

function ShoppingPage() {
  const { data: items } = useSuspenseQuery(shoppingQuery);
  const { data: rooms } = useSuspenseQuery(roomsQuery);
  const { vis } = Route.useSearch();
  const groupBy = vis === "rom" ? "rom" : "butikk";
  const left = items.filter((i) => !i.bought).length;

  return (
    <>
      <PageHeader title="Handleliste" subtitle={left === 0 ? "Ingenting å kjøpe" : `${left} ${left === 1 ? "vare" : "varer"} gjenstår`} />
      <div className="mx-4 mb-3 flex rounded-full bg-muted p-1">
        <Link to="/handleliste" search={{}} className={groupBy === "butikk" ? tabOn : tab}>
          Etter butikk
        </Link>
        <Link to="/handleliste" search={{ vis: "rom" }} className={groupBy === "rom" ? tabOn : tab}>
          Etter rom
        </Link>
      </div>
      <ShoppingSection items={items} rooms={rooms} groupBy={groupBy} />
    </>
  );
}
