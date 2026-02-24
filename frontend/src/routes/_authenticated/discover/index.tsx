import { createFileRoute } from "@tanstack/react-router";
import Discover from "@/pages/Discover";

export interface DiscoverSearch {
  page?: number;
  setupType?: string;
  sector?: string;
  minConfidence?: number;
  minPrice?: number;
  maxPrice?: number;
  marketCap?: string;
  scanDate?: string;
  ordering?: string;
}

export const Route = createFileRoute("/_authenticated/discover/")({
  component: Discover,
  validateSearch: (search: Record<string, unknown>): DiscoverSearch => ({
    page: search.page ? Number(search.page) : undefined,
    setupType: typeof search.setupType === "string" ? search.setupType : undefined,
    sector: typeof search.sector === "string" ? search.sector : undefined,
    minConfidence: search.minConfidence ? Number(search.minConfidence) : undefined,
    minPrice: search.minPrice ? Number(search.minPrice) : undefined,
    maxPrice: search.maxPrice ? Number(search.maxPrice) : undefined,
    marketCap: typeof search.marketCap === "string" ? search.marketCap : undefined,
    scanDate: typeof search.scanDate === "string" ? search.scanDate : undefined,
    ordering: typeof search.ordering === "string" ? search.ordering : undefined,
  }),
});
