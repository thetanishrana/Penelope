import { useNavigate } from "@tanstack/react-router";
import { useToastStore } from "@/stores/toastStore";
import { useTradeFormStore } from "@/stores/tradeFormStore";
import {
  useCreateTradePlan,
  useCreatePlanFromSetup,
  useActivatePlan,
} from "@/api/endpoints";
import type { Setup } from "@/types";

export function useTradePlanSave(setup: Setup | null) {
  const navigate = useNavigate();
  const createPlan = useCreateTradePlan();
  const createFromSetup = useCreatePlanFromSetup();
  const activatePlan = useActivatePlan();

  const isSaving =
    createPlan.isPending ||
    createFromSetup.isPending ||
    activatePlan.isPending;

  async function save(activate: boolean) {
    const {
      selectedStock,
      entryPrice,
      stopLoss,
      targetPrice,
      shares,
      riskAmount,
      riskReward,
      accountSize,
      riskPercent,
      notes,
      reset,
    } = useTradeFormStore.getState();

    if (!selectedStock) return;

    try {
      let plan;
      if (setup) {
        plan = await createFromSetup.mutateAsync({
          setup_id: setup.id,
          account_size: accountSize,
          risk_percent: riskPercent,
        });
      } else {
        plan = await createPlan.mutateAsync({
          stock_id: selectedStock.id,
          entry_price: entryPrice,
          stop_loss: stopLoss,
          target_price: targetPrice,
          shares,
          risk_amount: riskAmount,
          risk_reward_ratio: riskReward,
          notes,
        });
      }

      if (activate) {
        await activatePlan.mutateAsync({
          id: plan.id,
          actual_entry_price: entryPrice,
        });
        useToastStore.getState().addToast("success", "Trade plan saved & activated!");
      } else {
        useToastStore.getState().addToast("success", "Trade plan saved!");
      }

      reset();
      navigate({ to: "/portfolio" });
    } catch {
      useToastStore.getState().addToast("error", "Failed to save trade plan.");
    }
  }

  return { save, isSaving };
}
