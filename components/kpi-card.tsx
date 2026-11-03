import { cn } from "@/lib/utils";

export function KpiCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "live" | "rec" | "alerte";
}) {
  const valueColor = {
    default: "text-navy",
    live: "text-live",
    rec: "text-rec",
    alerte: "text-alerte",
  }[tone];

  return (
    <div className="motion-rise-in motion-card rounded-card border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-200 hover:shadow-lg hover:shadow-navy/5">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div className={cn("mt-2 text-3xl font-black tracking-tight", valueColor)}>
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}
