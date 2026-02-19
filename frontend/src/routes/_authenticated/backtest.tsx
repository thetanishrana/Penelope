import { createFileRoute } from "@tanstack/react-router";
import BacktestPage from "@/pages/Backtest";

interface BacktestSearch {
  setup_type?: string;
}

export const Route = createFileRoute("/_authenticated/backtest")({
  validateSearch: (search: Record<string, unknown>): BacktestSearch => ({
    setup_type: typeof search.setup_type === "string" ? search.setup_type : undefined,
  }),
  component: BacktestRoute,
});

function BacktestRoute() {
  const { setup_type } = Route.useSearch();
  return <BacktestPage initialSetupType={setup_type} />;
}
