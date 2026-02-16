import { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate, useLocation } from "@tanstack/react-router";
import { useGuidanceStore } from "@/stores/guidanceStore";
import TOUR_STEPS from "@/lib/tourSteps";
import TourSpotlight from "./TourSpotlight";

const MAX_WAIT_MS = 3000;
const RAF_POLL_INTERVAL = 50;

export default function WelcomeTour() {
  const { tourActive, tourStep, nextStep, prevStep, skipTour } =
    useGuidanceStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [ready, setReady] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const step = TOUR_STEPS[tourStep];

  // Navigate to the step's route when it changes
  useEffect(() => {
    if (!tourActive || !step) return;
    if (location.pathname !== step.route) {
      navigate({ to: step.route });
    }
  }, [tourActive, tourStep, step, location.pathname, navigate]);

  // Wait for target element to appear in the DOM
  const waitForTarget = useCallback(() => {
    if (!step) return;
    const selector = step.targetSelector;
    setReady(false);

    const start = Date.now();

    function poll() {
      const el = document.querySelector(selector);
      if (el) {
        setReady(true);
        return;
      }
      if (Date.now() - start > MAX_WAIT_MS) {
        // Timeout — show the spotlight anyway (will appear centered)
        setReady(true);
        return;
      }
      timerRef.current = setTimeout(poll, RAF_POLL_INTERVAL);
    }

    poll();

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [step]);

  useEffect(() => {
    if (!tourActive) return;
    const cleanup = waitForTarget();
    return cleanup;
  }, [tourActive, tourStep, waitForTarget]);

  if (!tourActive || !step || !ready) return null;

  return (
    <TourSpotlight
      step={step}
      stepIndex={tourStep}
      totalSteps={TOUR_STEPS.length}
      onNext={() => nextStep(TOUR_STEPS.length)}
      onPrev={prevStep}
      onSkip={skipTour}
    />
  );
}
