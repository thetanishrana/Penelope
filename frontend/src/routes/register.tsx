import { createFileRoute, redirect } from "@tanstack/react-router";
import { motion } from "framer-motion";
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
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit">
      <Register />
    </motion.div>
  ),
});
