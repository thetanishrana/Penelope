import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

const Profile = lazy(() => import("@/pages/Profile"));

export const Route = createFileRoute("/_authenticated/profile")({
  component: () => (
    <Suspense fallback={null}>
      <Profile />
    </Suspense>
  ),
});
