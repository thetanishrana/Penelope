import { useState, useEffect } from "react";
import { m, AnimatePresence } from "framer-motion";
import {
  Database,
  Key,
  Eye,
  EyeOff,
  Loader2,
  Check,
  ExternalLink,
  Unplug,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useUpdateProfile } from "@/api/endpoints";
import SettingsCard from "../components/SettingsCard";

type ConnectionState =
  | "disconnected"
  | "validating"
  | "success"
  | "error"
  | "connected";

interface MarketDataSectionProps {
  hasPolygonKey: boolean;
  polygonKeyHint: string;
}

const FEATURE_PILLS = [
  "Real-time Bars",
  "Technical Indicators",
  "Setup Discovery",
  "Market Indices",
];

export default function MarketDataSection({
  hasPolygonKey,
  polygonKeyHint,
}: MarketDataSectionProps) {
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    hasPolygonKey ? "connected" : "disconnected",
  );
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [showReplaceInput, setShowReplaceInput] = useState(false);
  const updateProfile = useUpdateProfile();
  const [replaceValidating, setReplaceValidating] = useState(false);

  useEffect(() => {
    setConnectionState(hasPolygonKey ? "connected" : "disconnected");
  }, [hasPolygonKey]);

  async function handleConnect(key: string, isReplace = false) {
    if (!key.trim()) return;
    if (isReplace) {
      setReplaceValidating(true);
    } else {
      setConnectionState("validating");
    }
    setErrorMessage("");

    try {
      await updateProfile.mutateAsync({ polygon_api_key: key });
      setConnectionState("success");
      setApiKey("");
      setShowReplaceInput(false);
      setReplaceValidating(false);
      setTimeout(() => setConnectionState("connected"), 1500);
    } catch (err: unknown) {
      if (isReplace) {
        setReplaceValidating(false);
      } else {
        setConnectionState("error");
      }
      // Extract DRF field error
      const axiosErr = err as { response?: { data?: Record<string, unknown> } };
      const fieldError = axiosErr?.response?.data?.polygon_api_key;
      if (Array.isArray(fieldError)) {
        setErrorMessage(fieldError[0] as string);
      } else if (typeof fieldError === "string") {
        setErrorMessage(fieldError);
      } else {
        setErrorMessage("Failed to validate API key. Please try again.");
      }
    }
  }

  async function handleDisconnect() {
    try {
      await updateProfile.mutateAsync({ polygon_api_key: "" });
      setConnectionState("disconnected");
      setApiKey("");
      setShowReplaceInput(false);
      setErrorMessage("");
    } catch {
      setErrorMessage("Failed to disconnect. Please try again.");
    }
  }

  return (
    <SettingsCard
      id="market-data"
      title="Market Data"
      icon={<Database className="h-4 w-4" />}
    >
      <AnimatePresence mode="wait">
        {connectionState === "connected" || connectionState === "success" ? (
          <m.div
            key="connected"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
          >
            <ConnectedState
              isSuccess={connectionState === "success"}
              polygonKeyHint={polygonKeyHint}
              showReplaceInput={showReplaceInput}
              apiKey={apiKey}
              showKey={showKey}
              errorMessage={errorMessage}
              isValidating={replaceValidating}
              onToggleReplace={() => {
                setShowReplaceInput(!showReplaceInput);
                setApiKey("");
                setErrorMessage("");
              }}
              onDisconnect={handleDisconnect}
              onApiKeyChange={setApiKey}
              onToggleShowKey={() => setShowKey(!showKey)}
              onConnect={() => handleConnect(apiKey, true)}
            />
          </m.div>
        ) : (
          <m.div
            key="disconnected"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
          >
            <DisconnectedState
              connectionState={connectionState}
              apiKey={apiKey}
              showKey={showKey}
              errorMessage={errorMessage}
              onApiKeyChange={setApiKey}
              onToggleShowKey={() => setShowKey(!showKey)}
              onConnect={() => handleConnect(apiKey)}
            />
          </m.div>
        )}
      </AnimatePresence>
    </SettingsCard>
  );
}

/* ─── Connected State ─── */

function ConnectedState({
  isSuccess,
  polygonKeyHint,
  showReplaceInput,
  apiKey,
  showKey,
  errorMessage,
  isValidating,
  onToggleReplace,
  onDisconnect,
  onApiKeyChange,
  onToggleShowKey,
  onConnect,
}: {
  isSuccess: boolean;
  polygonKeyHint: string;
  showReplaceInput: boolean;
  apiKey: string;
  showKey: boolean;
  errorMessage: string;
  isValidating: boolean;
  onToggleReplace: () => void;
  onDisconnect: () => void;
  onApiKeyChange: (v: string) => void;
  onToggleShowKey: () => void;
  onConnect: () => void;
}) {
  return (
    <div className="space-y-4">
      {/* Inner card with emerald border */}
      <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.03] p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {isSuccess ? (
              <m.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", damping: 15, stiffness: 200 }}
              >
                <Check className="h-5 w-5 text-emerald-500" />
              </m.div>
            ) : (
              <span className="status-dot-pulse h-2.5 w-2.5 rounded-full bg-emerald-500" />
            )}
            <div>
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Connected to Polygon.io
              </span>
              {polygonKeyHint && (
                <span className="ml-2 font-data text-xs text-[var(--text-tertiary)]">
                  {polygonKeyHint}
                </span>
              )}
            </div>
          </div>

          <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-500">
            <ShieldCheck className="h-3 w-3" />
            Verified
          </span>
        </div>
      </div>

      {/* Feature pills */}
      <div className="flex flex-wrap gap-2">
        {FEATURE_PILLS.map((label, i) => (
          <m.span
            key={label}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.05, duration: 0.2 }}
            className="rounded-full border border-[var(--border-primary)] bg-[var(--bg-tertiary)] px-3 py-1 text-xs text-[var(--text-secondary)]"
          >
            {label}
          </m.span>
        ))}
      </div>

      {/* Replace / Disconnect buttons */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleReplace}
          className="flex items-center gap-1.5 rounded-lg border border-[var(--border-primary)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Replace Key
        </button>
        <button
          type="button"
          onClick={onDisconnect}
          className="flex items-center gap-1.5 rounded-lg border border-rose-500/20 px-3 py-2 text-xs font-medium text-rose-500 transition-colors hover:bg-rose-500/5"
        >
          <Unplug className="h-3.5 w-3.5" />
          Disconnect
        </button>
      </div>

      {/* Replace input — AnimatePresence slide-down */}
      <AnimatePresence>
        {showReplaceInput && (
          <m.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <KeyInput
              apiKey={apiKey}
              showKey={showKey}
              isValidating={isValidating}
              errorMessage={errorMessage}
              onApiKeyChange={onApiKeyChange}
              onToggleShowKey={onToggleShowKey}
              onConnect={onConnect}
              buttonLabel="Replace"
            />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─── Disconnected State ─── */

function DisconnectedState({
  connectionState,
  apiKey,
  showKey,
  errorMessage,
  onApiKeyChange,
  onToggleShowKey,
  onConnect,
}: {
  connectionState: ConnectionState;
  apiKey: string;
  showKey: boolean;
  errorMessage: string;
  onApiKeyChange: (v: string) => void;
  onToggleShowKey: () => void;
  onConnect: () => void;
}) {
  const isValidating = connectionState === "validating";

  return (
    <div className="space-y-4">
      {/* Inner card with dashed border */}
      <div className="rounded-lg border border-dashed border-[var(--border-secondary)] p-4">
        <div className="flex items-center gap-3 mb-3">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--text-tertiary)]" />
          <span className="text-sm font-medium text-[var(--text-tertiary)]">
            Not connected
          </span>
        </div>
        <p className="text-xs text-[var(--text-tertiary)] leading-relaxed">
          Connect your Polygon.io API key to enable real-time market data,
          technical indicators, setup discovery, and market index tracking.
        </p>
      </div>

      {/* Key input */}
      <KeyInput
        apiKey={apiKey}
        showKey={showKey}
        isValidating={isValidating}
        errorMessage={errorMessage}
        onApiKeyChange={onApiKeyChange}
        onToggleShowKey={onToggleShowKey}
        onConnect={onConnect}
        buttonLabel="Connect"
      />

      {/* Get a free key link */}
      <div className="flex items-center gap-1.5 text-xs">
        <span className="text-[var(--text-tertiary)]">Don't have a key?</span>
        <a
          href="https://polygon.io"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-accent hover:underline"
        >
          Get a free key
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}

/* ─── Shared Key Input ─── */

function KeyInput({
  apiKey,
  showKey,
  isValidating,
  errorMessage,
  onApiKeyChange,
  onToggleShowKey,
  onConnect,
  buttonLabel,
}: {
  apiKey: string;
  showKey: boolean;
  isValidating: boolean;
  errorMessage: string;
  onApiKeyChange: (v: string) => void;
  onToggleShowKey: () => void;
  onConnect: () => void;
  buttonLabel: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Key className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
          <input
            type={showKey ? "text" : "password"}
            value={apiKey}
            onChange={(e) => onApiKeyChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onConnect();
            }}
            className={cn(
              "w-full rounded-lg border bg-[var(--bg-primary)] py-2.5 pl-10 pr-10 text-sm text-[var(--text-primary)] transition-colors focus:outline-none focus:ring-1",
              errorMessage
                ? "border-rose-500/50 focus:border-rose-500 focus:ring-rose-500/30"
                : isValidating
                  ? "border-accent/50 focus:border-accent focus:ring-accent/30"
                  : "border-[var(--border-primary)] focus:border-accent focus:ring-accent",
            )}
            placeholder="Enter your Polygon.io API key"
            autoComplete="off"
            disabled={isValidating}
          />
          <button
            type="button"
            onClick={onToggleShowKey}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
          >
            {showKey ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
        <button
          onClick={onConnect}
          disabled={!apiKey.trim() || isValidating}
          className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isValidating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : null}
          {buttonLabel}
        </button>
      </div>

      {/* Inline error message */}
      <AnimatePresence>
        {errorMessage && (
          <m.p
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden text-xs text-rose-500"
          >
            {errorMessage}
          </m.p>
        )}
      </AnimatePresence>
    </div>
  );
}
