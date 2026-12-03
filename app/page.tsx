import Image from "next/image";
import Link from "next/link";
import "./welcome-intro.css";

export default function HomePage() {
  return (
    <section className="tvos-intro" aria-labelledby="tvos-intro-title" aria-describedby="tvos-intro-description">
      <div className="tvos-intro__aurora" aria-hidden="true" />
      <header className="tvos-intro__header">
        <Link href="/" className="tvos-intro__brand" aria-label="TV+ Afrique — accueil">
          <Image src="/logo-tvplus.png" width={52} height={54} alt="TV+ Afrique" priority />
          <span>TV+A OS<span className="tvos-intro__label">TV+ Afrique</span></span>
        </Link>
      </header>
      <div className="tvos-intro__scene">
        <div className="tvos-intro__eye" aria-hidden="true">
          <div className="tvos-regard">
            <div className="tvos-regard-stage">
              <div className="tvos-regard-eye">
                <div className="tvos-regard-layer" />
                <div className="tvos-regard-iris-wrap">
                  <div className="tvos-regard-layer tvos-regard-iris" />
                  <div className="tvos-regard-pupil" />
                </div>
                <div className="tvos-regard-glow" />
                <svg className="tvos-regard-hud" viewBox="0 0 1200 1200" fill="none" stroke="#5cc8ff" focusable="false">
                  <g className="tvos-regard-ring-one" strokeWidth="2" opacity=".8"><circle cx="600" cy="600" r="545" strokeDasharray="2 14" opacity=".6"/><path d="M600 55A545 545 0 0 1 1060 310" strokeWidth="3"/><path d="M140 890A545 545 0 0 1 100 700" strokeWidth="3"/></g>
                  <g className="tvos-regard-ring-two" strokeWidth="2" opacity=".7"><circle cx="600" cy="600" r="575" strokeDasharray="40 8 4 8" opacity=".35"/><path d="M290 1075A560 560 0 0 0 700 1150" strokeWidth="3"/><path d="M1090 330A560 560 0 0 1 1150 520" strokeWidth="3"/></g>
                  <g className="tvos-regard-ring-three" opacity=".5"><circle cx="600" cy="600" r="505" strokeDasharray="1 6"/></g>
                </svg>
                <div className="tvos-regard-scan" />
              </div>
            </div>
          </div>
        </div>
        <div className="tvos-intro__content">
          <h1 id="tvos-intro-title">Bienvenue dans<br/><span className="tvos-intro__luminous">TV+A OS.</span></h1>
          <p id="tvos-intro-description">L’espace partagé de TV+ Afrique,<br/>de la rédaction à l’antenne.</p>
          <div className="tvos-intro__actions">
            <Link href="/login" className="tvos-intro__button tvos-intro__button--primary">Accéder à mon espace <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </div>
      <p className="tvos-intro__signature">Informer. Coordonner. Inspirer.</p>
    </section>
  );
}
