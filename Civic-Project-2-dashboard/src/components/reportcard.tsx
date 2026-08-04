import { CATEGORY_LABELS, STATUS_META, type Report } from "@/lib/reports";
import { Card } from "@/components/ui/card";
import { MapPin, Clock, Heart, MessageCircle } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export function ReportCard({ report, onClick }: { report: Report; onClick: () => void }) {
  const meta = STATUS_META[report.status];
  return (
    <Card
      onClick={onClick}
      className="group cursor-pointer overflow-hidden border-border/60 bg-card p-0 transition-all hover:border-primary/60 hover:shadow-[0_0_0_1px_var(--color-primary)] hover:-translate-y-0.5"
    >
      {report.media_url && (
        <div className="h-32 w-full overflow-hidden">
          <img
            src={report.media_url}
            alt={report.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </div>
      )}
      <div className="space-y-2 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            #{report.id.slice(0, 6)} · {CATEGORY_LABELS[report.category]}
          </span>
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: `var(--color-${meta.token})` }}
          />
        </div>
        <h4 className="text-sm font-medium leading-snug">{report.title}</h4>
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1 truncate">
            <MapPin className="h-3 w-3" />
            <span className="truncate">{report.address ?? "Unknown location"}</span>
          </span>
          <span className="flex items-center gap-1 whitespace-nowrap font-mono">
            <Clock className="h-3 w-3" />
            {formatDistanceToNow(new Date(report.created_at), { addSuffix: false })}
          </span>
        </div>
        <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Heart className="h-3 w-3 text-red-400" />
            {report.likes_count ?? 0}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageCircle className="h-3 w-3 text-blue-400" />
            {report.comments_count ?? 0}
          </span>
        </div>
      </div>
    </Card>
  );
}
