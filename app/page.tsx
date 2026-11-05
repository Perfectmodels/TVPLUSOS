import Image from "next/image";
import Link from "next/link";

const spaces = [
  { title: "Veille & rédaction", text: "Sources, vérification, conférences et décisions éditoriales." },
  { title: "Production & antenne", text: "Sujets, scripts, invités, conducteurs et suivi du direct." },
  { title: "Digital & archives", text: "Déclinaisons par plateforme, publications, médias et mémoire éditoriale." },
  { title: "Pilotage & équipes", text: "Activité, notifications, incidents, accès et présence." },
];

const features = [
  {
    title: "Un cycle éditorial continu",
    text: "De la veille et la vérification des sources à la production, la diffusion et l’archivage des contenus.",
  },
  {
    title: "Des espaces par métier",
    text: "Des outils adaptés aux responsabilités des équipes éditoriales, de production, d’antenne et du numérique.",
  },
  {
    title: "Une information traçable",
    text: "Sources, décisions, validations et modifications doivent rester reliées et attribuées à leurs responsables.",
  },
  {
    title: "Une continuité entre terrain et antenne",
    text: "Préparer, transmettre et suivre les contenus depuis le mobile comme depuis le poste de rédaction ou de régie.",
  },
];

const workflow = ["Veille", "Vérification", "Décision", "Production", "Diffusion", "Archives"];

export default function HomePage() {
  return (
    <main className="relative isolate min-h-screen w-full overflow-hidden bg-slate-950 text-white">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_top,_rgba(37,99,235,0.35),transparent_45%),radial-gradient(circle_at_bottom_right,_rgba(16,185,129,0.18),transparent_25%)]" />
      <div aria-hidden="true" className="motion-glow pointer-events-none absolute -right-32 top-28 -z-10 h-96 w-96 rounded-full bg-blue-500/20 blur-3xl" />

      <header className="motion-fade-in mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Image src="/logo-tvplus.png" alt="TV+ Afrique" width={52} height={54} priority className="h-11 w-11 object-contain sm:h-12 sm:w-12" />
          <div className="min-w-0">
            <div className="text-lg font-black tracking-tight">TV+A OS</div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400">Groupe TV+ Afrique</div>
          </div>
        </div>
        <nav className="hidden items-center gap-6 text-sm text-slate-300 md:flex">
          <Link href="#espaces" className="motion-control hover:text-white">Espaces</Link>
          <Link href="#fonctionnalites" className="motion-control hover:text-white">Vision</Link>
          <Link href="#cycle-editorial" className="motion-control hover:text-white">Cycle éditorial</Link>
          <Link href="/login" className="motion-control hover:text-white">Connexion</Link>
        </nav>
        <Link href="/login" className="motion-control inline-flex min-h-11 items-center justify-center rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">
          Accéder au portail
        </Link>
      </header>

      <section className="mx-auto grid w-full max-w-6xl gap-9 px-4 pb-14 pt-8 sm:gap-10 sm:px-6 sm:pb-16 sm:pt-10 lg:grid-cols-[1.1fr_0.9fr] lg:px-8 lg:pb-24 lg:pt-16">
        <div className="motion-rise-in min-w-0">
          <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-200 sm:text-[11px] sm:tracking-[0.2em]">
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" /> Environnement de travail média
          </div>
          <h1 className="mt-6 max-w-xl text-[clamp(2.25rem,8vw,3.75rem)] font-black leading-[1.05] tracking-tight text-white">
            De la veille à l’antenne, <span className="text-blue-300">un même espace de travail.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:mt-6 sm:text-lg sm:leading-8">
            TV+A OS relie progressivement les équipes, les contenus et les opérations de TV+ Afrique : de la détection d’une information à sa préparation, sa diffusion, ses déclinaisons numériques et son archivage.
          </p>
          <div className="mt-7 flex flex-col gap-3 min-[420px]:flex-row sm:mt-8 sm:gap-4">
            <Link href="/login" className="motion-control inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-blue-500 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:-translate-y-0.5 hover:bg-blue-400 min-[420px]:w-auto">Se connecter</Link>
            <Link href="#espaces" className="motion-control inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/10 min-[420px]:w-auto">Découvrir les espaces</Link>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 text-xs text-slate-300 sm:mt-10 sm:gap-6 sm:text-sm">
            <div className="flex items-center gap-2"><span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />Continuité éditoriale</div>
            <div className="flex items-center gap-2"><span className="inline-flex h-2.5 w-2.5 rounded-full bg-blue-400" />Conçu mobile et desktop</div>
          </div>
        </div>

        <div className="motion-rise-in motion-delay-2 min-w-0">
          <div className="rounded-[24px] border border-white/10 bg-white/5 p-2.5 shadow-2xl shadow-blue-900/20 backdrop-blur-sm sm:rounded-[32px] sm:p-4">
            <div className="rounded-[20px] border border-slate-200/10 bg-slate-900/80 p-3.5 sm:rounded-[28px] sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 pb-4">
                <div>
                  <div className="text-[10px] uppercase tracking-[0.22em] text-slate-400">Architecture fonctionnelle</div>
                  <div className="mt-2 text-xl font-black text-white sm:text-2xl">Les espaces TV+A OS</div>
                </div>
                <div className="rounded-full bg-blue-500/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-200">Vision cible</div>
              </div>
              <div id="espaces" className="mt-4 grid grid-cols-1 gap-2.5 sm:mt-5 sm:grid-cols-2 sm:gap-3">
                {spaces.map((space, index) => (
                  <div key={space.title} className="motion-card min-w-0 rounded-xl border border-white/10 bg-white/5 p-3 sm:rounded-2xl sm:p-4 hover:border-white/20 hover:bg-white/[0.08]">
                    <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-300">0{index + 1}</div>
                    <div className="mt-2 text-sm font-bold text-white sm:text-base">{space.title}</div>
                    <p className="mt-1 text-xs leading-5 text-slate-400">{space.text}</p>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs leading-5 text-slate-400">Les espaces partagent un même référentiel de sujets, de personnes, de médias et d’historique.</p>
              <div id="cycle-editorial" className="mt-5 space-y-2">
                {workflow.map((step, index) => (
                  <div key={step} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-400/15 text-[10px] font-bold text-blue-200">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span className="text-sm font-semibold text-slate-200">{step}</span>
                    {index < workflow.length - 1 && <span className="ml-auto text-xs text-slate-500">→</span>}
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs leading-5 text-slate-400">Les espaces partagent un même référentiel de sujets, de personnes, de médias et d’historique.</p>
            </div>
          </div>
        </div>
      </section>

      <section id="fonctionnalites" className="mx-auto w-full max-w-6xl scroll-mt-8 px-4 pb-16 sm:px-6 sm:pb-20 lg:px-8">
        <div className="motion-rise-in mb-7 text-center sm:mb-8">
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-blue-300">La vision TV+A OS</div>
          <h2 className="mt-3 text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl">Un système pensé pour le fonctionnement réel d’un média</h2>
        </div>
        <div className="grid gap-4 sm:gap-5 md:grid-cols-3">
          {features.map((feature) => <div key={feature.title} className="motion-rise-in motion-card rounded-2xl border border-white/10 bg-white/5 p-5 sm:rounded-3xl sm:p-6 hover:border-blue-300/25 hover:bg-white/[0.08] hover:shadow-xl hover:shadow-blue-950/20">
            <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-500/15 text-lg text-blue-200">✦</div>
            <h3 className="text-lg font-bold text-white sm:text-xl">{feature.title}</h3>
            <p className="mt-3 text-sm leading-6 text-slate-300">{feature.text}</p>
          </div>)}
        </div>
        <p className="mt-10 text-center text-xs font-semibold uppercase tracking-[0.24em] text-slate-500">La seule limite, c’est votre esprit.</p>
      </section>
    </main>
  );
}
