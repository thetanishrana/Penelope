import { createFileRoute, redirect } from "@tanstack/react-router";
import { LazyMotion, domMax, m } from "framer-motion";
import { pageVariants } from "@/components/motion";
import { useAuthStore } from "@/stores/authStore";
import Register from "@/pages/Auth/Register";

export const Route = createFileRoute("/register")({
  beforeLoad: () => {
    const { isAuthenticated, user } = useAuthStore.getState();
    if (isAuthenticated && user) {
      throw redirect({ to: "/" });
    }
  },
  component: () => (
    <LazyMotion features={domMax} strict>
      <m.div variants={pageVariants} initial="initial" animate="animate" exit="exit">
        <Register />
      </m.div>
    </LazyMotion>
  ),
});
