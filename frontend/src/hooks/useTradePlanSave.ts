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

  const isSaving = createPlan.isPending || updatePlan.isPending;
  const isActivating = activatePlan.isPending;

  /** Save (or update) the plan, toast, reset form, and navigate to /portfolio. */
  async function save() {
    const { selectedStock, entryPrice, stopLoss, targetPrice, riskPercent, notes, reset } =
      useTradeFormStore.getState();

    if (!selectedStock) return;

    try {
      if (planId) {
        await updatePlan.mutateAsync({
          id: planId,
          entry_price: entryPrice,
          stop_loss: stopLoss,
          target_price: targetPrice,
          notes,
        });
      } else {
        await createPlan.mutateAsync({
          stock_id: selectedStock.id,
          entry_price: entryPrice,
          stop_loss: stopLoss,
          target_price: targetPrice,
          risk_percent: riskPercent,
          setup_id: setup?.id,
          notes,
        });
      }

      useToastStore.getState().addToast(
        "success",
        planId ? "Trade plan updated!" : "Trade plan saved!",
      );
      reset();
      navigate({ to: "/portfolio" });
    } catch {
      useToastStore.getState().addToast("error", "Failed to save trade plan.");
    }
  }

  /** Save (or update) the plan, activate it with the fill price, toast, reset, and navigate. */
  async function saveAndActivate(actualEntryPrice: number) {
    const { selectedStock, entryPrice, stopLoss, targetPrice, riskPercent, notes, reset } =
      useTradeFormStore.getState();

    if (!selectedStock) return;

    try {
      let id: number;
      if (planId) {
        const updated = await updatePlan.mutateAsync({
          id: planId,
          entry_price: entryPrice,
          stop_loss: stopLoss,
          target_price: targetPrice,
          notes,
        });
        id = updated.id;
      } else {
        const created = await createPlan.mutateAsync({
          stock_id: selectedStock.id,
          entry_price: entryPrice,
          stop_loss: stopLoss,
          target_price: targetPrice,
          risk_percent: riskPercent,
          setup_id: setup?.id,
          notes,
        });
        id = created.id;
      }

      await activatePlan.mutateAsync({ id, actual_entry_price: actualEntryPrice });

      useToastStore.getState().addToast("success", "Trade plan activated!");
      reset();
      navigate({ to: "/portfolio" });
    } catch {
      useToastStore.getState().addToast("error", "Failed to save or activate trade plan.");
    }
  }

  return { save, saveAndActivate, isSaving, isActivating };
}
