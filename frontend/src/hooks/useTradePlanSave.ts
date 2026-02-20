import { useNavigate } from "@tanstack/react-router";
import { useToastStore } from "@/stores/toastStore";
import { useTradeFormStore } from "@/stores/tradeFormStore";
import { useCreateTradePlan, useActivatePlan } from "@/api/endpoints";
import type { Setup } from "@/types";

export function useTradePlanSave(setup: Setup | null) {
  const navigate = useNavigate();
  const createPlan = useCreateTradePlan();
  const activatePlan = useActivatePlan();

  const isSaving = createPlan.isPending || activatePlan.isPending;

  async function save(activate: boolean) {
    const { selectedStock, entryPrice, stopLoss, targetPrice, riskPercent, notes, reset } =
      useTradeFormStore.getState();

    if (!selectedStock) return;

    try {
      const plan = await createPlan.mutateAsync({
        stock_id: selectedStock.id,
        entry_price: entryPrice,
        stop_loss: stopLoss,
        target_price: targetPrice,
        risk_percent: riskPercent,
        setup_id: setup?.id,
        notes,
      });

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
