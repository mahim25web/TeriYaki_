"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

export default function AuthCallback() {
  const [message, setMessage] = useState("Verifying your account…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    async function completeAuthentication() {
      const params = new URLSearchParams(window.location.search);
      const providerError = params.get("error_description") || params.get("error");
      if (providerError) throw new Error(providerError);

      const code = params.get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) throw error;
      }

      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) throw error || new Error("No signed-in account was returned.");
      if (!user.email_confirmed_at) {
        throw new Error("Your email is not verified yet. Open the verification link from your email and try again.");
      }

      const next = params.get("next");
      const destination = next && next.startsWith("/") && !next.startsWith("//")
        ? next
        : "/menu?auth=success";
      window.location.replace(destination);
    }

    completeAuthentication().catch(error => {
      if (!active) return;
      setMessage(error instanceof Error ? error.message : "Could not verify your account. Please try again.");
      setFailed(true);
    });
    return () => { active = false; };
  }, []);

  return (
    <main className="mx-auto max-w-lg p-8 text-center">
      <h1 className="font-serif text-2xl">{failed ? "Account verification failed" : "Account verification"}</h1>
      <p className="mt-3 text-olive" role={failed ? "alert" : "status"}>{message}</p>
      {failed && <Link className="mt-5 inline-block underline" href="/menu">Return to menu</Link>}
    </main>
  );
}
