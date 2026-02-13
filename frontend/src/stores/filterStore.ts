import { create } from "zustand";

interface FilterState {
  setupType: string[];
  sector: string;
  minConfidence: number;
  priceRange: [number, number];
  marketCapRange: string;
  scanDate: string;

  setFilter: <K extends keyof FilterValues>(
    key: K,
    value: FilterValues[K],
  ) => void;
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

const defaultFilters: FilterValues = {
  setupType: [],
  sector: "",
  minConfidence: 0,
  priceRange: [0, 10000],
  marketCapRange: "",
  scanDate: "",
};

export const useFilterStore = create<FilterState>((set) => ({
  ...defaultFilters,

  setFilter: (key, value) => {
    set({ [key]: value });
  },

  resetFilters: () => {
    set(defaultFilters);
  },
}));
