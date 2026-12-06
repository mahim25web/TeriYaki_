"use client";

import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";

type Props = {
  open: boolean;
  redirectPath: string;
  onClose: () => void;
};

function getCallbackUrl(redirectPath: string) {
  const safePath = redirectPath.startsWith("/") && !redirectPath.startsWith("//")
    ? redirectPath
    : "/menu?auth=success";
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(safePath)}`;
}

export default function CustomerAuthDialog({ open, redirectPath, onClose }: Props) {
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");

  if (!open) return null;

  async function continueWithGoogle() {
    setBusy(true);
    setErrorMessage("");
    setNotice("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getCallbackUrl(redirectPath),
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) throw error;
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not start Google sign-in. Please try again.");
      setBusy(false);
    }
  }

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setErrorMessage("");
    setNotice("");
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: getCallbackUrl(redirectPath) },
        });
        if (error) throw error;
        if (data.session && data.user?.email_confirmed_at) {
          window.location.assign(redirectPath);
          return;
        }
        setNotice("Check your email and click the verification link to finish creating your account.");
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        if (!data.user.email_confirmed_at) {
          await supabase.auth.signOut({ scope: "local" });
          throw new Error("Please verify your email before continuing. Use the verification link sent to your inbox.");
        }
        window.location.assign(redirectPath);
        return;
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not authenticate. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    setBusy(true);
    setErrorMessage("");
    setNotice("");
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: getCallbackUrl(redirectPath) },
    });
    setBusy(false);
    if (error) {
      setErrorMessage(error.message);
      return;
    }
    setNotice("A new verification email has been sent. Check your inbox.");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="presentation">
      <section
        className="w-full max-w-md space-y-4 bg-cream p-6 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="customer-auth-title"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="customer-auth-title" className="font-serif text-2xl">
              {mode === "signup" ? "Create your account" : "Welcome back"}
            </h2>
            <p className="mt-1 text-sm text-olive">Create an account or sign in with Google to access your customer account.</p>
          </div>
          <button type="button" onClick={onClose} className="text-xl" aria-label="Close sign up dialog">×</button>
        </div>

        <button type="button" className="btn w-full" onClick={continueWithGoogle} disabled={busy}>
          {busy ? "Please wait…" : mode === "signup" ? "Sign up with Google" : "Continue with Google"}
        </button>

        <div className="flex items-center gap-3 text-xs text-olive"><span className="h-px flex-1 bg-ink/20" />OR USE EMAIL<span className="h-px flex-1 bg-ink/20" /></div>

        <form className="flex flex-col gap-3" onSubmit={submitEmail}>
          <label className="text-sm">Email
            <input
              className="inp mt-1"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={event => setEmail(event.target.value)}
            />
          </label>
          <label className="text-sm">Password
            <input
              className="inp mt-1"
              type="password"
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={8}
              required
              value={password}
              onChange={event => setPassword(event.target.value)}
            />
          </label>
          <button className="btn w-full" disabled={busy}>
            {busy ? "Please wait…" : mode === "signup" ? "Sign up with email" : "Sign in with email"}
          </button>
        </form>

        {mode === "signup" && email.trim() && (
          <button type="button" className="text-sm underline" onClick={resendVerification} disabled={busy}>
            Resend verification email
          </button>
        )}
        {errorMessage && <p className="text-sm text-red" role="alert">{errorMessage}</p>}
        {notice && <p className="text-sm text-olive" role="status">{notice}</p>}
        <p className="text-center text-sm">
          {mode === "signup" ? "Already registered?" : "New here?"}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              setMode(mode === "signup" ? "signin" : "signup");
              setErrorMessage("");
              setNotice("");
            }}
          >
            {mode === "signup" ? "Sign in" : "Create account"}
          </button>
        </p>
      </section>
    </div>
  );
}
