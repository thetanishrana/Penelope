import { type ReactNode } from "react";
import { AnimatePresence, m } from "framer-motion";
import { tabContentVariants } from "@/components/motion";

interface TabContentProps {
  value: string;
  children: ReactNode;
}

export default function TabContent({ value, children }: TabContentProps) {
  return (
    <AnimatePresence mode="wait">
      <m.div
        key={value}
        variants={tabContentVariants}
        initial="initial"
        animate="animate"
        exit="exit"
      >
        {children}
      </m.div>
    </AnimatePresence>
  );
}
