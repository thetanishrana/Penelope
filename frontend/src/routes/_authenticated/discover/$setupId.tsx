import { createFileRoute } from "@tanstack/react-router";
import SetupDetailPage from "@/pages/Discover/SetupDetailPage";

export const Route = createFileRoute("/_authenticated/discover/$setupId")({
  component: SetupDetailPage,
});
