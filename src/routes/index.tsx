import { createFileRoute, redirect } from "@tanstack/react-router";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/")({
  head: () => pageHead("Oppussing", "Planlegg oppussingen av leiligheten rom for rom: gjøremål, drøfting, plantegning og handleliste."),
  beforeLoad: () => {
    throw redirect({ to: "/gjoremal" });
  },
  component: () => null,
});
