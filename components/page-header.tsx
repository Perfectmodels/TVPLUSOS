import type { ReactNode } from "react";

export function PageHeader({title,actions}:{
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return <>
    <h1 className="sr-only">{title}</h1>
    {actions && <div role="group" aria-label={title} className="module-tools">{actions}</div>}
  </>;
}
