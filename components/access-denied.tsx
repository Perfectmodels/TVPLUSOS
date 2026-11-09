import Link from "next/link";

export function AccessDenied() {
  return <section role="alert" className="m-5 rounded-2xl border border-amber-200 bg-white p-6 sm:m-8">
    <p className="text-xs font-bold uppercase tracking-wide text-amber-700">Accès au module</p>
    <h1 className="mt-2 text-xl font-bold text-navy">Cette rubrique n’est pas accessible avec votre fonction actuelle</h1>
    <p className="mt-3 text-sm text-slate-600">Consultez vos outils depuis le tableau de bord. Si cette rubrique fait partie de vos missions, demandez à un administrateur de vérifier vos fonctions métier.</p>
    <Link href="/dashboard" className="mt-5 inline-block rounded-lg bg-navy px-4 py-3 text-sm font-semibold text-white">Ouvrir mon tableau de bord</Link>
  </section>;
}
