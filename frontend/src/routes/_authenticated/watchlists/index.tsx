import { createFileRoute } from "@tanstack/react-router";
import Watchlists from "@/pages/Watchlists";

export const Route = createFileRoute("/_authenticated/watchlists/")({
  component: Watchlists,
});
