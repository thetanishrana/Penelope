import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, DollarSign, Shield, Grid3X3 } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";
import { useUpdateProfile } from "@/api/endpoints";
import { useAuthStore } from "@/stores/authStore";
import { useToastStore } from "@/stores/toastStore";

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

const STEPS = [
  { label: "Account Size", icon: DollarSign },
  { label: "Risk Tolerance", icon: Shield },
  { label: "Sectors", icon: Grid3X3 },
];

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [accountSize, setAccountSize] = useState(10000);
  const [riskPercent, setRiskPercent] = useState(1.5);
  const [selectedSectors, setSelectedSectors] = useState<string[]>([]);

  const navigate = useNavigate();
  const updateProfile = useUpdateProfile();
  const { setUser } = useAuthStore();

  function handleSectorToggle(sector: string) {
    setSelectedSectors((prev) =>
      prev.includes(sector)
        ? prev.filter((s) => s !== sector)
        : [...prev, sector],
    );
  }

  function handleNext() {
    setStep((prev) => Math.min(prev + 1, 2));
  }

  function handleBack() {
    setStep((prev) => Math.max(prev - 1, 0));
  }

  async function handleFinish() {
    try {
      const updatedUser = await updateProfile.mutateAsync({
        account_size: accountSize,
        default_risk_percent: riskPercent,
        preferred_sectors: selectedSectors,
        onboarding_completed: true,
      });
      setUser(updatedUser);
      navigate({ to: "/", replace: true });
    } catch {
      useToastStore.getState().addToast("error", "Failed to save preferences. Please try again.");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] px-4">
      <div className="w-full max-w-lg space-y-8">
        {/* Header */}
        <div className="text-center">
          <h1 className="text-3xl font-bold text-[var(--text-primary)]">
            Welcome to Penelope
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Let&apos;s set up your trading preferences
          </p>
        </div>

        {/* Progress Dots */}
        <div className="flex items-center justify-center gap-3">
          {STEPS.map((s, idx) => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="flex items-center gap-3">
                <div
                  className={cn(
                    "flex h-10 w-10 items-center justify-center rounded-full transition-colors",
                    idx < step
                      ? "bg-emerald-500 text-white"
                      : idx === step
                        ? "bg-accent text-white"
                        : "bg-[var(--bg-tertiary)] text-[var(--text-tertiary)]",
                  )}
                >
                  {idx < step ? (
                    <Check className="h-5 w-5" />
                  ) : (
                    <Icon className="h-5 w-5" />
                  )}
                </div>
                {idx < STEPS.length - 1 && (
                  <div
                    className={cn(
                      "h-0.5 w-8 transition-colors",
                      idx < step ? "bg-emerald-500" : "bg-[var(--bg-tertiary)]",
                    )}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Step Content */}
        <div className="rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-8">
          {/* Step 1: Account Size */}
          {step === 0 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-semibold text-[var(--text-primary)]">
                  What&apos;s your account size?
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  This helps us calculate proper position sizes for your trades.
                </p>
              </div>

              <div>
                <label htmlFor="account-size" className="mb-2 block text-sm font-medium text-[var(--text-primary)]">
                  Trading Account Value
                </label>
                <div className="relative">
                  <DollarSign className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input
                    id="account-size"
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

              {/* Quick select buttons */}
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

              <p className="text-xs text-[var(--text-tertiary)]">
                You can change this anytime in your profile settings.
              </p>
            </div>
          )}

          {/* Step 2: Risk per Trade */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-semibold text-[var(--text-primary)]">
                  Risk per trade?
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  What percentage of your account are you willing to risk on each trade? Most professionals use 1-2%.
                </p>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="risk-percent" className="text-sm font-medium text-[var(--text-primary)]">
                    Risk Percentage
                  </label>
                  <span className="text-2xl font-bold text-accent">
                    {riskPercent.toFixed(1)}%
                  </span>
                </div>
                <input
                  id="risk-percent"
                  type="range"
                  min={0.5}
                  max={5}
                  step={0.1}
                  value={riskPercent}
                  onChange={(e) =>
                    setRiskPercent(parseFloat(e.target.value))
                  }
                  className="w-full accent-accent"
                />
                <div className="mt-1 flex justify-between text-xs text-[var(--text-tertiary)]">
                  <span>0.5% (Conservative)</span>
                  <span>2.5%</span>
                  <span>5% (Aggressive)</span>
                </div>
              </div>

              {/* Risk calculator display */}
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
          )}

          {/* Step 3: Sectors of Interest */}
          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-semibold text-[var(--text-primary)]">
                  Sectors of interest?
                </h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Select the sectors you want to focus on. We&apos;ll prioritize
                  setups from these sectors in your daily briefing.
                </p>
              </div>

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
                  ? "No sectors selected -- you'll see setups from all sectors."
                  : `${selectedSectors.length} sector${selectedSectors.length > 1 ? "s" : ""} selected`}
              </p>
            </div>
          )}
        </div>

        {/* Navigation Buttons */}
        <div className="flex justify-between">
          <button
            onClick={handleBack}
            disabled={step === 0}
            className={cn(
              "flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-medium transition-colors",
              step === 0
                ? "cursor-not-allowed text-[var(--text-tertiary)] opacity-50"
                : "text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]",
            )}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>

          {step < 2 ? (
            <button
              onClick={handleNext}
              className="flex items-center gap-2 rounded-lg bg-accent px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark"
            >
              Next
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={handleFinish}
              disabled={updateProfile.isPending}
              className="flex items-center gap-2 rounded-lg bg-accent px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {updateProfile.isPending ? (
                "Saving..."
              ) : (
                <>
                  Finish
                  <Check className="h-4 w-4" />
                </>
              )}
            </button>
          )}
        </div>

      </div>
    </div>
  );
}
