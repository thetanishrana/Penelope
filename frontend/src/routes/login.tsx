import { createFileRoute, redirect } from "@tanstack/react-router";
import { motion } from "framer-motion";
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
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit">
      <Login />
    </motion.div>
  ),
});
