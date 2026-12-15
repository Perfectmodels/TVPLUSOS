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

const ROBOT_LOGIN_CSS = `
.robot-login-wrap{min-height:100svh;display:flex;flex-direction:column;background:radial-gradient(ellipse at 25% 35%,#0a2747,transparent 52%),#030916;color:#f2f8ff;font:16px/1.45 system-ui,sans-serif}
.robot-login-wrap :is(header,footer),.robot-login__layout{width:min(1120px,92%);margin:auto}
.robot-login__header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:20px 0;border-bottom:1px solid #21364e}
.robot-login__brand{font:bold 21px monospace;letter-spacing:.12em}
.robot-login__replay{color:#9edfff;font-size:14px}
.robot-login__layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(360px,448px);align-items:center;gap:6%;padding:40px 0;flex:1}
.robot-login__signin{grid-column:2;grid-row:1;background:#091426f5;border:1px solid #284460;border-top:2px solid #4edbff;border-radius:20px;padding:clamp(20px,3vw,36px);box-shadow:0 18px 60px #0005;overflow-wrap:anywhere}
.robot-login-wrap :is(h1,h2){font:700 clamp(26px,3vw,38px)/1.1 Barlow,system-ui,sans-serif;letter-spacing:-.03em;margin:0}
.robot-login-wrap :is(p,details){color:#afc4da;font-size:14px;margin:12px 0}
.robot-login-wrap form{display:grid;gap:18px;margin:26px 0 18px;grid-template-columns:minmax(0,1fr)}
.robot-label{display:block;font-size:14px;font-weight:600;margin-bottom:7px}
.robot-field{display:flex;align-items:center;border:1px solid #344c68;background:#040e1e;border-radius:10px;overflow:hidden}
.robot-field:focus-within{outline:2px solid #52dcff;outline-offset:2px}
.robot-field input{flex:1;width:0;background:transparent;color:white;padding:14px;border:0;outline:none}
.robot-field-btn{padding:12px;color:#83e7ff;background:none;border:none;cursor:pointer}
.robot-login-wrap .robot-btn{display:flex;align-items:center;justify-content:center;gap:14px;width:100%;background:linear-gradient(110deg,#64e7ff,#4eacff);color:#021128;font:700 16px system-ui;letter-spacing:0;text-transform:none;border:0;border-radius:10px;padding:15px;cursor:pointer}
.robot-login-wrap .robot-btn::before{display:none}
.robot-login-wrap button:disabled{opacity:.65;cursor:wait}
.robot-login-wrap summary{cursor:pointer;color:#91deff}
.robot-login-wrap ol{padding-left:20px;list-style:decimal}
.robot-login-wrap .robot-alert{color:#ffc5c5}
.robot-login__guide{text-align:center;grid-column:1;grid-row:1}
.robot-login__eye{width:clamp(160px,26vh,280px);margin:12px auto 34px}
.robot-login__topics{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:22px 0 14px}
.robot-login__topics button{font-size:13px;padding:10px;border:1px solid #36516e;border-radius:9px;color:#d5e7fa;background:#09192d;cursor:pointer}
.robot-login__topics button:is([aria-selected=true],:hover){background:#10375a;border-color:#59dcff;color:#a2f3ff}
.robot-login__panel{max-width:450px;margin:auto;min-height:108px}
.robot-login__panel h3{font-weight:600;margin:0}
.robot-login-wrap .robot-login__scope,.robot-login__footer{font-size:12px;color:#98afca}
.robot-login__footer{text-align:center;padding:18px 0;border-top:1px solid #21364e}
@media(max-width:850px){
.robot-login__layout{display:flex;flex-direction:column;width:min(94%,480px);gap:36px;padding:24px 0}
.robot-login__signin{width:100%}
.robot-login__eye{width:152px}
.robot-login__brand{font-size:17px}
.robot-login__replay{font-size:13px}
}
`;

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
      <style>{ROBOT_LOGIN_CSS}</style>

      <header className="robot-login__header">
        <span className="robot-login__brand">
          TV<span style={{ color: "#00f3ff" }}>+</span>A OS
        </span>
        <Link href="/" className="robot-login__replay">
          Revoir l’introduction
        </Link>
      </header>

      <main className="robot-login__layout">
        <section className="robot-login__signin" aria-labelledby="login-title">

          <h1 id="login-title" style={{display:"flex",alignItems:"center",gap:14}}><img src="/tvplus-aos-icon.png" alt="TV+ AOS" width={58} height={58} style={{borderRadius:12}}/>Connexion</h1>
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
            <Link href="/mot-de-passe-oublie" className="text-cyan-200 underline">Mot de passe oublié ?</Link> <Link href="/inscription" className="text-cyan-200 underline">Demander une inscription</Link>.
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
          <h2 id="guide-title">Du sujet à l’antenne,<br />avancez ensemble.</h2>
          <p className="robot-login__guide-intro">Découvrez les espaces de TV+ AOS.<br />Chaque fonction retrouve ses outils et ses priorités.</p>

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

      <footer className="robot-login__footer">TV+ AOS · Système Opérationnel Éditorial</footer>
    </div>
  );
}
