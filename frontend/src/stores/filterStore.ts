import { create } from "zustand";

interface FilterState {
  setupType: string[];
  sector: string;
  minConfidence: number;
  priceRange: [number, number];
  marketCapRange: string;
  scanDate: string;
  page: number;

  setFilter: <K extends keyof FilterValues>(
    key: K,
    value: FilterValues[K],
  ) => void;
  setPage: (page: number) => void;
  resetFilters: () => void;
}

type FilterValues = Pick<
  FilterState,
  | "setupType"
  | "sector"
  | "minConfidence"
  | "priceRange"
  | "marketCapRange"
  | "scanDate"
>;

const defaultFilters: FilterValues & { page: number } = {
  setupType: [],
  sector: "",
  minConfidence: 0,
  priceRange: [0, 10000],
  marketCapRange: "",
  scanDate: "",
  page: 1,
};

export const useFilterStore = create<FilterState>((set) => ({
  ...defaultFilters,

  setFilter: (key, value) => {
    set({ [key]: value, page: 1 });
  },

  setPage: (page) => {
    set({ page });
  },

  resetFilters: () => {
    set(defaultFilters);
  },
}));
