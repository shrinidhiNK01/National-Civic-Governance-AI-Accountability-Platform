import { STATUSES, type StatusValue } from "@/lib/reports";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, className }: { status: StatusValue; className?: string }) {
  const s = STATUSES[status] ?? STATUSES.pending;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        s.className,
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {s.label}
    </span>
  );
}
