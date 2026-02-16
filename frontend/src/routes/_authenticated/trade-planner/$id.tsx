import { createFileRoute } from "@tanstack/react-router";
import TradePlanner from "@/pages/TradePlanner";

export const Route = createFileRoute("/_authenticated/trade-planner/$id")({
  component: TradePlanner,
});
