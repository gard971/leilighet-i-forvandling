import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/app/basics";
import { RouteError, RouteNotFound } from "@/components/app/route-states";
import { TopicSection } from "@/components/app/topics";
import { pageHead } from "@/lib/head";
import { roomsQuery, topicsQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/drofting/")({
  head: () => pageHead("Drøfting", "Drøft møbler, farger og løsninger, og bli enige om hva dere velger."),
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(topicsQuery), context.queryClient.ensureQueryData(roomsQuery)]),
  component: TopicsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function TopicsPage() {
  const { data: topics } = useSuspenseQuery(topicsQuery);
  const { data: rooms } = useSuspenseQuery(roomsQuery);
  const open = topics.filter((t) => !t.decided).length;
  return (
    <>
      <PageHeader title="Drøfting" subtitle={open === 0 ? "Ingen åpne temaer" : `${open} ${open === 1 ? "åpent tema" : "åpne temaer"}`} />
      <TopicSection topics={topics} rooms={rooms} />
    </>
  );
}
