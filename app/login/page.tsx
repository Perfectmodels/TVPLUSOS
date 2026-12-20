"use client";

import { OpticalIris } from "@/components/optical-iris";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { isRoleKey, normalizeRoleMetiers } from "@/lib/types";

const guides = [
  { key: "redaction", title: "Rédaction", heading: "Faire émerger les bons sujets", text: "Retrouvez les sujets, les affectations et les conférences de rédaction dans un espace commun." },
  { key: "production", title: "Production", heading: "Passer du terrain à la livraison", text: "Suivez le terrain, le montage, l’habillage et la livraison dans les conducteurs de production." },
  { key: "antenne", title: "Antenne", heading: "Préparer le passage à l’antenne", text: "Consultez les conducteurs validés, les scripts et les horaires de passage." },
  { key: "equipe", title: "Équipe", heading: "Garder le même fil avec l’équipe", text: "Attribuez des tâches, partagez des fichiers et échangez les consignes dans les dossiers métier." },
  { key: "digital", title: "Digital", heading: "Prolonger les sujets en ligne", text: "Préparez les contenus numériques, demandez leur validation et suivez leur planification." },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [activePanel, setActivePanel] = useState(guides[0].key);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setPending(true);
    setError(null);
    try {
      const { data, error: supabaseError } = await supabase.auth.signInWithPassword({ email, password });
      if (supabaseError) {
        setError(
          supabaseError.message === "Email not confirmed"
            ? "Confirmez votre adresse e-mail avant de vous connecter."
            : supabaseError.message === "Invalid login credentials"
              ? "E-mail ou mot de passe incorrect."
              : supabaseError.message,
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
    <div className="robot-login-wrap">


      <header className="robot-login__header">
        <span className="robot-login__brand"><img src="/tvplus-aos-icon.png" width={40} height={40} alt=""/>
          TV+ AOS
        </span>
        <Link href="/introduction" className="robot-login__replay">
          Écouter l’introduction
        </Link>
      </header>

      <main className="robot-login__layout">
        <section className="robot-login__signin" aria-labelledby="login-title">

          <h1 id="login-title">Connexion directe</h1>
          <p className="robot-lead">Accédez à votre espace TV+ AOS.</p>

          {error && (
            <div className="robot-alert robot-alert-error mb-4" role="alert">
              <div>{error}</div>
            </div>
          )}

          <form onSubmit={submit}>
            <div>
              <label htmlFor="email" className="robot-label">Adresse e-mail</label>
              <div className="robot-field">

                <input
                  id="email" name="email" type="email" value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email" required
                  placeholder="agent@tvplusafrique.com"
                  aria-invalid={error ? "true" : "false"}
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="robot-label">Mot de passe</label>
              <div className="robot-field">

                <input
                  id="password" name="password" type={showPassword ? "text" : "password"} required
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="robot-field-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Masquer la clé" : "Afficher la clé"}
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>{showPassword && <path d="M3 3L21 21"/>}</svg>
                </button>
              </div>
            </div>

            

            <button
              type="submit"
              className="robot-btn"
              disabled={pending || !supabase}
            >
              {pending ? "Authentification…" : "Se connecter"}
              <span aria-hidden="true">→</span>
            </button>
          </form>

          <p className="robot-help">
            <Link href="/mot-de-passe-oublie" className="text-cyan-200 underline">Mot de passe oublié ?</Link> <Link href="/inscription" className="text-cyan-200 underline">Demander une inscription</Link>
          </p>

          <details className="robot-first">
            <summary>Première connexion</summary>
            <ol>
              <li>Utilisez l’adresse e-mail associée à votre compte TV+.</li>
              <li>Réinitialisez la clé d’accès si le système vous le demande.</li>
              <li>Sélectionnez votre vue métier pour accéder à vos priorités.</li>
            </ol>
          </details>
        </section>

        <section className="robot-login__guide" aria-labelledby="guide-title">
          <div className="robot-login__eye"><OpticalIris /></div>
          <h2 id="guide-title">De la rédaction<br />à l’antenne.</h2>
          <p className="robot-login__guide-intro">L’espace partagé de TV+ Afrique pour préparer les conférences, suivre les équipes JRI sur le terrain et piloter le direct.</p>

          <div className="robot-login__topics" role="tablist" aria-label="Fonctionnalités TV+ AOS">
            {guides.map((g) => (
              <button
                type="button"
                key={g.key}
                id={`guide-tab-${g.key}`}
                role="tab"
                aria-selected={activePanel === g.key}
                aria-controls={`guide-panel-${g.key}`}
                tabIndex={activePanel === g.key ? 0 : -1}
                onKeyDown={(event) => {
                  const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                  if (!delta) return;
                  event.preventDefault();
                  const next = guides[(guides.indexOf(g) + delta + guides.length) % guides.length];
                  setActivePanel(next.key);
                  document.getElementById("guide-tab-" + next.key)?.focus();
                }}
                onClick={() => setActivePanel(g.key)}
              >
                <span>{g.title}</span>
              </button>
            ))}
          </div>

          {guides.map((g) => (
            <section
              key={g.key}
              id={`guide-panel-${g.key}`}
              className="robot-login__panel"
              role="tabpanel"
              aria-labelledby={`guide-tab-${g.key}`}
              tabIndex={0}
              hidden={activePanel !== g.key}
            >
              <h3>{g.heading}</h3>
              <p>{g.text}</p>
            </section>
          ))}

          <p className="robot-login__scope">
            Accès restreint selon les droits de votre compte système.
          </p>
        </section>
      </main>

      <footer className="robot-login__footer">Informer. Coordonner. Inspirer.</footer>
    </div>
  );
}
