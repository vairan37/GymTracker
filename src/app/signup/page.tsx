"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/password";
import { PrivacyDialog } from "@/components/legal/PrivacyDialog";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password, acceptPrivacy }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error ?? "Impossible de créer le compte.");
        setSubmitting(false);
        return;
      }

      const signInRes = await signIn("credentials", {
        email: email.trim(),
        password,
        redirect: false,
      });

      if (signInRes?.error) {
        router.push("/login");
        return;
      }

      router.push("/verify-email");
      router.refresh();
    } catch {
      setError("Impossible de créer le compte. Réessaie.");
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout mode="signup">
    <div className="mx-auto max-w-lg px-4 pb-8 lg:max-w-none lg:px-0">
      <h1 className="pt-4 text-xl font-heading font-bold">
        <span className="lg:hidden">Créer un compte</span>
        <span className="hidden lg:inline">Crée ton compte</span>
      </h1>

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
            autoComplete="new-password"
            minLength={PASSWORD_MIN}
            maxLength={PASSWORD_MAX}
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2.5"
          />
          <p className="mt-1 text-sm text-muted">{PASSWORD_MIN} caractères minimum.</p>
        </div>

        {/* The policy link sits outside the <label> so opening it doesn't toggle the box. */}
        <div className="flex items-start gap-3">
          <input
            id="accept-privacy"
            type="checkbox"
            checked={acceptPrivacy}
            onChange={(e) => setAcceptPrivacy(e.target.checked)}
            required
            className="mt-0.5 h-5 w-5 shrink-0 accent-accent"
          />
          <p className="text-sm">
            <label htmlFor="accept-privacy">J&apos;accepte la </label>
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="font-medium text-accent underline underline-offset-2"
            >
              politique de confidentialité
            </button>
          </p>
        </div>

        {error && <p className="text-sm text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={!email.trim() || password.length < PASSWORD_MIN || !acceptPrivacy || submitting}
          className="w-full rounded-full bg-accent py-3 font-medium text-accent-foreground disabled:opacity-50"
        >
          {submitting ? "Création..." : "Créer mon compte"}
        </button>
      </form>

      <p className="mt-5 text-center text-sm text-muted">
        Déjà un compte ?{" "}
        <Link href="/login" className="font-medium text-accent">
          Connecte-toi
        </Link>
      </p>

      <PrivacyDialog open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
    </AuthLayout>
  );
}
