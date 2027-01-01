import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { PageHeader } from "@/components/app/basics";
import { RouteError, RouteNotFound } from "@/components/app/route-states";
import { TaskSection } from "@/components/app/tasks";
import { pageHead } from "@/lib/head";
import { roomsQuery, tasksQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/gjoremal")({
  head: () => pageHead("Gjøremål", "Alt som skal gjøres i oppussingen, rom for rom."),
  validateSearch: z.object({ rom: z.string().optional(), gruppert: z.boolean().optional() }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(tasksQuery),
      context.queryClient.ensureQueryData(roomsQuery),
    ]),
  component: TasksPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const chip =
  "shrink-0 rounded-full border border-border bg-card px-3.5 py-1.5 text-sm font-medium text-foreground";
const chipOn =
  "shrink-0 rounded-full border border-primary bg-primary px-3.5 py-1.5 text-sm font-medium text-primary-foreground";

function TasksPage() {
  const { data: tasks } = useSuspenseQuery(tasksQuery);
  const { data: rooms } = useSuspenseQuery(roomsQuery);
  const search = Route.useSearch();
  const room = rooms.find((r) => r.id === search.rom);
  const grouped = search.gruppert === true && !room;
  const shown = room ? tasks.filter((t) => t.roomId === room.id) : tasks;
  const openCount = tasks.filter((t) => !t.done).length;

  return (
    <>
      <PageHeader
        title="Gjøremål"
        subtitle={openCount === 0 ? "Ingenting gjenstår" : `${openCount} gjenstår`}
      />
      <div className="flex gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none]">
        <Link to="/gjoremal" search={{}} className={!room && !grouped ? chipOn : chip}>
          Alle
        </Link>
        <Link to="/gjoremal" search={{ gruppert: true }} className={grouped ? chipOn : chip}>
          Per rom
        </Link>
        {rooms.map((r) => (
          <Link
            key={r.id}
            to="/gjoremal"
            search={{ rom: r.id }}
            className={room?.id === r.id ? chipOn : chip}
          >
            {r.name}
          </Link>
        ))}
      </div>
      <TaskSection
        tasks={shown}
        allTasks={tasks}
        rooms={rooms}
        grouped={grouped}
        defaultRoomId={room?.id ?? null}
        showRoom={!room}
      />
    </>
  );
}
