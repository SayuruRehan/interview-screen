"use client";

const styles: Record<string, string> = {
  strong: "bg-emerald-50 text-emerald-700 border border-emerald-200/60 shadow-sm shadow-emerald-500/5",
  maybe: "bg-amber-50 text-amber-700 border border-amber-200/60 shadow-sm shadow-amber-500/5",
  not_a_fit: "bg-rose-50 text-rose-700 border border-rose-200/60 shadow-sm shadow-rose-500/5",
};

const labels: Record<string, string> = {
  strong: "✓ Strong Fit",
  maybe: "Maybe",
  not_a_fit: "Not a Fit",
};

export default function FitBadge({ fit }: { fit: string | null }) {
  if (!fit) return (
    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-50 border border-slate-200 text-slate-400">
      Pending
    </span>
  );
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-extrabold border ${styles[fit] ?? "bg-slate-50 text-slate-600"}`}>
      {labels[fit] ?? fit}
    </span>
  );
}
