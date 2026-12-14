"use client";

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { AnimatedTvEye } from "@/components/animated-tv-eye";
import { isRoleKey, normalizeRoleMetiers } from "@/lib/types";

const guides = [
  { key: "redaction", title: "Rédaction", icon: "edit_document", heading: "Faire émerger les bons sujets", text: "Retrouvez les sujets, les affectations et les conférences de rédaction dans un espace commun." },
  { key: "production", title: "Production", icon: "movie_edit", heading: "Passer du terrain à la livraison", text: "Suivez le terrain, le montage, l’habillage et la livraison dans les conducteurs de production." },
  { key: "antenne", title: "Antenne", icon: "live_tv", heading: "Préparer le passage à l’antenne", text: "Consultez les conducteurs validés, les scripts et les horaires de passage." },
  { key: "equipe", title: "Équipe", icon: "groups", heading: "Garder le même fil avec l’équipe", text: "Attribuez des tâches, partagez des fichiers et échangez les consignes dans les dossiers métier." },
  { key: "digital", title: "Digital", icon: "public", heading: "Prolonger les sujets en ligne", text: "Préparez les contenus numériques, demandez leur validation et suivez leur planification." },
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
    <main className="tv-login relative isolate min-h-[100svh] flex flex-col bg-[#020510] text-[#e9f3ff] font-[Inter] antialiased">
      <style>{`
        .tv-login { --tv-navy:#e9f3ff; min-height:100vh; min-height:100svh; background:#020510; color:#e9f3ff; display:flex; flex-direction:column; font-family:Inter,sans-serif; }
        .tv-login *, .tv-login *::before, .tv-login *::after { box-sizing:border-box; min-width:0; }
        .tv-login [hidden] { display:none!important; }
        .tv-login__header { display:flex; justify-content:space-between; align-items:center; gap:16px; padding:24px clamp(20px,5vw,72px); }
        .tv-login__brand { font-size:22px; color:#f0f6ff; }
        .tv-login__replay { display:inline-flex; align-items:center; gap:8px; min-height:44px; font-size:13px; color:#bcd4ed; text-decoration:underline; text-underline-offset:4px; }
        .tv-login__replay:hover { color:#fff; }
        .tv-login__layout { display:grid; grid-template-columns:minmax(0,1fr) minmax(320px,420px); gap:clamp(36px,7vw,100px); align-items:center; width:min(1180px,100%); padding:20px 32px 32px; margin:auto; }
        .tv-login__signin { grid-column:2; grid-row:1; background:#0b182a; border:1px solid #263c55; border-radius:14px; padding:32px; }
        .tv-login__signin h1 { font-size:30px; font-weight:750; letter-spacing:-.03em; line-height:1.2; margin:0 0 10px; }
        .tv-login__lead { color:#b9cce5; font-size:14px; line-height:1.6; margin-bottom:26px; }
        .tv-login .tv-label { display:block; font-size:13px; font-weight:600; margin-bottom:8px; color:#e9f3ff; }
        .tv-login .tv-field { display:flex; align-items:center; width:100%; min-height:48px; border:1px solid #3b526e; border-radius:8px; background:#06101f; transition:border-color .18s ease,background-color .18s ease; }
        .tv-login .tv-field:hover { border-color:#6d91b9; }
        .tv-login .tv-field:focus-within { border-color:#9ddfff; outline:2px solid #9ddfff; outline-offset:2px; }
        .tv-login .tv-field-icon { display:flex; align-items:center; flex:none; padding-left:13px; color:#a1bedf; }
        .tv-login .tv-field input { width:100%; min-width:0; min-height:46px; padding:11px 12px; border:0; border-radius:8px; background:transparent; color:#f0f6ff; font-size:16px; outline:0; box-shadow:none; }
        .tv-login .tv-field input::placeholder { color:#829bb9; opacity:1; }
        .tv-login .tv-field input:focus { box-shadow:none; }
        .tv-login .tv-field-btn { display:flex; align-items:center; justify-content:center; min-width:44px; min-height:46px; color:#b9cce5; border-radius:7px; background:transparent; border:none; cursor:pointer; }
        .tv-login .tv-field-btn:hover { color:#fff; background:#142941; }
        .tv-login .tv-check { width:17px; height:17px; border:1px solid #6d91b9; border-radius:4px; background:#06101f; color:#6ab8e0; accent-color:#6ab8e0; }
        .tv-login .tv-check:focus { outline:2px solid #9ddfff; outline-offset:2px; }
        .tv-login .tv-form-options { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; margin-bottom:22px; }
        .tv-login .tv-link { color:#a9e7ff; text-decoration:underline; text-underline-offset:4px; }
        .tv-login .tv-link:hover { color:#fff; }
        .tv-login .tv-btn-primary { display:flex; align-items:center; justify-content:center; gap:12px; width:100%; min-height:48px; border-radius:8px; background:#a9e7ff; color:#06213e; font-weight:700; font-size:14px; transition:background-color .18s ease,transform .18s ease; cursor:pointer; border:none; }
        .tv-login .tv-btn-primary:hover:not(:disabled) { background:#d5f3ff; transform:translateY(-1px); }
        .tv-login .tv-btn-primary:disabled { cursor:wait; opacity:.65; }
        .tv-login .tv-help { color:#b9cce5; font-size:12px; line-height:1.8; text-align:center; margin:0; }
        .tv-login .tv-alert { display:flex; align-items:flex-start; gap:10px; padding:12px; border-radius:7px; font-size:13px; overflow-wrap:anywhere; }
        .tv-login .tv-alert-error { background:#42212b; color:#ffd3da; border:1px solid #915064; }
        .tv-login .tv-alert-success { background:#17382f; color:#b5f1d7; border:1px solid #4b8872; }
        .tv-login__first { margin-top:24px; border-top:1px solid #263c55; padding-top:16px; color:#b9cce5; font-size:12px; line-height:1.8; }
        .tv-login__first summary { cursor:pointer; min-height:32px; color:#e9f3ff; font-weight:600; list-style:none; }
        .tv-login__first ol { margin:10px 0 0; padding-left:20px; list-style:decimal; }
        .tv-login__first li + li { margin-top:8px; }
        .tv-login__guide { grid-column:1; grid-row:1; text-align:center; }
        .tv-login__eye { width:min(24vw,240px); margin:0 auto 18px; }
        .tv-login__guide h2 { font-size:clamp(28px,3vw,40px); line-height:1.18; letter-spacing:-.03em; font-weight:750; }
        .tv-login__guide-intro { margin:16px auto 24px; font-size:14px; color:#b9cce5; line-height:1.8; max-width:48ch; }
        .tv-login__topics { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:8px; }
        .tv-login__topics button { min-height:72px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; padding:10px 4px; border:1px solid #24364f; border-radius:8px; color:#b9cce5; background:#091324; font-size:11px; font-weight:600; cursor:pointer; }
        .tv-login__topics button:hover { color:#fff; border-color:#658aae; background:#10233c; transform:translateY(-3px); }
        .tv-login__topics button[aria-selected=true] { color:#b8ecff; border-color:#81c8eb; background:#112c43; }
        .tv-login__panel { padding:20px 4px 8px; min-height:116px; animation:tv-login-panel-in .25s ease-out; }
        .tv-login__panel h3 { font-weight:650; font-size:15px; margin-bottom:8px; }
        .tv-login__panel p { font-size:13px; line-height:1.8; color:#b9cce5; max-width:54ch; margin:0 auto; }
        .tv-login__scope { margin-top:10px; font-size:11px; line-height:1.7; color:#93abc8; }
        .tv-login__footer { padding:18px 22px 26px; text-align:center; color:#a2bad8; font-size:12px; }
        .tv-login :focus-visible { outline:2px solid #9ddfff; outline-offset:4px; }
        @keyframes tv-login-panel-in { from { opacity:.7; transform:translateY(6px); } to { opacity:1; transform:none; } }
        @media(max-width:1000px) { .tv-login__layout { gap:32px; padding:16px 24px 24px; grid-template-columns:minmax(0,1fr) minmax(300px,380px); } .tv-login__signin { padding:26px; } .tv-login__topics { grid-template-columns:repeat(3,minmax(0,1fr)); } }
        @media(max-width:700px) { .tv-login__header { padding:16px 20px; } .tv-login__brand { font-size:18px; } .tv-login__layout { display:flex; flex-direction:column; gap:42px; padding:12px 20px 28px; } .tv-login__signin { width:100%; max-width:420px; padding:24px; } .tv-login__guide { width:100%; max-width:480px; } .tv-login__eye { width:180px; } .tv-login__guide h2 { font-size:30px; } .tv-login__topics { grid-template-columns:repeat(3,minmax(0,1fr)); } .tv-login__topics button { font-size:12px; } .tv-login__scope { font-size:12px; } }
        @media(prefers-reduced-motion:reduce) { .tv-login *, .tv-login *::before { animation:none!important; transition:none!important; } .tv-login__topics button:hover, .tv-login .tv-btn-primary:hover { transform:none; } }
      `}</style>

      <header className="tv-login__header">
        <span className="tv-login__brand">
          TV<span style={{ color: "#0057D9" }}>+</span>A OS
        </span>
        <Link href="/" className="tv-login__replay">
          <span className="material-symbols-outlined" aria-hidden="true">play_circle</span>
          Revoir l’introduction
        </Link>
      </header>

      <main className="tv-login__layout">
        <section className="tv-login__signin" aria-labelledby="login-title">
          <h1 id="login-title">Connexion</h1>
          <p className="tv-login__lead">Retrouvez votre équipe et votre espace métier.</p>

          {error && (
            <div className="tv-alert tv-alert-error mb-4" role="alert">
              <span className="material-symbols-outlined text-[18px] leading-none">error</span>
              <div>{error}</div>
            </div>
          )}

          <form onSubmit={submit} noValidate>
            <div className="mb-3">
              <label htmlFor="email" className="tv-label">Adresse e-mail</label>
              <div className="tv-field">
                <span className="tv-field-icon">
                  <span className="material-symbols-outlined text-[19px]">mail</span>
                </span>
                <input
                  id="email" name="email" type="email" value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email" required autoFocus
                  placeholder="exemple@tvplusafrique.com"
                  aria-invalid={error ? "true" : "false"}
                />
              </div>
            </div>

            <div className="mb-4">
              <label htmlFor="password" className="tv-label">Mot de passe</label>
              <div className="tv-field">
                <span className="tv-field-icon">
                  <span className="material-symbols-outlined text-[19px]">lock</span>
                </span>
                <input
                  id="password" name="password" type={showPassword ? "text" : "password"} required
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="tv-field-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  <span className="material-symbols-outlined text-[19px]">
                    {showPassword ? "visibility_off" : "visibility"}
                  </span>
                </button>
              </div>
            </div>

            <div className="tv-form-options">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  id="remember" name="remember" type="checkbox"
                  className="tv-check"
                />
                <span className="text-xs text-[#e9f3ff]">Se souvenir de moi</span>
              </label>
              <Link href="/" className="tv-link text-xs">
                Mot de passe oublié ?
              </Link>
            </div>

            <button
              type="submit"
              className="tv-btn-primary"
              disabled={pending || !supabase}
            >
              Se connecter <span className="material-symbols-outlined text-[18px] align-middle">arrow_forward</span>
            </button>
          </form>

          <p className="tv-help mt-4 mb-0">
            Besoin d’un accès ? Contactez votre administrateur.
          </p>

          <details className="tv-login__first">
            <summary>Première connexion ?</summary>
            <ol>
              <li>Utilisez l’adresse e-mail associée à votre compte.</li>
              <li>Changez le mot de passe initial si la plateforme vous le demande.</li>
              <li>Choisissez votre vue métier et retrouvez vos priorités.</li>
            </ol>
          </details>
        </section>

        <section className="tv-login__guide" aria-labelledby="guide-title">
          <div className="tv-login__eye">
            <AnimatedTvEye compact />
          </div>
          <h2 id="guide-title">Du sujet à l’antenne,<br />avancez ensemble.</h2>
          <p className="tv-login__guide-intro">Découvrez les espaces de TV+A OS.<br />Chaque fonction retrouve ses outils et ses priorités.</p>

          <div className="tv-login__topics" role="tablist" aria-label="Découvrir les fonctionnalités">
            {guides.map((g) => (
              <button
                type="button"
                key={g.key}
                id={`guide-tab-${g.key}`}
                role="tab"
                aria-selected={activePanel === g.key}
                aria-controls={`guide-panel-${g.key}`}
                tabIndex={activePanel === g.key ? 0 : -1}
                onClick={() => setActivePanel(g.key)}
              >
                <span className="material-symbols-outlined" aria-hidden="true">{g.icon}</span>
                <span>{g.title}</span>
              </button>
            ))}
          </div>

          {guides.map((g) => (
            <section
              key={g.key}
              id={`guide-panel-${g.key}`}
              className="tv-login__panel"
              role="tabpanel"
              aria-labelledby={`guide-tab-${g.key}`}
              tabIndex={0}
              hidden={activePanel !== g.key}
            >
              <h3>{g.heading}</h3>
              <p>{g.text}</p>
            </section>
          ))}

          <p className="tv-login__scope">
            Les espaces disponibles dépendent des droits de votre compte.
          </p>
        </section>
      </main>

      <footer className="tv-login__footer">Informer. Coordonner. Inspirer.</footer>
    </main>
  );
}
