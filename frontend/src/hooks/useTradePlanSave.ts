import { useNavigate } from "@tanstack/react-router";
import { useToastStore } from "@/stores/toastStore";
import { useTradeFormStore } from "@/stores/tradeFormStore";
import { useCreateTradePlan, useUpdateTradePlan, useActivatePlan } from "@/api/endpoints";
import type { Setup } from "@/types";

export function useTradePlanSave(setup: Setup | null, planId: number | null = null) {
  const navigate = useNavigate();
  const createPlan = useCreateTradePlan();
  const updatePlan = useUpdateTradePlan();
  const activatePlan = useActivatePlan();

  const isSaving = createPlan.isPending || updatePlan.isPending || activatePlan.isPending;

  async function save(activate: boolean) {
    const { selectedStock, entryPrice, stopLoss, targetPrice, riskPercent, notes, reset } =
      useTradeFormStore.getState();

    if (!selectedStock) return;

    try {
      let savedPlanId: number;

      if (planId) {
        // Edit mode — PATCH the existing plan
        const updated = await updatePlan.mutateAsync({
          id: planId,
          entry_price: entryPrice,
          stop_loss: stopLoss,
          target_price: targetPrice,
          notes,
        });
        savedPlanId = updated.id;
      } else {
        // Create mode — POST a new plan
        const created = await createPlan.mutateAsync({
          stock_id: selectedStock.id,
          entry_price: entryPrice,
          stop_loss: stopLoss,
          target_price: targetPrice,
          risk_percent: riskPercent,
          setup_id: setup?.id,
          notes,
        });
        savedPlanId = created.id;
      }

      if (activate) {
        await activatePlan.mutateAsync({
          id: savedPlanId,
          actual_entry_price: entryPrice,
        });
        useToastStore.getState().addToast(
          "success",
          planId ? "Trade plan updated & activated!" : "Trade plan saved & activated!",
        );
      } else {
        useToastStore.getState().addToast(
          "success",
          planId ? "Trade plan updated!" : "Trade plan saved!",
        );
      }

      reset();
      navigate({ to: "/portfolio" });
    } catch {
      useToastStore.getState().addToast("error", "Failed to save trade plan.");
    }
  }

  return { save, isSaving };
}
