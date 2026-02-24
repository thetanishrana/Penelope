import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { LazyMotion, domMax, m, AnimatePresence } from "framer-motion";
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
    <LazyMotion features={domMax} strict>
      <AppShell>
        <AnimatePresence mode="wait">
          <m.div
            key={matchId}
            className="h-full"
            variants={pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <Outlet />
          </m.div>
        </AnimatePresence>
      </AppShell>
    </LazyMotion>
  );
}
