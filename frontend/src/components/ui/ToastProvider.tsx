import { AnimatePresence, motion } from "framer-motion";
import { useToastStore } from "@/stores/toastStore";
import ToastItem from "./Toast";

export default function ToastProvider() {
  const { toasts, removeToast } = useToastStore();

  return (
    <div className="fixed bottom-20 right-4 z-[60] flex flex-col gap-2 w-80 md:bottom-4">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 80 }}
            transition={{ duration: 0.2 }}
          >
            <ToastItem
              type={toast.type}
              message={toast.message}
              onClose={() => removeToast(toast.id)}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
