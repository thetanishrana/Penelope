import { createFileRoute } from "@tanstack/react-router";
import WatchlistStockDetail from "@/pages/Watchlists/WatchlistStockDetail";

export const Route = createFileRoute(
  "/_authenticated/watchlists/$watchlistId/$ticker",
)({
  component: WatchlistStockDetail,
});
