import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  sticky = true,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  sticky?: boolean;
}) {
  return (
    <header className={`mobile-page-header motion-fade-in ${sticky ? "sticky top-16 z-20 md:top-0 md:z-10" : "relative"} flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-8 py-5 shadow-sm shadow-slate-200/30 backdrop-blur-xl`}>
      <div className="min-w-0">
        {eyebrow && (
          <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
            {eyebrow}
          </div>
        )}
        <h1 className="text-3xl font-black tracking-tight text-navy">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="mobile-page-header__actions flex min-w-0 items-center gap-2">{actions}</div>}
    </header>
  );
}
