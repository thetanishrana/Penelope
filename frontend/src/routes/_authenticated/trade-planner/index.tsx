import { createFileRoute } from "@tanstack/react-router";
import TradePlanner from "@/pages/TradePlanner";

type TradePlannerSearch = {
  setup?: string;
  ticker?: string;
};

export const Route = createFileRoute("/_authenticated/trade-planner/")({
  validateSearch: (search: Record<string, unknown>): TradePlannerSearch => ({
    setup: typeof search.setup === "string" ? search.setup : undefined,
    ticker: typeof search.ticker === "string" ? search.ticker : undefined,
  }),
  component: TradePlanner,
});
