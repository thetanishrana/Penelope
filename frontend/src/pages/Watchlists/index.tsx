import { useState, useEffect } from "react";
import { Eye, Plus } from "lucide-react";
import {
  useWatchlists,
  useCreateWatchlist,
  useUpdateWatchlist,
  useDeleteWatchlist,
} from "@/api/endpoints";
import { PageHeader, Button, Modal, Input } from "@/components/ui";
import { useToastStore } from "@/stores/toastStore";
import WatchlistSelector from "./WatchlistSelector";
import WatchlistHeader from "./WatchlistHeader";
import WatchlistItemList from "./WatchlistItemList";
import AddStockSearch from "./AddStockSearch";

export default function Watchlists() {
  const { data, isLoading, error } = useWatchlists();
  const createWatchlist = useCreateWatchlist();
  const updateWatchlist = useUpdateWatchlist();
  const deleteWatchlist = useDeleteWatchlist();

  const watchlists = data?.results ?? [];

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [nameInput, setNameInput] = useState("");

  // Auto-select the first watchlist if none selected
  useEffect(() => {
    const first = watchlists[0];
    if (selectedId === null && first) {
      setSelectedId(first.id);
    }
  }, [watchlists, selectedId]);

  const selectedWatchlist = watchlists.find((w) => w.id === selectedId) ?? null;

  function handleCreate() {
    if (!nameInput.trim()) return;
    createWatchlist.mutate(
      { name: nameInput.trim() },
      {
        onSuccess: (created) => {
          setNameInput("");
          setShowCreateModal(false);
          setSelectedId(created.id);
          useToastStore.getState().addToast("success", `Created "${created.name}"`);
        },
        onError: () => {
          useToastStore.getState().addToast("error", "Failed to create watchlist");
        },
      },
    );
  }

  function handleRename() {
    if (!nameInput.trim() || !selectedId) return;
    updateWatchlist.mutate(
      { id: selectedId, name: nameInput.trim() },
      {
        onSuccess: () => {
          setNameInput("");
          setShowRenameModal(false);
          useToastStore.getState().addToast("success", "Watchlist renamed");
        },
        onError: () => {
          useToastStore.getState().addToast("error", "Failed to rename watchlist");
        },
      },
    );
  }

  function handleDelete() {
    if (!selectedId) return;
    deleteWatchlist.mutate(selectedId, {
      onSuccess: () => {
        setShowDeleteModal(false);
        setSelectedId(null);
        useToastStore.getState().addToast("success", "Watchlist deleted");
      },
      onError: () => {
        useToastStore.getState().addToast("error", "Failed to delete watchlist");
      },
    });
  }

  function openRenameModal() {
    if (selectedWatchlist) {
      setNameInput(selectedWatchlist.name);
      setShowRenameModal(true);
    }
  }

  function openCreateModal() {
    setNameInput("");
    setShowCreateModal(true);
  }

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader
          icon={<Eye className="h-8 w-8" />}
          title="Watchlists"
          subtitle="Track stocks you're interested in"
        />
        <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-8 text-center">
          <p className="font-medium text-rose-500">Failed to load watchlists</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Please check your connection and try again.
          </p>
        </div>
      </div>
    );
  }

  // Loading skeleton
  if (isLoading) {
    return (
      <div className="space-y-4">
        <PageHeader
          icon={<Eye className="h-8 w-8" />}
          title="Watchlists"
          subtitle="Track stocks you're interested in"
        />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-16 animate-pulse rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)]"
            />
          ))}
        </div>
      </div>
    );
  }

  // Empty state — no watchlists at all
  if (watchlists.length === 0) {
    return (
      <div className="space-y-4">
        <PageHeader
          icon={<Eye className="h-8 w-8" />}
          title="Watchlists"
          subtitle="Track stocks you're interested in"
        />
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-12 text-center">
          <Eye className="mx-auto mb-3 h-10 w-10 text-[var(--text-tertiary)]" />
          <p className="font-medium text-[var(--text-primary)]">
            No watchlists yet
          </p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Create your first watchlist to start tracking stocks.
          </p>
          <Button
            className="mt-4"
            icon={<Plus className="h-4 w-4" />}
            onClick={openCreateModal}
          >
            Create Watchlist
          </Button>
        </div>

        <Modal
          open={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          title="New Watchlist"
          footer={
            <div className="flex gap-3">
              <Button variant="secondary" fullWidth onClick={() => setShowCreateModal(false)}>
                Cancel
              </Button>
              <Button fullWidth disabled={!nameInput.trim()} loading={createWatchlist.isPending} onClick={handleCreate}>
                Create
              </Button>
            </div>
          }
        >
          <Input
            label="Name"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="e.g. Tech Breakouts"
            onKeyDown={(e) => e.key === "Enter" && handleCreate()}
          />
        </Modal>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        icon={<Eye className="h-8 w-8" />}
        title="Watchlists"
        subtitle="Track stocks you're interested in"
        action={
          <Button
            size="sm"
            icon={<Plus className="h-4 w-4" />}
            onClick={openCreateModal}
          >
            New Watchlist
          </Button>
        }
      />

      <WatchlistSelector
        watchlists={watchlists}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onCreateNew={openCreateModal}
      />

      {selectedWatchlist && (
        <div className="space-y-4">
          <WatchlistHeader
            watchlist={selectedWatchlist}
            onRename={openRenameModal}
            onDelete={() => setShowDeleteModal(true)}
          />

          <WatchlistItemList
            items={selectedWatchlist.items}
            watchlistId={selectedWatchlist.id}
            isLoading={false}
          />

          <AddStockSearch watchlistId={selectedWatchlist.id} />
        </div>
      )}

      {/* Create Modal */}
      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="New Watchlist"
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" fullWidth onClick={() => setShowCreateModal(false)}>
              Cancel
            </Button>
            <Button fullWidth disabled={!nameInput.trim()} loading={createWatchlist.isPending} onClick={handleCreate}>
              Create
            </Button>
          </div>
        }
      >
        <Input
          label="Name"
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          placeholder="e.g. Tech Breakouts"
          onKeyDown={(e) => e.key === "Enter" && handleCreate()}
        />
      </Modal>

      {/* Rename Modal */}
      <Modal
        open={showRenameModal}
        onClose={() => setShowRenameModal(false)}
        title="Rename Watchlist"
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" fullWidth onClick={() => setShowRenameModal(false)}>
              Cancel
            </Button>
            <Button fullWidth disabled={!nameInput.trim()} loading={updateWatchlist.isPending} onClick={handleRename}>
              Save
            </Button>
          </div>
        }
      >
        <Input
          label="Name"
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          placeholder="Watchlist name"
          onKeyDown={(e) => e.key === "Enter" && handleRename()}
        />
      </Modal>

      {/* Delete Modal */}
      <Modal
        open={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Delete Watchlist"
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" fullWidth onClick={() => setShowDeleteModal(false)}>
              Cancel
            </Button>
            <Button variant="danger" fullWidth loading={deleteWatchlist.isPending} onClick={handleDelete}>
              Delete
            </Button>
          </div>
        }
      >
        <p className="text-sm text-[var(--text-secondary)]">
          Are you sure you want to delete{" "}
          <span className="font-bold text-[var(--text-primary)]">
            {selectedWatchlist?.name}
          </span>
          ? This will remove all items in the watchlist.
        </p>
      </Modal>
    </div>
  );
}
