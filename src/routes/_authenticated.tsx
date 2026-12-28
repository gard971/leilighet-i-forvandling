import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import { ListChecks, Map as MapIcon, Menu, MessagesSquare, ShoppingCart } from "lucide-react";
import { InstallHint, PushPrompt } from "@/components/app/push-prompt";
import { sessionQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ context }) => {
    const session = await context.queryClient.fetchQuery(sessionQuery);
    if (!session.member) throw redirect({ to: "/logg-inn" });
    return { member: session.member };
  },
  component: AppLayout,
});

const TABS = [
  { to: "/gjoremal", label: "Gjøremål", icon: ListChecks },
  { to: "/drofting", label: "Drøfting", icon: MessagesSquare },
  { to: "/plantegning", label: "Plantegning", icon: MapIcon },
  { to: "/handleliste", label: "Handleliste", icon: ShoppingCart },
  { to: "/mer", label: "Mer", icon: Menu },
] as const;

function AppLayout() {
  return (
    <div className="mx-auto min-h-dvh max-w-lg pt-[env(safe-area-inset-top)] pb-[calc(5rem+env(safe-area-inset-bottom))]">
      <InstallHint />
      <main>
        <Outlet />
      </main>
      <nav
        aria-label="Hovedmeny"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {TABS.map((tab) => (
            <li key={tab.to}>
              <Link
                to={tab.to}
                className="flex flex-col items-center gap-0.5 px-1 pt-2.5 pb-2 text-[11px] font-medium text-muted-foreground"
                activeProps={{ className: "text-primary [&_svg]:text-brand" }}
              >
                <tab.icon className="size-6" />
                {tab.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <PushPrompt />
    </div>
  );
}
