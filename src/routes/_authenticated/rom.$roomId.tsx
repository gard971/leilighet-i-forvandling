import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/app/route-states";
import { ShoppingSection } from "@/components/app/shopping";
import { TaskSection } from "@/components/app/tasks";
import { TopicSection } from "@/components/app/topics";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";
import { roomsQuery, shoppingQuery, tasksQuery, topicsQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/rom/$roomId")({
  head: () => pageHead("Rom", "Gjøremål, drøftinger og innkjøp for rommet."),
  loader: async ({ context, params }) => {
    const [rooms] = await Promise.all([
      context.queryClient.ensureQueryData(roomsQuery),
      context.queryClient.ensureQueryData(tasksQuery),
      context.queryClient.ensureQueryData(topicsQuery),
      context.queryClient.ensureQueryData(shoppingQuery),
    ]);
    if (!rooms.some((r) => r.id === params.roomId)) throw notFound();
    return null;
  },
  component: RoomPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function RoomPage() {
  const { roomId } = Route.useParams();
  const { data: rooms } = useSuspenseQuery(roomsQuery);
  const { data: tasks } = useSuspenseQuery(tasksQuery);
  const { data: topics } = useSuspenseQuery(topicsQuery);
  const { data: items } = useSuspenseQuery(shoppingQuery);
  const room = rooms.find((r) => r.id === roomId);
  if (!room) return <RouteNotFound />;

  return (
    <div className="pb-6">
      <div className="px-2 pt-4">
        <Button asChild variant="ghost" size="sm" className="gap-1 text-muted-foreground">
          <Link to="/plantegning">
            <ArrowLeft className="size-4" /> Plantegning
          </Link>
        </Button>
      </div>
      <header className="flex items-center gap-3 px-4 pt-1 pb-4">
        <span className="size-4 shrink-0 rounded-full" style={{ backgroundColor: room.color }} />
        <h1 className="min-w-0 truncate text-3xl font-bold text-foreground">{room.name}</h1>
      </header>
      <h2 className="px-5 pb-2 text-lg font-semibold text-foreground">Gjøremål</h2>
      <TaskSection
        tasks={tasks.filter((t) => t.roomId === roomId)}
        allTasks={tasks}
        rooms={rooms}
        defaultRoomId={roomId}
        showRoom={false}
      />
      <h2 className="px-5 pt-7 pb-2 text-lg font-semibold text-foreground">Drøfting</h2>
      <TopicSection
        topics={topics.filter((t) => t.roomId === roomId)}
        rooms={rooms}
        defaultRoomId={roomId}
      />
      <h2 className="px-5 pt-7 pb-2 text-lg font-semibold text-foreground">Handleliste</h2>
      <ShoppingSection
        items={items.filter((i) => i.roomId === roomId)}
        rooms={rooms}
        groupBy="ingen"
        defaultRoomId={roomId}
      />
    </div>
  );
}
