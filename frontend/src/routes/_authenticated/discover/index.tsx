import { createFileRoute } from "@tanstack/react-router";
import Discover from "@/pages/Discover";

export const Route = createFileRoute("/_authenticated/discover/")({
  component: Discover,
});
