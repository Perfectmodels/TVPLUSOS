import type { ReactNode } from "react";

export function PageHeader({title,actions,eyebrow,description}:{
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return <header className="feature-heading">
    <div className="feature-copy">
      <div className="feature-area">{eyebrow || "TV+ AOS"}</div>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {actions && <div role="group" aria-label={"Actions · "+title} className="module-tools">{actions}</div>}
  </header>;
}
