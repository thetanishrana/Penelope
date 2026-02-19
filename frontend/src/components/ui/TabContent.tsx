import { type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { tabContentVariants } from "@/components/motion";

interface TabContentProps {
  value: string;
  children: ReactNode;
}

export default function TabContent({ value, children }: TabContentProps) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={value}
        variants={tabContentVariants}
        initial="initial"
        animate="animate"
        exit="exit"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
