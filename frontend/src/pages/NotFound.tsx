import { useNavigate, useRouter } from "@tanstack/react-router";
import { Home, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui";

export default function NotFound() {
  const navigate = useNavigate();
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)]">
      <div className="max-w-md text-center">
        <p className="text-7xl font-bold text-accent">404</p>
        <h1 className="mt-4 text-2xl font-semibold text-[var(--text-primary)]">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button
            variant="secondary"
            icon={<ArrowLeft className="h-4 w-4" />}
            onClick={() => router.history.back()}
          >
            Go Back
          </Button>
          <Button
            icon={<Home className="h-4 w-4" />}
            onClick={() => navigate({ to: "/" })}
          >
            Home
          </Button>
        </div>
      </div>
    </div>
  );
}
