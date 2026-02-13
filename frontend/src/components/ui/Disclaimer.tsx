import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { cn } from "../../lib/utils";
import Button from "./Button";
import Modal from "./Modal";

/* ─── Types ─── */

export type DisclaimerVariant = "footer" | "modal";

export interface DisclaimerProps {
  variant?: DisclaimerVariant;
  onAcknowledge?: () => void;
  className?: string;
}

/* ─── Disclaimer Text ─── */

const DISCLAIMER_TEXT =
  "For educational purposes only. Not financial advice. Historical performance does not guarantee future results.";

const DISCLAIMER_FULL = `This platform is intended for educational and informational purposes only. Nothing presented here constitutes financial advice, investment recommendations, or solicitation to buy or sell securities.

All trade setups, scores, and signals are generated algorithmically and should not be relied upon as the sole basis for any investment decision. Historical performance does not guarantee future results.

Trading stocks involves substantial risk of loss and is not suitable for every investor. You should consult with a qualified financial advisor before making any investment decisions.

By using this platform, you acknowledge that you understand these risks and that you are solely responsible for your own trading decisions.`;

/* ─── Footer Variant ─── */

function FooterDisclaimer({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 px-4 py-2.5 text-xs",
        "text-[var(--text-tertiary)]",
        "border-t border-[var(--border-primary)]",
        "bg-[var(--bg-primary)]",
        className
      )}
    >
      <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
      <p>{DISCLAIMER_TEXT}</p>
    </div>
  );
}

/* ─── Modal Variant ─── */

function ModalDisclaimer({
  onAcknowledge,
}: {
  onAcknowledge?: () => void;
}) {
  const [isOpen, setIsOpen] = useState(true);

  const handleAcknowledge = () => {
    setIsOpen(false);
    onAcknowledge?.();
  };

  return (
    <Modal
      open={isOpen}
      onClose={handleAcknowledge}
      title="Important Disclaimer"
      maxWidth="lg"
      footer={
        <Button fullWidth onClick={handleAcknowledge}>
          I Understand and Acknowledge
        </Button>
      }
    >
      <div className="mb-2 flex items-center gap-3">
        <div className="rounded-full bg-amber-500/12 p-2.5">
          <AlertTriangle className="h-6 w-6 text-amber-500" />
        </div>
      </div>
      <div className="space-y-3 text-sm text-[var(--text-secondary)] leading-relaxed">
        {DISCLAIMER_FULL.split("\n\n").map((paragraph, i) => (
          <p key={i}>{paragraph}</p>
        ))}
      </div>
    </Modal>
  );
}

/* ─── Main Component ─── */

export default function Disclaimer({
  variant = "footer",
  onAcknowledge,
  className,
}: DisclaimerProps) {
  if (variant === "modal") {
    return <ModalDisclaimer onAcknowledge={onAcknowledge} />;
  }

  return <FooterDisclaimer className={className} />;
}
