import { useState } from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useRegister } from "@/api/endpoints";
import { useAuthStore } from "@/stores/authStore";

export default function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [error, setError] = useState("");

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const register = useRegister();
  const { login, setUser } = useAuthStore();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (password !== passwordConfirm) {
      setError("Passwords do not match.");
      return;
    }

    try {
      const result = await register.mutateAsync({
        email,
        password,
        password_confirm: passwordConfirm,
      });
      queryClient.clear();
      login(result.tokens.access, result.tokens.refresh);
      setUser(result.user);
      navigate({ to: "/", replace: true });
    } catch (err) {
      const axiosErr = err as { response?: { status?: number } };
      if (!axiosErr.response) {
        setError("Network error. Please check your connection.");
      } else if (axiosErr.response.status && axiosErr.response.status >= 500) {
        setError("Server error. Please try again later.");
      } else {
        setError("Registration failed. Email may already be in use.");
      }
    }
  }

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

        {/* Register Card */}
        <div className="animate-fade-in-up space-y-6 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] p-8">
          <h2 className="text-center text-xl font-semibold text-[var(--text-primary)]">
            Create your account
          </h2>

          {error && (
            <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-500">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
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
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
            <div>
              <label
                htmlFor="password-confirm"
                className="mb-1.5 block text-sm font-medium text-[var(--text-secondary)]"
              >
                Confirm Password
              </label>
              <input
                id="password-confirm"
                type="password"
                required
                minLength={8}
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                placeholder="Confirm your password"
                className="w-full rounded-lg border border-[var(--border-primary)] bg-[var(--bg-primary)] px-4 py-2.5 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
              />
            </div>
            <button
              type="submit"
              disabled={register.isPending}
              className="w-full rounded-lg bg-accent py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              {register.isPending ? "Creating account..." : "Create account"}
            </button>
          </form>

          <p className="text-center text-sm text-[var(--text-secondary)]">
            Already have an account?{" "}
            <Link
              to="/login"
              className="font-medium text-accent hover:text-accent-light"
            >
              Sign in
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
