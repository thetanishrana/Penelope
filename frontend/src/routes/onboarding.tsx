import { createFileRoute, redirect } from "@tanstack/react-router";
import { LazyMotion, domMax, m } from "framer-motion";
import { pageVariants } from "@/components/motion";
import { useAuthStore } from "@/stores/authStore";
import Onboarding from "@/pages/Auth/Onboarding";

export const Route = createFileRoute("/onboarding")({
  beforeLoad: () => {
    const { isAuthenticated, user } = useAuthStore.getState();
    if (!isAuthenticated || !user) {
      throw redirect({ to: "/login" });
    }
    if (user.onboarding_completed) {
      throw redirect({ to: "/" });
    }
  },
  component: () => (
    <LazyMotion features={domMax} strict>
      <m.div variants={pageVariants} initial="initial" animate="animate" exit="exit">
        <Onboarding />
      </m.div>
    </LazyMotion>
  ),
});
