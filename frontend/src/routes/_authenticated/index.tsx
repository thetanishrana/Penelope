import { createFileRoute } from "@tanstack/react-router";
import DailyBriefing from "@/pages/DailyBriefing";

export const Route = createFileRoute("/_authenticated/")({
  component: DailyBriefing,
});
