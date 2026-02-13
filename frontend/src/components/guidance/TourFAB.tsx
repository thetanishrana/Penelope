import { motion, AnimatePresence } from "framer-motion";
import { Compass } from "lucide-react";
import { useGuidanceStore } from "@/stores/guidanceStore";

export default function TourFAB() {
  const { tourCompleted, tourActive, startTour } = useGuidanceStore();

  const visible = !tourCompleted && !tourActive;

  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0, opacity: 0 }}
          transition={{ delay: 1, type: "spring", damping: 20, stiffness: 300 }}
          onClick={startTour}
          className="fixed bottom-20 right-4 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-accent text-white shadow-lg shadow-accent/25 md:hidden"
          aria-label="Take a Tour"
        >
          <Compass className="h-5 w-5" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
