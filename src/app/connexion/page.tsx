"use client";

import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SignInPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) throw authError;
      window.location.assign("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Connexion impossible. Réessayez.");
      setBusy(false);
    }
  }

  return <main className="login-wrap"><section className="login-card">
    <div className="brand"><div className="brand-mark">TV+</div><div><div className="brand-title">TV+A OS</div><div className="brand-subtitle">TV+ Afrique · Accès sécurisé</div></div></div>
    <h1>Connexion</h1><p className="subhead">Connectez-vous avec le compte qui vous a été attribué.</p>
    <form onSubmit={submit}>
      <label htmlFor="email">Adresse e-mail</label><input id="email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
      <label htmlFor="password">Mot de passe</label><input id="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary" type="submit" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</button>
    </form>
  </section></main>;
}
