"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
  email: string;
  fullName: string;
  status: string;
  permissions: string[];
};

export function WorkspaceShell({ children, email, fullName, status, permissions }: Props) {
  const pathname = usePathname();
  const canSeeEditorial = permissions.some((permission) =>
    ["news.read", "subjects.read", "subjects.create", "subjects.work"].includes(permission),
  );
  const canSeeAdmin = permissions.includes("members.manage") || permissions.includes("settings.manage");
  const links = [
    { href: "/", label: "Vue générale", enabled: true },
    { href: "/veille", label: "Veille éditoriale", enabled: canSeeEditorial },
    { href: "/redaction/sujets", label: "Sujets", enabled: canSeeEditorial },
    { href: "/admin", label: "Administration", enabled: canSeeAdmin },
  ].filter((link) => link.enabled);

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link href="/" className="brand" aria-label="TV+A OS, accueil">
          <div className="brand-mark">TV+</div><div><div className="brand-title">TV+A OS</div><div className="brand-subtitle">Espace de travail</div></div>
        </Link>
        <nav aria-label="Navigation principale">
          <div className="nav-label">Mon espace</div>
          {links.map((link) => <Link key={link.href} className={`nav-item${pathname === link.href ? " active" : ""}`} href={link.href}>{link.label}</Link>)}
        </nav>
        <div className="sidebar-note">Les espaces s’ouvrent lorsqu’ils disposent de données, de droits d’accès et d’une recette validée.</div>
      </aside>
      <div className="main">
        <header className="topbar"><span className="crumb">TV+A OS / {pathname === "/" ? "Vue générale" : pathname.slice(1).replaceAll("/", " / ")}</span><span className="user-chip">{fullName || email}</span></header>
        {status !== "active" && <div className="pending-banner">Votre compte est en attente d’activation par un administrateur.</div>}
        {children}
      </div>
    </div>
  );
}
