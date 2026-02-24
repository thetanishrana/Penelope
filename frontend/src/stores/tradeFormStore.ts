import { create } from "zustand";
import type { Stock } from "@/types";

interface TradeFormState {
  entryPrice: number;
  stopLoss: number;
  targetPrice: number;
  accountSize: number;
  riskPercent: number;
  shares: number;
  riskAmount: number;
  riskReward: number;
  selectedStock: Stock | null;
  notes: string;
  setupType: string | null;

  setField: <K extends keyof TradeFormFields>(
    key: K,
    value: TradeFormFields[K],
  ) => void;
  setSelectedStock: (stock: Stock | null) => void;
  setNotes: (notes: string) => void;
  setSetupType: (type: string | null) => void;
  initializeForm: (source: {
    entryPrice: number;
    stopLoss: number;
    targetPrice: number;
    stock: Stock;
    setupType?: string | null;
    notes?: string;
  }) => void;
  calculatePosition: () => void;
  reset: () => void;
}

type TradeFormFields = Pick<
  TradeFormState,
  | "entryPrice"
  | "stopLoss"
  | "targetPrice"
  | "accountSize"
  | "riskPercent"
>;

const defaultFormState = {
  entryPrice: 0,
  stopLoss: 0,
  targetPrice: 0,
  accountSize: 25000,
  riskPercent: 1,
  shares: 0,
  riskAmount: 0,
  riskReward: 0,
  selectedStock: null as Stock | null,
  notes: "",
  setupType: null as string | null,
};

export const useTradeFormStore = create<TradeFormState>((set, get) => ({
  ...defaultFormState,

  setField: (key, value) => {
    set({ [key]: value });
    if (
      key === "entryPrice" ||
      key === "stopLoss" ||
      key === "targetPrice" ||
      key === "accountSize" ||
      key === "riskPercent"
    ) {
      get().calculatePosition();
    }
  },

  setSelectedStock: (stock) => {
    if (!stock) {
      set({ selectedStock: null, entryPrice: 0, stopLoss: 0, targetPrice: 0, shares: 0, riskAmount: 0, riskReward: 0, notes: "", setupType: null });
    } else {
      set({ selectedStock: stock });
    }
  },

  setNotes: (notes) => {
    set({ notes });
  },

  setSetupType: (type) => {
    set({ setupType: type });
  },

  initializeForm: (source) => {
    set({
      entryPrice: source.entryPrice,
      stopLoss: source.stopLoss,
      targetPrice: source.targetPrice,
      selectedStock: source.stock,
      setupType: source.setupType ?? null,
      notes: source.notes ?? "",
    });
    get().calculatePosition();
  },

  calculatePosition: () => {
    const { entryPrice, stopLoss, targetPrice, accountSize, riskPercent } =
      get();

    if (entryPrice <= 0 || stopLoss <= 0 || entryPrice <= stopLoss) {
      set({ shares: 0, riskAmount: 0, riskReward: 0 });
      return;
    }

    const riskPerShare = entryPrice - stopLoss;
    const maxRiskAmount = accountSize * (riskPercent / 100);
    const calculatedShares = Math.floor(maxRiskAmount / riskPerShare);
    const actualRiskAmount = calculatedShares * riskPerShare;

    let riskReward = 0;
    if (targetPrice > entryPrice && riskPerShare > 0) {
      riskReward = (targetPrice - entryPrice) / riskPerShare;
    }

    set({
      shares: calculatedShares,
      riskAmount: Math.round(actualRiskAmount * 100) / 100,
      riskReward: Math.round(riskReward * 100) / 100,
    });
  },

  reset: () => {
    set(defaultFormState);
  },
}));
