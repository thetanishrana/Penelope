import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

const Settings = lazy(() => import("@/pages/Settings"));

export const Route = createFileRoute("/_authenticated/settings")({
  component: () => (
    <Suspense fallback={null}>
      <Settings />
    </Suspense>
  ),
});
