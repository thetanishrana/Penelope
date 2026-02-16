import { createFileRoute } from "@tanstack/react-router";
import StockDetail from "@/pages/StockDetail";

export const Route = createFileRoute("/_authenticated/stocks/$ticker")({
  component: StockDetail,
});
