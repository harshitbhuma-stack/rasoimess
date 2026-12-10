const tones: Record<string, string> = {
  Active: "bg-emerald-400/15 text-emerald-200 ring-emerald-300/30",
  Vacation: "bg-sky-400/15 text-sky-100 ring-sky-300/30",
  Paused: "bg-amber-400/15 text-amber-100 ring-amber-300/40",
  "Payment Pending": "bg-orange-400/15 text-orange-100 ring-orange-300/40",
  Inactive: "bg-white/10 text-white/70 ring-white/15",
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ${tones[status] || tones.Inactive}`}>
      {status}
    </span>
  );
}
