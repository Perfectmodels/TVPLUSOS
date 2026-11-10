import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  mobileHidden = false,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  /** Hide the secondary page banner on mobile (dashboard already has a main navigation header). */
  mobileHidden?: boolean;
}) {
  return (
    <header className={`${mobileHidden ? "hidden md:flex" : "flex"} mobile-page-header motion-fade-in relative z-10 flex-wrap items-center justify-between gap-3 px-4 py-3 md:sticky md:top-0 md:gap-4 md:border-b md:border-slate-200/80 md:bg-white/95 md:px-8 md:py-5 md:shadow-sm md:shadow-slate-200/30 md:backdrop-blur-xl`}>
      <div className="min-w-0">
        {eyebrow && (
          <div className="hidden text-[11px] font-semibold uppercase tracking-widest text-slate-500 md:block">
            {eyebrow}
          </div>
        )}
        <h1 className="text-xl font-black tracking-tight text-navy md:text-3xl">{title}</h1>
        {description && <p className="mt-1 hidden max-w-3xl text-sm text-slate-500 md:block">{description}</p>}
      </div>
      {actions && <div className="mobile-page-header__actions flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
