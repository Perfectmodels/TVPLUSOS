import type { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="motion-fade-in sticky top-0 z-10 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-8 py-5 shadow-sm shadow-slate-200/30 backdrop-blur-xl">
      <div>
        {eyebrow && (
          <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
            {eyebrow}
          </div>
        )}
        <h1 className="text-3xl font-black tracking-tight text-navy">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}
