"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { loginError } from "@/lib/loginLimit";
import { safeCallbackPath } from "@/lib/safeRedirect";

const never = () => () => {};
function readNotice() {
  const params = new URLSearchParams(window.location.search);
  if (params.has("password-changed")) return "Mot de passe changé. Connecte-toi.";
  return params.has("account-deleted") ? "Ton compte a été supprimé." : null;
}

export default function LoginPage() {
  // Sent here with something to tell: by ResetPasswordScreen, or leaveDeletedAccount.
  const notice = useSyncExternalStore(never, readNotice, () => null);
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const res = await signIn("credentials", {
      email: email.trim(),
      password,
      redirect: false,
    });

    if (res?.error) {
      setError(loginError(res.code));
      setSubmitting(false);
      return;
    }

    const callbackUrl = new URLSearchParams(window.location.search).get("callbackUrl");
    router.push(safeCallbackPath(callbackUrl, window.location.origin));
    router.refresh();
  }

  return (
    <AuthLayout mode="login">
    <div className="mx-auto max-w-lg px-4 pb-8 lg:max-w-none lg:px-0">
      <h1 className="pt-4 text-xl font-heading font-bold">
        <span className="lg:hidden">Connexion</span>
        <span className="hidden lg:inline">Content de te revoir</span>
      </h1>

      {notice && (
        <p role="status" className="mt-3 text-sm font-medium text-green-700 dark:text-green-400">
          {notice}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label className="text-sm font-medium" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
            autoComplete="email"
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2.5"
          />
        </div>

        <div>
          <label className="text-sm font-medium" htmlFor="password">
            Mot de passe
          </label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2.5"
          />
          <Link href="/forgot-password" className="mt-1 inline-block py-1 text-sm font-medium text-accent">
            Mot de passe oublié ?
          </Link>
        </div>

        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={!email.trim() || !password || submitting}
          className="w-full rounded-full bg-accent py-3 font-medium text-accent-foreground disabled:opacity-50"
        >
          {submitting ? "Connexion..." : "Se connecter"}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-muted">
        Pas encore de compte ?{" "}
        <Link href="/signup" className="font-medium text-accent">
          Inscris-toi
        </Link>
      </p>
    </div>
    </AuthLayout>
  );
}
