import { create } from "zustand";

interface TradeFormState {
  entryPrice: number;
  stopLoss: number;
  targetPrice: number;
  accountSize: number;
  riskPercent: number;
  shares: number;
  riskAmount: number;
  riskReward: number;

  setField: <K extends keyof TradeFormFields>(
    key: K,
    value: TradeFormFields[K],
  ) => void;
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

const defaultFormState: Pick<
  TradeFormState,
  | "entryPrice"
  | "stopLoss"
  | "targetPrice"
  | "accountSize"
  | "riskPercent"
  | "shares"
  | "riskAmount"
  | "riskReward"
> = {
  entryPrice: 0,
  stopLoss: 0,
  targetPrice: 0,
  accountSize: 25000,
  riskPercent: 1,
  shares: 0,
  riskAmount: 0,
  riskReward: 0,
};

export const useTradeFormStore = create<TradeFormState>((set, get) => ({
  ...defaultFormState,

  setField: (key, value) => {
    set({ [key]: value });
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
