"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ROLES } from "@/lib/roles";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Vue d'ensemble" },
  { href: "/equipes", label: "Toutes les équipes" },
  { href: "/pointage", label: "Système de pointage" },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const logout = async () => {
    await supabase?.auth.signOut();
    router.replace("/login");
  };

  const linkClass = (active: boolean) =>
    cn(
      "motion-nav-link block rounded-lg px-3 py-2 text-sm",
      active
        ? "bg-navy-3 font-semibold text-white"
        : "text-slate-300 hover:bg-navy-2 hover:text-white",
    );

  return (
    <aside className="sticky top-0 flex h-screen w-[280px] shrink-0 flex-col overflow-y-auto bg-navy p-5 text-white">
      <div className="mb-8">
        <div className="flex items-center gap-3">
          <Image
            src="/logo-tvplus.png"
            alt="TV+ Afrique"
            width={52}
            height={54}
            priority
            className="h-12 w-12 object-contain"
          />
          <div>
            <div className="text-2xl font-black tracking-tight">TV+ OS</div>
            <div className="mt-1 text-[11px] uppercase tracking-widest text-slate-400">
              Groupe TV+ Afrique
            </div>
          </div>
        </div>
      </div>

      <nav className="space-y-1">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={linkClass(pathname === item.href)}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="mb-2 mt-8 text-[11px] font-semibold uppercase tracking-widest text-slate-400">
        Tableaux par rôle
      </div>
      <nav className="space-y-1">
        {ROLES.map((r) => (
          <Link
            key={r.key}
            href={`/roles/${r.key}`}
            className={linkClass(pathname === `/roles/${r.key}`)}
          >
            {r.label}
          </Link>
        ))}
      </nav>

      {supabase && (
        <button
          onClick={logout}
          className="mt-auto pt-8 text-left text-sm text-slate-400 hover:text-white"
        >
          Se déconnecter
        </button>
      )}
    </aside>
  );
}
