import { createFileRoute, redirect } from "@tanstack/react-router";
import { LazyMotion, domMax, m } from "framer-motion";
import { pageVariants } from "@/components/motion";
import { useAuthStore } from "@/stores/authStore";
import Login from "@/pages/Auth/Login";

export const Route = createFileRoute("/login")({
  beforeLoad: () => {
    const { isAuthenticated, user } = useAuthStore.getState();
    if (isAuthenticated && user) {
      throw redirect({ to: "/" });
    }
  },
  component: () => (
    <LazyMotion features={domMax} strict>
      <m.div variants={pageVariants} initial="initial" animate="animate" exit="exit">
        <Login />
      </m.div>
    </LazyMotion>
  ),
});
