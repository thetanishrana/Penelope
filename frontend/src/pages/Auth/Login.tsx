import { useState } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { GoogleLogin, type CredentialResponse } from "@react-oauth/google";
import { useGoogleSignIn, useEmailLogin } from "@/api/endpoints";
import { useAuthStore } from "@/stores/authStore";
import type { User } from "@/types";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const googleSignIn = useGoogleSignIn();
  const emailLogin = useEmailLogin();
  const { login, setUser } = useAuthStore();

  function handleSuccess(result: { user: User; tokens: { access: string; refresh: string } }) {
    queryClient.clear();
    login(result.tokens.access, result.tokens.refresh);
    setUser(result.user);
    navigate({ to: "/", replace: true });
  }

  function getErrorMessage(err: unknown, fallback: string): string {
    const axiosErr = err as { response?: { status?: number } };
    if (!axiosErr.response) return "Network error. Please check your connection.";
    const status = axiosErr.response.status;
    if (status && status >= 500) return "Server error. Please try again later.";
    return fallback;
  }

  async function handleGoogleSuccess(response: CredentialResponse) {
    if (!response.credential) return;
    setError("");
    try {
      const result = await googleSignIn.mutateAsync(response.credential);
      handleSuccess(result);
    } catch (err) {
      setError(getErrorMessage(err, "Google sign-in failed. Please try again."));
    }
  }

  async function handleEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const result = await emailLogin.mutateAsync({ email, password });
      handleSuccess(result);
    } catch (err) {
      setError(getErrorMessage(err, "Invalid email or password."));
    }
  }

  const isLoading = emailLogin.isPending || googleSignIn.isPending;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] px-4">
      <div className="w-full max-w-md space-y-8">
        {/* Header */}
        <div className="text-center">
          <h1 className="text-3xl font-bold text-[var(--text-primary)]">
            Penelope
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Stock Trading Setup Discovery
          </p>
        </div>

        {/* Sign In Card */}
        <div className="animate-fade-in-up space-y-6 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-8">
          <h2 className="text-center text-xl font-semibold text-[var(--text-primary)]">
            Sign in to your account
          </h2>

          {error && (
            <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-500">
              {error}
            </div>
          )}

          {/* Email/Password Form */}
          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-medium text-[var(--text-secondary)]"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-[var(--text-secondary)]"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-lg bg-accent py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {emailLogin.isPending ? "Signing in..." : "Sign in"}
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border-primary)]" />
            <span className="text-xs text-[var(--text-tertiary)]">or</span>
            <div className="h-px flex-1 bg-[var(--border-primary)]" />
          </div>

          {/* Google Login */}
          <div className="flex justify-center">
            <GoogleLogin
              onSuccess={handleGoogleSuccess}
              onError={() => setError("Google sign-in failed.")}
              width="100%"
              text="signin_with"
            />
          </div>

          {/* Register link */}
          <p className="text-center text-sm text-[var(--text-secondary)]">
            Don&apos;t have an account?{" "}
            <Link
              to="/register"
              className="font-medium text-accent hover:text-accent-light"
            >
              Create one
            </Link>
          </p>
        </div>

        <p className="text-center text-xs text-[var(--text-tertiary)]">
          For educational purposes only. Not financial advice.
        </p>
      </div>
    </div>
  );
}
