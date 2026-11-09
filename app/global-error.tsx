"use client";

export default function GlobalError({ reset }: { reset: () => void }) {
  return <html lang="fr"><body style={{ margin: 0, padding: "48px 24px", background: "#f5f7fb", color: "#0a1931", fontFamily: "system-ui, sans-serif" }}>
    <main role="alert" style={{ maxWidth: 600, margin: "auto", background: "white", borderRadius: 16, padding: 32 }}>
      <h1>La plateforme n’a pas pu s’afficher</h1>
      <p>Une erreur a interrompu le chargement. Réessayez ou reconnectez-vous à votre espace.</p>
      <button onClick={reset} style={{ padding: "12px 20px", cursor: "pointer" }}>Réessayer</button>{" "}<a href="/login">Revenir à la connexion</a>
    </main>
  </body></html>;
}
