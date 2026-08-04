import { MapPin } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { StatusBadge } from "./statusBadge";
import { categoryLabel, type StatusValue } from "@/lib/reports";

export interface ReportRow {
  id: string;
  title: string;
  description: string | null;
  category: string;
  status: StatusValue;
  image_url: string | null;
  location_label: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  profiles?: { display_name: string | null } | null;
}

export function ReportCard({ report }: { report: ReportRow }) {
  const cat = categoryLabel(report.category);
  const loc =
    report.location_label ??
    (report.latitude != null && report.longitude != null
      ? `${report.latitude.toFixed(4)}, ${report.longitude.toFixed(4)}`
      : "Location unknown");

  return (
    <article className="overflow-hidden rounded-2xl border bg-card shadow-[var(--shadow-card)]">
      <header className="flex items-center justify-between px-4 pt-3 pb-2">
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-full bg-accent text-base">
            {cat.emoji}
          </div>
          <div className="text-sm">
            <div className="font-medium leading-tight">{report.profiles?.display_name ?? "Anonymous"}</div>
            <div className="text-xs text-muted-foreground">
              {formatDistanceToNow(new Date(report.created_at), { addSuffix: true })}
            </div>
          </div>
        </div>
        <StatusBadge status={report.status} />
      </header>

      {report.image_url ? (
        <div className="aspect-square w-full overflow-hidden bg-muted">
          <img
            src={report.image_url}
            alt={report.title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        </div>
      ) : (
        <div className="flex aspect-square w-full items-center justify-center bg-gradient-to-br from-accent to-muted text-5xl">
          {cat.emoji}
        </div>
      )}

      <div className="space-y-2 px-4 py-3">
        <h3 className="font-display text-base font-semibold leading-snug">{report.title}</h3>
        {report.description && (
          <p className="text-sm text-muted-foreground line-clamp-3">{report.description}</p>
        )}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="size-3.5" />
          <span className="truncate">{loc}</span>
          <span className="ml-auto rounded-full bg-secondary px-2 py-0.5 text-secondary-foreground">
            {cat.label}
          </span>
        </div>
      </div>
    </article>
  );
}
