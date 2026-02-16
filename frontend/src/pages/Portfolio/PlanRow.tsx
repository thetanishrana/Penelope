import { useState } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import {
  Play,
  Pencil,
  Trash2,
  LogOut,
  Eye,
  FileText,
} from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { STATUS_CONFIG } from "@/lib/constants";
import {
  useActivatePlan,
  useClosePlan,
  useUpdateTradePlan,
} from "@/api/endpoints";
import { Button, Input, Modal } from "@/components/ui";
import { useToastStore } from "@/stores/toastStore";
import type { TradePlan } from "@/types";

interface PlanRowProps {
  plan: TradePlan;
  view: "table" | "card";
}

export default function PlanRow({ plan, view }: PlanRowProps) {
  const navigate = useNavigate();
  const activatePlan = useActivatePlan();
  const closePlan = useClosePlan();
  const deletePlan = useUpdateTradePlan();

  const [showActivateModal, setShowActivateModal] = useState(false);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showEditNotes, setShowEditNotes] = useState(false);
  const [editNotesValue, setEditNotesValue] = useState(plan.notes || "");
  const [closeNotes, setCloseNotes] = useState("");
  const updatePlan = useUpdateTradePlan();
  const [entryPriceInput, setEntryPriceInput] = useState(
    plan.entry_price.toString(),
  );
  const [exitPriceInput, setExitPriceInput] = useState("");

  const statusConfig = STATUS_CONFIG[plan.status];
  const pnl = plan.actual_pnl ?? 0;

  const isClosed =
    plan.status === "CLOSED_WIN" ||
    plan.status === "CLOSED_LOSS" ||
    plan.status === "CANCELLED";

  function handleActivate() {
    activatePlan.mutate(
      {
        id: plan.id,
        actual_entry_price: parseFloat(entryPriceInput),
      },
      {
        onSuccess: () => {
          setShowActivateModal(false);
          useToastStore.getState().addToast("success", `${plan.stock.ticker} activated!`);
        },
        onError: () => {
          useToastStore.getState().addToast("error", "Failed to activate plan");
        },
      },
    );
  }

  function handleClose() {
    closePlan.mutate(
      {
        id: plan.id,
        actual_exit_price: parseFloat(exitPriceInput),
        notes: closeNotes || undefined,
      },
      {
        onSuccess: () => {
          setShowCloseModal(false);
          setCloseNotes("");
          useToastStore.getState().addToast("success", "Position closed!");
        },
        onError: () => {
          useToastStore.getState().addToast("error", "Failed to close position");
        },
      },
    );
  }

  function handleSaveNotes() {
    updatePlan.mutate(
      { id: plan.id, notes: editNotesValue },
      {
        onSuccess: () => {
          setShowEditNotes(false);
          useToastStore.getState().addToast("success", "Notes updated");
        },
        onError: () => {
          useToastStore.getState().addToast("error", "Failed to update notes");
        },
      },
    );
  }

  function handleDelete() {
    deletePlan.mutate(
      { id: plan.id, status: "CANCELLED" },
      {
        onSuccess: () => {
          setShowDeleteModal(false);
          useToastStore.getState().addToast("success", "Trade plan cancelled");
        },
        onError: () => {
          useToastStore.getState().addToast("error", "Failed to cancel plan");
        },
      },
    );
  }

  function handleEdit() {
    navigate({ to: "/trade-planner/$id", params: { id: String(plan.id) } });
  }

  const exitVal = parseFloat(exitPriceInput);
  const entryVal = plan.actual_entry_price ?? plan.entry_price;
  const estimatedPnl =
    exitVal > 0 ? (exitVal - entryVal) * plan.shares : 0;

  // Card view for mobile
  if (view === "card") {
    return (
      <>
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-3">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Link
                to="/stocks/$ticker" params={{ ticker: plan.stock.ticker }}
                onClick={(e) => e.stopPropagation()}
                className="text-lg font-bold text-[var(--text-primary)] hover:text-accent transition-colors"
              >
                {plan.stock.ticker}
              </Link>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs font-medium",
                  statusConfig.bg,
                  statusConfig.text,
                )}
              >
                {statusConfig.label}
              </span>
            </div>
            {!isClosed && pnl !== 0 && (
              <span
                className={cn(
                  "font-data text-sm font-bold",
                  pnl >= 0 ? "text-emerald-500" : "text-rose-500",
                )}
              >
                {pnl >= 0 ? "+" : ""}
                {formatCurrency(pnl)}
              </span>
            )}
          </div>

          <div className="mb-3 grid grid-cols-4 gap-2 text-center text-xs">
            <div>
              <p className="text-[var(--text-secondary)]">Entry</p>
              <p className="font-data font-semibold text-[var(--text-primary)]">
                {formatCurrency(plan.entry_price)}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-secondary)]">Stop</p>
              <p className="font-data font-semibold text-rose-500">
                {formatCurrency(plan.stop_loss)}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-secondary)]">Target</p>
              <p className="font-data font-semibold text-emerald-500">
                {formatCurrency(plan.target_price)}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-secondary)]">R:R</p>
              <p className="font-data font-semibold text-[var(--text-primary)]">
                {plan.risk_reward_ratio.toFixed(1)}:1
              </p>
            </div>
          </div>

          {plan.notes && (
            <div className="mb-3 rounded-lg bg-[var(--bg-tertiary)] px-3 py-2">
              <p className="text-xs font-medium text-[var(--text-secondary)] mb-1">Notes</p>
              <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap line-clamp-3">{plan.notes}</p>
            </div>
          )}

          <div className="flex gap-2">
            {plan.status === "PLANNED" && (
              <>
                <Button
                  size="sm"
                  className="flex-1 bg-emerald-500 hover:bg-emerald-600 focus:ring-emerald-500"
                  icon={<Play className="h-3 w-3" />}
                  onClick={() => setShowActivateModal(true)}
                >
                  Activate
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Pencil className="h-3 w-3" />}
                  onClick={handleEdit}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<FileText className="h-3 w-3" />}
                  onClick={() => { setEditNotesValue(plan.notes || ""); setShowEditNotes(true); }}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  className="border-rose-500/20 text-rose-500 hover:bg-rose-500/10"
                  icon={<Trash2 className="h-3 w-3" />}
                  onClick={() => setShowDeleteModal(true)}
                />
              </>
            )}
            {plan.status === "ACTIVE" && (
              <>
                <Button
                  variant="danger"
                  size="sm"
                  className="flex-1"
                  icon={<LogOut className="h-3 w-3" />}
                  onClick={() => setShowCloseModal(true)}
                >
                  Close
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Pencil className="h-3 w-3" />}
                  onClick={handleEdit}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<FileText className="h-3 w-3" />}
                  onClick={() => { setEditNotesValue(plan.notes || ""); setShowEditNotes(true); }}
                />
              </>
            )}
            {isClosed && (
              <Button
                variant="secondary"
                size="sm"
                fullWidth
                icon={<Eye className="h-3 w-3" />}
                onClick={handleEdit}
              >
                View Details
              </Button>
            )}
          </div>
        </div>

        {/* Modals */}
        <Modal
          open={showActivateModal}
          onClose={() => setShowActivateModal(false)}
          title="Activate Trade"
          footer={
            <div className="flex gap-3">
              <Button
                variant="secondary"
                fullWidth
                onClick={() => setShowActivateModal(false)}
              >
                Cancel
              </Button>
              <Button
                fullWidth
                className="bg-emerald-500 hover:bg-emerald-600 focus:ring-emerald-500"
                disabled={!entryPriceInput}
                loading={activatePlan.isPending}
                onClick={handleActivate}
              >
                {activatePlan.isPending ? "Activating..." : "Activate"}
              </Button>
            </div>
          }
        >
          <p className="mb-3 text-sm text-[var(--text-secondary)]">
            Enter the actual entry price for this trade.
          </p>
          <Input
            label="Actual Entry Price"
            type="number"
            step="0.01"
            value={entryPriceInput}
            onChange={(e) => setEntryPriceInput(e.target.value)}
          />
        </Modal>

        <Modal
          open={showCloseModal}
          onClose={() => setShowCloseModal(false)}
          title="Close Position"
          footer={
            <div className="flex gap-3">
              <Button
                variant="secondary"
                fullWidth
                onClick={() => setShowCloseModal(false)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                fullWidth
                disabled={!exitPriceInput}
                loading={closePlan.isPending}
                onClick={handleClose}
              >
                {closePlan.isPending ? "Closing..." : "Confirm Close"}
              </Button>
            </div>
          }
        >
          <p className="mb-3 text-sm text-[var(--text-secondary)]">
            Enter the actual exit price to close{" "}
            <span className="font-bold">{plan.stock.ticker}</span>.
          </p>
          <Input
            label="Actual Exit Price"
            type="number"
            step="0.01"
            value={exitPriceInput}
            onChange={(e) => setExitPriceInput(e.target.value)}
            placeholder="0.00"
          />
          {exitVal > 0 && (
            <div className="mt-3 rounded-lg bg-[var(--bg-tertiary)] p-3 text-center">
              <p className="text-xs text-[var(--text-secondary)]">
                Estimated P&L
              </p>
              <p
                className={cn(
                  "font-data text-xl font-bold",
                  estimatedPnl >= 0 ? "text-emerald-500" : "text-rose-500",
                )}
              >
                {estimatedPnl >= 0 ? "+" : ""}
                {formatCurrency(estimatedPnl)}
              </p>
            </div>
          )}
          <div className="mt-3">
            <label className="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
              Closing Notes
            </label>
            <textarea
              value={closeNotes}
              onChange={(e) => setCloseNotes(e.target.value)}
              rows={2}
              placeholder="Reason for closing, lessons learned..."
              className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </div>
        </Modal>

        {/* Edit Notes Modal */}
        <Modal
          open={showEditNotes}
          onClose={() => setShowEditNotes(false)}
          title="Edit Notes"
          footer={
            <div className="flex gap-3">
              <Button
                variant="secondary"
                fullWidth
                onClick={() => setShowEditNotes(false)}
              >
                Cancel
              </Button>
              <Button
                fullWidth
                loading={updatePlan.isPending}
                onClick={handleSaveNotes}
              >
                Save Notes
              </Button>
            </div>
          }
        >
          <textarea
            value={editNotesValue}
            onChange={(e) => setEditNotesValue(e.target.value)}
            rows={5}
            placeholder="Trade rationale, observations..."
            className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </Modal>

        <Modal
          open={showDeleteModal}
          onClose={() => setShowDeleteModal(false)}
          title="Cancel Trade Plan"
          footer={
            <div className="flex gap-3">
              <Button
                variant="secondary"
                fullWidth
                onClick={() => setShowDeleteModal(false)}
              >
                Keep Plan
              </Button>
              <Button
                variant="danger"
                fullWidth
                loading={deletePlan.isPending}
                onClick={handleDelete}
              >
                Cancel Plan
              </Button>
            </div>
          }
        >
          <p className="text-sm text-[var(--text-secondary)]">
            Are you sure you want to cancel this trade plan for{" "}
            <span className="font-bold text-[var(--text-primary)]">{plan.stock.ticker}</span>?
            This action cannot be undone.
          </p>
        </Modal>
      </>
    );
  }

  // Table row view
  return (
    <>
      <tr className="border-b border-[var(--border-primary)] transition-colors hover:bg-[var(--bg-tertiary)] last:border-0">
        <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
          <Link
            to="/stocks/$ticker" params={{ ticker: plan.stock.ticker }}
            onClick={(e) => e.stopPropagation()}
            className="hover:text-accent transition-colors"
          >
            {plan.stock.ticker}
          </Link>
        </td>
        <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">
          {plan.setup?.setup_type
            ? plan.setup.setup_type.replace(/_/g, " ")
            : "--"}
        </td>
        <td className="font-data px-4 py-3 text-sm text-[var(--text-primary)]">
          {formatCurrency(plan.entry_price)}
        </td>
        <td className="font-data px-4 py-3 text-sm text-rose-500">
          {formatCurrency(plan.stop_loss)}
        </td>
        <td className="font-data px-4 py-3 text-sm text-emerald-500">
          {formatCurrency(plan.target_price)}
        </td>
        <td className="font-data px-4 py-3 text-sm text-[var(--text-primary)]">
          {plan.shares}
        </td>
        <td className="font-data px-4 py-3 text-sm text-[var(--text-primary)]">
          {plan.risk_reward_ratio.toFixed(1)}:1
        </td>
        <td className="px-4 py-3">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-medium",
              statusConfig.bg,
              statusConfig.text,
            )}
          >
            {statusConfig.label}
          </span>
        </td>
        <td className="px-4 py-3">
          {(plan.status === "ACTIVE" || isClosed) && plan.actual_pnl !== null ? (
            <span
              className={cn(
                "font-data text-sm font-medium",
                pnl >= 0 ? "text-emerald-500" : "text-rose-500",
              )}
            >
              {pnl >= 0 ? "+" : ""}
              {formatCurrency(pnl)}
            </span>
          ) : (
            <span className="text-sm text-[var(--text-tertiary)]">--</span>
          )}
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center gap-1">
            {plan.status === "PLANNED" && (
              <>
                <button
                  onClick={() => setShowActivateModal(true)}
                  title="Activate"
                  className="rounded-md p-1.5 text-emerald-500 hover:bg-emerald-500/10"
                >
                  <Play className="h-4 w-4" />
                </button>
                <button
                  onClick={handleEdit}
                  title="Edit"
                  className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => { setEditNotesValue(plan.notes || ""); setShowEditNotes(true); }}
                  title="Notes"
                  className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]"
                >
                  <FileText className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setShowDeleteModal(true)}
                  title="Delete"
                  className="rounded-md p-1.5 text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
            {plan.status === "ACTIVE" && (
              <>
                <button
                  onClick={() => setShowCloseModal(true)}
                  title="Close"
                  className="rounded-md p-1.5 text-rose-500 hover:bg-rose-500/10"
                >
                  <LogOut className="h-4 w-4" />
                </button>
                <button
                  onClick={handleEdit}
                  title="Edit"
                  className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => { setEditNotesValue(plan.notes || ""); setShowEditNotes(true); }}
                  title="Notes"
                  className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]"
                >
                  <FileText className="h-4 w-4" />
                </button>
              </>
            )}
            {isClosed && (
              <button
                onClick={handleEdit}
                title="View"
                className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]"
              >
                <Eye className="h-4 w-4" />
              </button>
            )}
          </div>
        </td>
      </tr>
      {plan.notes && (
        <tr className="border-b border-[var(--border-primary)] last:border-0">
          <td colSpan={10} className="px-4 pb-3 pt-0">
            <div className="rounded-lg bg-[var(--bg-tertiary)] px-3 py-2">
              <p className="text-xs font-medium text-[var(--text-secondary)] mb-1">Notes</p>
              <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap line-clamp-3">{plan.notes}</p>
            </div>
          </td>
        </tr>
      )}

      <Modal
        open={showActivateModal}
        onClose={() => setShowActivateModal(false)}
        title="Activate Trade"
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" fullWidth onClick={() => setShowActivateModal(false)}>
              Cancel
            </Button>
            <Button
              fullWidth
              className="bg-emerald-500 hover:bg-emerald-600 focus:ring-emerald-500"
              disabled={!entryPriceInput}
              loading={activatePlan.isPending}
              onClick={handleActivate}
            >
              {activatePlan.isPending ? "Activating..." : "Activate"}
            </Button>
          </div>
        }
      >
        <p className="mb-3 text-sm text-[var(--text-secondary)]">
          Enter the actual entry price for this trade.
        </p>
        <Input
          label="Actual Entry Price"
          type="number"
          step="0.01"
          value={entryPriceInput}
          onChange={(e) => setEntryPriceInput(e.target.value)}
        />
      </Modal>

      <Modal
        open={showCloseModal}
        onClose={() => setShowCloseModal(false)}
        title="Close Position"
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" fullWidth onClick={() => setShowCloseModal(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              fullWidth
              disabled={!exitPriceInput}
              loading={closePlan.isPending}
              onClick={handleClose}
            >
              {closePlan.isPending ? "Closing..." : "Confirm Close"}
            </Button>
          </div>
        }
      >
        <p className="mb-3 text-sm text-[var(--text-secondary)]">
          Enter the actual exit price to close{" "}
          <span className="font-bold">{plan.stock.ticker}</span>.
        </p>
        <Input
          label="Actual Exit Price"
          type="number"
          step="0.01"
          value={exitPriceInput}
          onChange={(e) => setExitPriceInput(e.target.value)}
          placeholder="0.00"
        />
        {exitVal > 0 && (
          <div className="mt-3 rounded-lg bg-[var(--bg-tertiary)] p-3 text-center">
            <p className="text-xs text-[var(--text-secondary)]">
              Estimated P&L
            </p>
            <p
              className={cn(
                "font-data text-xl font-bold",
                estimatedPnl >= 0 ? "text-emerald-500" : "text-rose-500",
              )}
            >
              {estimatedPnl >= 0 ? "+" : ""}
              {formatCurrency(estimatedPnl)}
            </p>
          </div>
        )}
        <div className="mt-3">
          <label className="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
            Closing Notes
          </label>
          <textarea
            value={closeNotes}
            onChange={(e) => setCloseNotes(e.target.value)}
            rows={2}
            placeholder="Reason for closing, lessons learned..."
            className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
      </Modal>

      <Modal
        open={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Cancel Trade Plan"
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" fullWidth onClick={() => setShowDeleteModal(false)}>
              Keep Plan
            </Button>
            <Button variant="danger" fullWidth loading={deletePlan.isPending} onClick={handleDelete}>
              Cancel Plan
            </Button>
          </div>
        }
      >
        <p className="text-sm text-[var(--text-secondary)]">
          Are you sure you want to cancel this trade plan for{" "}
          <span className="font-bold text-[var(--text-primary)]">{plan.stock.ticker}</span>?
          This action cannot be undone.
        </p>
      </Modal>
    </>
  );
}
