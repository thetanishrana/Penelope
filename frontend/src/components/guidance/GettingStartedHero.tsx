import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Search, LineChart, Briefcase, X, Compass, Play } from "lucide-react";
import { Button } from "@/components/ui";
import { useGuidanceStore } from "@/stores/guidanceStore";
import { staggerContainer, staggerItem } from "@/components/motion";

const steps = [
  {
    icon: Search,
    title: "Discover Setups",
    description: "Browse today's highest-confidence trade setups",
    to: "/discover",
  },
  {
    icon: LineChart,
    title: "Plan a Trade",
    description: "Size your position and set risk levels",
    to: "/trade-planner",
  },
  {
    icon: Briefcase,
    title: "Track in Portfolio",
    description: "Monitor active trades and review performance",
    to: "/portfolio",
  },
] as const;

export default function GettingStartedHero() {
  const { dismissHero, startTour } = useGuidanceStore();

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="relative overflow-hidden rounded-lg border border-accent/30 bg-gradient-to-br from-accent/5 via-[var(--bg-card)] to-[var(--bg-card)] p-6"
    >
      {/* Dismiss button */}
      <button
        onClick={dismissHero}
        className="absolute right-3 top-3 rounded-md p-1.5 text-[var(--text-tertiary)] transition-colors hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]"
        aria-label="Dismiss getting started"
      >
        <X className="h-4 w-4" />
      </button>

      {/* Top zone: heading + tour CTA */}
      <div className="mb-5 flex flex-col gap-4 pr-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-accent/10 p-2.5">
            <Compass className="h-8 w-8 text-accent" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              Welcome to Penelope
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Your trading workflow in three steps
            </p>
          </div>
        </div>

        <Button
          variant="primary"
          size="lg"
          icon={<Play className="h-4 w-4" />}
          onClick={startTour}
          className="btn-shimmer sm:w-auto"
        >
          Take the Tour
        </Button>
      </div>

      {/* Separator */}
      <div className="mb-4 flex items-center gap-3 border-t border-[var(--border-primary)] pt-4">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
          Or jump straight in
        </span>
      </div>

      {/* Step cards (secondary) */}
      <motion.div
        variants={staggerContainer}
        initial="initial"
        animate="animate"
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        {steps.map((step, idx) => (
          <motion.div key={step.to} variants={staggerItem}>
            <Link
              to={step.to}
              className="group flex items-start gap-3 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] p-3 transition-colors hover:border-accent/30"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/10 text-sm font-bold text-accent">
                {idx + 1}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <step.icon className="h-4 w-4 text-accent" />
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {step.title}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                  {step.description}
                </p>
              </div>
            </Link>
          </motion.div>
        ))}
      </motion.div>
    </motion.div>
  );
}
