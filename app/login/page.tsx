"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { AnimatedTvEye } from "@/components/animated-tv-eye";
import { isRoleKey, normalizeRoleMetiers } from "@/lib/types";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setPending(true);
    setError(null);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setError(
          error.message === "Email not confirmed"
            ? "Confirmez votre adresse e-mail avant de vous connecter."
            : error.message === "Invalid login credentials"
              ? "E-mail ou mot de passe incorrect."
              : error.message,
        );
        return;
      }
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, role_metier, role_metiers")
        .eq("id", data.user.id)
        .single();
      if (profileError) {
        await supabase.auth.signOut();
        setError(`Connexion impossible : profil utilisateur indisponible (${profileError.message}).`);
        return;
      }
      const roleMetiers = normalizeRoleMetiers(profile.role_metiers, profile.role_metier);
      const landingRole = roleMetiers[0];
      router.replace(
        profile.role === "admin" ||
          roleMetiers.some((role) => ["directeur_information", "president_directeur_general", "redacteur_en_chef", "chef_edition"].includes(role))
          ? "/dashboard"
          : roleMetiers.includes("presentateur") || roleMetiers.includes("realisateur")
            ? "/production/presentateur"
            : isRoleKey(landingRole)
              ? `/roles/${landingRole}`
              : "/equipes",
      );
    } catch (loginError) {
      setError(
        loginError instanceof Error
          ? `Connexion impossible : ${loginError.message}`
          : "Une erreur inattendue a empêché la connexion.",
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-slate-950 text-white">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top_left,_rgba(37,99,235,0.35),transparent_35%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.2),transparent_25%)]" />
      <div aria-hidden="true" className="motion-glow pointer-events-none absolute -left-40 top-1/4 -z-10 h-96 w-96 rounded-full bg-blue-500/20 blur-3xl" />

      <div className="mx-auto flex min-h-screen max-w-6xl items-center justify-center px-6 py-10 lg:px-8">
        <div className="motion-rise-in grid w-full overflow-hidden rounded-[32px] border border-white/10 bg-white/5 shadow-2xl shadow-blue-950/40 backdrop-blur-xl lg:grid-cols-[1.1fr_0.9fr]">
          <div className="flex flex-col justify-between bg-slate-950/70 p-8 sm:p-10 lg:p-12">
            <div>
              <Link href="/" className="inline-flex items-center gap-3 text-left">
                <Image
                  src="/logo-tvplus.png"
                  alt="TV+ Afrique"
                  width={52}
                  height={54}
                  priority
                  className="h-12 w-12 object-contain"
                />
                <span>
                  <span className="block text-xl font-black tracking-tight">OS</span>
                  <span className="block text-[10px] uppercase tracking-[0.2em] text-slate-400">Groupe TV+ Afrique</span>
                </span>
              </Link>

              <div className="mt-8 max-w-md">
                <AnimatedTvEye />
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-200">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  Accès sécurisé
                </div>
                <h1 className="mt-6 text-4xl font-black tracking-tight text-white sm:text-5xl">
                  Votre espace de travail, <span className="text-blue-300">simple et sécurisé.</span>
                </h1>
                <p className="mt-5 text-base leading-7 text-slate-300">
                  Pilotez la rédaction, la production, les émissions et les équipes de TV+ Afrique depuis un espace unifié.
                </p>
              </div>
            </div>

            <div className="mt-10 space-y-4 text-sm text-slate-300">
              <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-blue-500/15 text-blue-200">✓</span>
                Accès aux outils selon votre fonction
              </div>
              <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-200">✓</span>
                Veille, production et suivi éditorial
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center bg-slate-900/80 p-7 sm:p-10">
            <form onSubmit={submit} className="motion-rise-in motion-delay-2 w-full max-w-md space-y-5 rounded-[28px] border border-white/10 bg-slate-950/80 p-6 shadow-xl shadow-slate-950/30 sm:p-8">
              <div>
                <div className="text-2xl font-black tracking-tight text-white">Connexion</div>
                <p className="mt-1 text-sm text-slate-400">Connectez-vous à votre espace professionnel</p>
              </div>

              {!supabase && (
                <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-200">
                  Supabase n&apos;est pas configuré. Renseignez NEXT_PUBLIC_SUPABASE_URL et
                  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
                </div>
              )}

              <label className="block space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">E-mail</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="motion-control w-full rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  placeholder="nom@tvplusafrique.ga"
                />
              </label>

              <label className="block space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">Mot de passe</span>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="motion-control w-full rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  placeholder="••••••••"
                />
              </label>

              <button type="button" onClick={() => setShowPassword(value => !value)} className="text-xs font-semibold text-blue-300 hover:text-blue-200">{showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}</button>
              {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

              <button
                type="submit"
                disabled={pending || !supabase}
                className="motion-control w-full rounded-2xl bg-gradient-to-r from-blue-500 to-indigo-500 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pending ? "Connexion..." : "Se connecter"}
              </button>

              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span>Besoin d’aide ?</span>
                <Link href="/" className="font-semibold text-blue-300 transition hover:text-blue-200">
                  Retour à l’accueil
                </Link>
              </div>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}
