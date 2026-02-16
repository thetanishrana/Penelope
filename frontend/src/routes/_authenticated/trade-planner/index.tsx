import { createFileRoute } from "@tanstack/react-router";
import TradePlanner from "@/pages/TradePlanner";

type TradePlannerSearch = {
  setup?: string;
};

export const Route = createFileRoute("/_authenticated/trade-planner/")({
  validateSearch: (search: Record<string, unknown>): TradePlannerSearch => ({
    setup: typeof search.setup === "string" ? search.setup : undefined,
  }),
  component: TradePlanner,
});
