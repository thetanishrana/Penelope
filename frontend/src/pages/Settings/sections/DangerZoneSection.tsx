import { AlertTriangle, LogOut, Trash2 } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useAuthStore } from "@/stores/authStore";
import { useLogout } from "@/api/endpoints";
import { Tooltip } from "@/components/ui";
import SettingsCard from "../components/SettingsCard";

export default function DangerZoneSection() {
  const navigate = useNavigate();
  const { logout } = useAuthStore();
  const logoutMutation = useLogout();

  function handleLogout() {
    const { refreshToken } = useAuthStore.getState();
    if (refreshToken) {
      logoutMutation.mutate(refreshToken);
    }
    logout();
    navigate({ to: "/login" });
  }

  return (
    <SettingsCard
      id="danger-zone"
      title="Danger Zone"
      icon={<AlertTriangle className="h-4 w-4" />}
      danger
    >
      <div className="flex flex-wrap gap-3">
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 rounded-lg border border-rose-500/20 bg-rose-500/5 px-4 py-2.5 text-sm font-medium text-rose-500 transition-colors hover:bg-rose-500/10"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>

        <Tooltip content="Coming soon">
          <button
            disabled
            className="flex items-center gap-2 rounded-lg border border-[var(--border-primary)] px-4 py-2.5 text-sm font-medium text-[var(--text-tertiary)] opacity-50 cursor-not-allowed"
          >
            <Trash2 className="h-4 w-4" />
            Delete Account
          </button>
        </Tooltip>
      </div>
    </SettingsCard>
  );
}
