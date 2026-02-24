import { useState, useEffect } from "react";
import { UserCircle, DollarSign, Check, Key, Eye, EyeOff } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { useCurrentUser, useUpdateProfile } from "@/api/endpoints";
import { useAuthStore } from "@/stores/authStore";
import { useToastStore } from "@/stores/toastStore";
import { PageHeader } from "@/components/ui";

const SECTORS = [
  "Communication Services",
  "Consumer Discretionary",
  "Consumer Staples",
  "Energy",
  "Financials",
  "Health Care",
  "Industrials",
  "Information Technology",
  "Materials",
  "Real Estate",
  "Utilities",
];

export default function Profile() {
  const storeUser = useAuthStore((s) => s.user);
  const { data: fetchedUser, isLoading, error } = useCurrentUser();
  const user = fetchedUser ?? storeUser;

  const updateProfile = useUpdateProfile();
  const { addToast } = useToastStore();

  const [accountSize, setAccountSize] = useState(0);
  const [riskPercent, setRiskPercent] = useState(1.5);
  const [selectedSectors, setSelectedSectors] = useState<string[]>([]);
  const [polygonKey, setPolygonKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [initialized, setInitialized] = useState(false);

  // Populate form from user data once loaded
  useEffect(() => {
    if (user && !initialized) {
      setAccountSize(user.account_size ?? 0);
      setRiskPercent(user.default_risk_percent ?? 1.5);
      setSelectedSectors(user.preferred_sectors ?? []);
      setInitialized(true);
    }
  }, [user, initialized]);

  function handleSectorToggle(sector: string) {
    setSelectedSectors((prev) =>
      prev.includes(sector)
        ? prev.filter((s) => s !== sector)
        : [...prev, sector],
    );
  }

  async function handleSave() {
    try {
      const updates: Record<string, unknown> = {
        account_size: accountSize,
        default_risk_percent: riskPercent,
        preferred_sectors: selectedSectors,
      };
      if (polygonKey) {
        updates.polygon_api_key = polygonKey;
      }
      await updateProfile.mutateAsync(updates);
      if (polygonKey) setPolygonKey("");
      addToast("success", "Profile updated successfully");
    } catch {
      addToast("error", "Failed to update profile. Please try again.");
    }
  }

  async function handleRemoveKey() {
    try {
      await updateProfile.mutateAsync({ polygon_api_key: "" });
      addToast("success", "API key removed");
    } catch {
      addToast("error", "Failed to remove API key.");
    }
  }

  if (error && !user) {
    return (
      <div className="space-y-4">
        <PageHeader
          icon={<UserCircle className="h-8 w-8" />}
          title="Profile"
          subtitle="Manage your trading preferences"
        />
        <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-8 text-center">
          <p className="font-medium text-rose-500">Failed to load profile</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Please check your connection and try again.
          </p>
        </div>
      </div>
    );
  }

  if (isLoading && !user) {
    return (
      <div className="space-y-4">
        <PageHeader
          icon={<UserCircle className="h-8 w-8" />}
          title="Profile"
          subtitle="Manage your trading preferences"
        />
        <div className="animate-pulse space-y-4">
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-6">
            <div className="mb-4 h-5 w-32 rounded bg-[var(--bg-tertiary)]" />
            <div className="space-y-3">
              <div className="h-4 w-full rounded bg-[var(--bg-tertiary)]" />
              <div className="h-4 w-3/4 rounded bg-[var(--bg-tertiary)]" />
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-6">
            <div className="mb-4 h-5 w-48 rounded bg-[var(--bg-tertiary)]" />
            <div className="h-10 w-full rounded bg-[var(--bg-tertiary)]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        icon={<UserCircle className="h-8 w-8" />}
        title="Profile"
        subtitle="Manage your trading preferences"
      />

      {/* Account Info (read-only) */}
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-6">
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Account Info
        </h2>
        <div className="space-y-3">
          <div>
            <p className="text-xs text-[var(--text-tertiary)]">Email</p>
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {user?.email}
            </p>
          </div>
        </div>
      </div>

      {/* Polygon API Key */}
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-6">
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Market Data API Key
        </h2>
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            Penelope uses Polygon.io for market data. Enter your free API key
            to enable on-demand stock data fetching.
          </p>

          <div className="flex items-center gap-3">
            <div
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium",
                user?.has_polygon_key
                  ? "bg-emerald-500/10 text-emerald-500"
                  : "bg-amber-500/10 text-amber-500",
              )}
            >
              <Key className="h-3.5 w-3.5" />
              {user?.has_polygon_key ? "Key saved" : "Not set"}
            </div>
            {user?.has_polygon_key && (
              <button
                type="button"
                onClick={handleRemoveKey}
                className="text-xs text-rose-500 hover:underline"
              >
                Remove key
              </button>
            )}
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-[var(--text-primary)]">
              {user?.has_polygon_key ? "Replace API Key" : "Polygon.io API Key"}
            </label>
            <div className="relative">
              <Key className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input
                type={showKey ? "text" : "password"}
                value={polygonKey}
                onChange={(e) => setPolygonKey(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] py-3 pl-10 pr-12 text-sm text-[var(--text-primary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                placeholder="Enter your Polygon.io API key"
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              >
                {showKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div className="rounded-lg bg-[var(--bg-tertiary)] p-4">
            <p className="text-xs text-[var(--text-secondary)]">
              Get a free API key at{" "}
              <a
                href="https://polygon.io"
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent hover:underline"
              >
                polygon.io
              </a>
              . The free tier allows 5 API calls per minute, which is
              sufficient for individual use.
            </p>
          </div>
        </div>
      </div>

      {/* Account Size */}
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-6">
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Account Size
        </h2>
        <div className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-[var(--text-primary)]">
              Trading Account Value
            </label>
            <div className="relative">
              <DollarSign className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input
                type="number"
                min={0}
                step={1000}
                value={accountSize}
                onChange={(e) =>
                  setAccountSize(parseFloat(e.target.value) || 0)
                }
                className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] py-3 pl-10 pr-4 text-lg text-[var(--text-primary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
                placeholder="10000"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[5000, 10000, 25000, 50000, 100000].map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setAccountSize(size)}
                className={cn(
                  "rounded-lg border px-4 py-2 text-sm font-medium transition-colors",
                  accountSize === size
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-[var(--border-primary)] text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]",
                )}
              >
                {formatCurrency(size)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Risk Per Trade */}
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-6">
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Risk Per Trade
        </h2>
        <div className="space-y-4">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-sm font-medium text-[var(--text-primary)]">
                Risk Percentage
              </label>
              <span className="text-2xl font-bold text-accent">
                {riskPercent.toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={5}
              step={0.1}
              value={riskPercent}
              onChange={(e) => setRiskPercent(parseFloat(e.target.value))}
              className="w-full accent-accent"
            />
            <div className="mt-1 flex justify-between text-xs text-[var(--text-tertiary)]">
              <span>0.5% (Conservative)</span>
              <span>2.5%</span>
              <span>5% (Aggressive)</span>
            </div>
          </div>

          {/* Risk calculator */}
          <div className="rounded-lg bg-[var(--bg-tertiary)] p-4">
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
              What this means
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Max risk per trade
                </p>
                <p className="text-lg font-bold text-[var(--text-primary)]">
                  {formatCurrency(accountSize * (riskPercent / 100))}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-secondary)]">
                  Trades to lose all capital
                </p>
                <p className="text-lg font-bold text-[var(--text-primary)]">
                  {riskPercent > 0
                    ? Math.round(100 / riskPercent)
                    : "--"}{" "}
                  consecutive losses
                </p>
              </div>
            </div>
          </div>

          {riskPercent > 2 && (
            <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-600">
              Risk above 2% per trade is considered aggressive. Make sure you
              are comfortable with the potential drawdowns.
            </div>
          )}
        </div>
      </div>

      {/* Preferred Sectors */}
      <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-6">
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          Preferred Sectors
        </h2>
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            Select the sectors you want to focus on. We&apos;ll prioritize
            setups from these sectors in your daily briefing.
          </p>

          <div className="flex flex-wrap gap-2">
            {SECTORS.map((sector) => {
              const isSelected = selectedSectors.includes(sector);
              return (
                <button
                  key={sector}
                  type="button"
                  onClick={() => handleSectorToggle(sector)}
                  className={cn(
                    "rounded-full border px-4 py-2 text-sm font-medium transition-all",
                    isSelected
                      ? "border-accent bg-accent/10 text-accent"
                      : "border-[var(--border-primary)] text-[var(--text-secondary)] hover:border-accent/50 hover:bg-[var(--bg-tertiary)]",
                  )}
                >
                  {isSelected && (
                    <Check className="mr-1.5 inline h-3.5 w-3.5" />
                  )}
                  {sector}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[var(--text-tertiary)]">
            {selectedSectors.length === 0
              ? "No sectors selected \u2014 you'll see setups from all sectors."
              : `${selectedSectors.length} sector${selectedSectors.length > 1 ? "s" : ""} selected`}
          </p>
        </div>
      </div>

      {/* Save Button */}
      <div className="flex justify-end">
        <button
          onClick={handleSave}
          disabled={updateProfile.isPending}
          className="rounded-lg bg-accent px-8 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          {updateProfile.isPending ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </div>
  );
}
