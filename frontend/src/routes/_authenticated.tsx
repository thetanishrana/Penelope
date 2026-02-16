import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import { AppShell } from "@/components/layout/AppShell";
import { pageVariants } from "@/components/motion";
import { useAuthStore } from "@/stores/authStore";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: () => {
    const { isAuthenticated, user } = useAuthStore.getState();
    if (!isAuthenticated || !user) {
      throw redirect({ to: "/login" });
    }
    if (!user.onboarding_completed) {
      throw redirect({ to: "/onboarding" });
    }
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const matchId = Route.useMatch({ select: (m) => m.id });

  return (
    <AppShell>
      <AnimatePresence mode="wait">
        <motion.div
          key={matchId}
          variants={pageVariants}
          initial="initial"
          animate="animate"
          exit="exit"
        >
          <Outlet />
        </motion.div>
      </AnimatePresence>
    </AppShell>
  );
}
