"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CustomerAuthDialog from "@/components/CustomerAuthDialog";
import { supabase } from "@/lib/supabase";

export default function CustomerProfile() {
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const applyUser = (user: Awaited<ReturnType<typeof supabase.auth.getUser>>["data"]["user"]) => {
      if (!active) return;
      setSignedIn(!!user);
      setEmail(user?.email ?? "");
      setFullName(String(user?.user_metadata?.full_name || user?.user_metadata?.name || ""));
      setPhone(String(user?.user_metadata?.phone || ""));
      setAuthReady(true);
      setAuthDialogOpen(!user);
    };

    supabase.auth.getUser().then(({ data, error: sessionError }) => {
      if (sessionError) setError(sessionError.message);
      applyUser(data.user);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      applyUser(session?.user ?? null);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const { data, error: updateError } = await supabase.auth.updateUser({
      data: { full_name: fullName.trim(), phone: phone.trim() },
    });
    setBusy(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    if (data.user) {
      setFullName(String(data.user.user_metadata?.full_name || ""));
      setPhone(String(data.user.user_metadata?.phone || ""));
    }
    setMessage("Your profile has been saved.");
  }

  async function signOut() {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      setError(signOutError.message);
      return;
    }
    router.push("/");
  }

  return (
    <main className="mx-auto max-w-2xl p-5 md:py-10">
      <CustomerAuthDialog
        open={authDialogOpen}
        redirectPath="/profile"
        onClose={() => setAuthDialogOpen(false)}
      />
      <p className="text-sm text-olive"><Link href="/" className="underline">Home</Link> / Profile</p>
      <h1 className="mt-3 font-serif text-3xl">Customer Profile</h1>
      {!authReady ? <p className="mt-6">Loading your profile…</p> : signedIn ? (
        <form onSubmit={saveProfile} className="mt-6 flex flex-col gap-4 bg-white p-5 border border-ink/10">
          <label className="text-sm">Full name
            <input className="inp mt-1" required minLength={2} maxLength={100} value={fullName} onChange={event => setFullName(event.target.value)} />
          </label>
          <label className="text-sm">Email
            <input className="inp mt-1 bg-cream" type="email" value={email} readOnly />
          </label>
          <label className="text-sm">Phone
            <input className="inp mt-1" type="tel" required pattern="^(\+?88)?01[3-9][0-9]{8}$" placeholder="01XXXXXXXXX" value={phone} onChange={event => setPhone(event.target.value)} />
          </label>
          {error && <p className="text-sm text-red" role="alert">{error}</p>}
          {message && <p className="text-sm text-olive" role="status">{message}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="submit" className="btn" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
            <Link href="/my-orders" className="btn">My orders</Link>
            <button type="button" className="border border-ink/20 px-4 py-2" onClick={signOut}>Sign out</button>
          </div>
        </form>
      ) : (
        <p className="mt-6 text-sm text-olive">Sign in to view and update your customer profile.</p>
      )}
    </main>
  );
}
