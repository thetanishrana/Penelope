import { useState, useEffect, useMemo, useCallback } from "react";
import { m, AnimatePresence } from "framer-motion";
import { Settings as SettingsIcon, Check, Loader2 } from "lucide-react";
import { useCurrentUser, useUpdateProfile } from "@/api/endpoints";
import { useAuthStore } from "@/stores/authStore";
import { useAutoSave } from "@/hooks/useAutoSave";
import AccountSection from "./sections/AccountSection";
import TradingSection from "./sections/TradingSection";
import MarketDataSection from "./sections/MarketDataSection";

import DangerZoneSection from "./sections/DangerZoneSection";

export default function Settings() {
  const storeUser = useAuthStore((s) => s.user);
  const { data: fetchedUser, isLoading, error } = useCurrentUser();
  const user = fetchedUser ?? storeUser;
  const updateProfile = useUpdateProfile();

  const [accountSize, setAccountSize] = useState(0);
  const [riskPercent, setRiskPercent] = useState(1.5);
  const [selectedSectors, setSelectedSectors] = useState<string[]>([]);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (user && !initialized) {
      setAccountSize(user.account_size ?? 0);
      setRiskPercent(user.default_risk_percent ?? 1.5);
      setSelectedSectors(user.preferred_sectors ?? []);
      setInitialized(true);
    }
  }, [user, initialized]);

  const autoSaveData = useMemo(
    () => ({
      account_size: accountSize,
      default_risk_percent: riskPercent,
      preferred_sectors: selectedSectors,
    }),
    [accountSize, riskPercent, selectedSectors],
  );

  const saveFn = useCallback(
    async (data: typeof autoSaveData) => {
      await updateProfile.mutateAsync(data);
    },
    [updateProfile],
  );

  const { status } = useAutoSave(autoSaveData, saveFn, { debounceMs: 1000 });

  function handleSectorToggle(sector: string) {
    setSelectedSectors((prev) =>
      prev.includes(sector)
        ? prev.filter((s) => s !== sector)
        : [...prev, sector],
    );
  }

  if (error && !user) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-8 text-center">
          <p className="font-medium text-rose-500">Failed to load settings</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Please check your connection and try again.
          </p>
        </div>
      </div>
    );
  }

  if (isLoading && !user) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="animate-pulse space-y-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-48 rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)]"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <SettingsIcon className="h-6 w-6 text-[var(--text-secondary)]" />
          <div>
            <h1 className="text-xl font-semibold text-[var(--text-primary)]">Settings</h1>
            <p className="text-sm text-[var(--text-tertiary)]">Manage your account and preferences</p>
          </div>
        </div>

        {/* Auto-save status */}
        <AnimatePresence mode="wait">
          {status !== "idle" && (
            <m.div
              key={status}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.15 }}
              className="flex items-center gap-1.5 text-xs text-[var(--text-tertiary)]"
            >
              {status === "saving" && (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              )}
              {status === "saved" && (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="text-emerald-500">Saved</span>
                </>
              )}
            </m.div>
          )}
        </AnimatePresence>
      </div>

      <m.div
        className="space-y-6"
        initial="initial"
        animate="animate"
        variants={{
          animate: {
            transition: { staggerChildren: 0.06 },
          },
        }}
      >
        {user && <AccountSection user={user} />}

        <TradingSection
          accountSize={accountSize}
          riskPercent={riskPercent}
          selectedSectors={selectedSectors}
          onAccountSizeChange={setAccountSize}
          onRiskChange={setRiskPercent}
          onSectorToggle={handleSectorToggle}
        />

        <MarketDataSection
          hasPolygonKey={user?.has_polygon_key ?? false}
          polygonKeyHint={user?.polygon_key_hint ?? ""}
        />

        <DangerZoneSection />
      </m.div>
    </div>
  );
}
