import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { fetchReports, STATUS_META, CATEGORY_EMOJIS, DEPARTMENTS, type Report, type Department } from "@/lib/reports";
import { Loader2, MapPin, AlertCircle, TrendingUp } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { InteractiveMap } from "@/components/InteractiveMap";

export const Route = createFileRoute("/map")({
  head: () => ({ meta: [{ title: "Heatmap · CivicOps" }] }),
  component: MapPage,
});

function MapPage() {
  const { data, isLoading } = useQuery({ queryKey: ["reports"], queryFn: fetchReports });
  const reports = data ?? [];

  const withCoords = reports.filter((r) => r.latitude != null && r.longitude != null);

  const centerLat = withCoords.length > 0
    ? withCoords.reduce((s, r) => s + (r.latitude ?? 0), 0) / withCoords.length
    : 20.5937;
  const centerLng = withCoords.length > 0
    ? withCoords.reduce((s, r) => s + (r.longitude ?? 0), 0) / withCoords.length
    : 78.9629;

  // Group by department
  const byDept = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of reports) {
      const dept = r.ai_department ?? r.department ?? "unassigned";
      map.set(dept, (map.get(dept) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([dept, count]) => ({
        dept,
        count,
        meta: DEPARTMENTS[dept as Department] ?? DEPARTMENTS.unassigned,
      }));
  }, [reports]);

  return (
    <div className="bg-grid min-h-screen">
      <div className="border-b border-border px-6 py-5">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Geographic Intelligence
        </div>
        <h1 className="mt-1 text-2xl font-bold gradient-text">Issue Heatmap</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {withCoords.length} geo-tagged incidents across {byDept.length} departments
        </p>
      </div>

      {isLoading ? (
        <div className="grid place-items-center py-40">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid gap-6 p-6 lg:grid-cols-3">
          {/* Map */}
          <div className="lg:col-span-2">
            <div className="overflow-hidden rounded-xl border border-border">
              <div className="h-[520px] w-full relative overflow-hidden">
                <InteractiveMap reports={reports} />
              </div>
            </div>

            {/* Report list with map */}
            <div className="mt-4 space-y-2">
              {withCoords.slice(0, 10).map((r) => (
                <MapReportRow key={r.id} report={r} />
              ))}
            </div>
          </div>

          {/* Sidebar: Department breakdown */}
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-card/40 p-4">
              <div className="mb-3 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                Department Incident Load
              </div>
              <div className="space-y-3">
                {byDept.map(({ dept, count, meta }) => (
                  <div key={dept} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5">
                        <span>{meta.emoji}</span>
                        <span className="font-medium">{meta.label.split(" ")[0]}</span>
                      </span>
                      <span className="font-mono font-bold text-primary">{count}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, (count / reports.length) * 100)}%`,
                          background: "linear-gradient(90deg, oklch(0.78 0.18 75), oklch(0.72 0.16 65))",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* High priority */}
            <div className="rounded-xl border border-border bg-card/40 p-4">
              <div className="mb-3 font-mono text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                <AlertCircle className="size-3 text-red-400" />
                Critical / High Priority
              </div>
              <div className="space-y-2">
                {reports
                  .filter((r) => (r.ai_priority ?? 3) <= 2 && r.status !== "resolved")
                  .slice(0, 5)
                  .map((r) => (
                    <div key={r.id} className="rounded-lg border border-border/50 bg-background/30 p-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span>{CATEGORY_EMOJIS[r.category] ?? "📍"}</span>
                        <span className="font-medium line-clamp-1 flex-1">{r.title}</span>
                        <span className="text-red-400 font-bold shrink-0">
                          P{r.ai_priority ?? 3}
                        </span>
                      </div>
                    </div>
                  ))}
                {reports.filter((r) => (r.ai_priority ?? 3) <= 2 && r.status !== "resolved").length === 0 && (
                  <div className="flex items-center gap-2 text-xs text-green-400">
                    <TrendingUp className="size-3.5" />
                    No critical incidents pending!
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MapReportRow({ report }: { report: Report }) {
  const dept = report.ai_department ?? report.department ?? "unassigned";
  const deptMeta = DEPARTMENTS[dept as Department] ?? DEPARTMENTS.unassigned;
  const status = STATUS_META[report.status];

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border/50 bg-card/40 px-3 py-2 text-xs">
      <span className="text-lg">{CATEGORY_EMOJIS[report.category] ?? "📍"}</span>
      <div className="flex-1 min-w-0">
        <p className="font-medium truncate">{report.title}</p>
        <div className="flex items-center gap-2 mt-0.5 text-muted-foreground">
          <MapPin className="size-2.5" />
          <span>{report.latitude?.toFixed(4)}, {report.longitude?.toFixed(4)}</span>
        </div>
      </div>
      <div className="flex flex-col items-end gap-1 shrink-0">
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${deptMeta.color}`}>
          {deptMeta.emoji}
        </span>
        <span style={{ color: status.color }} className="text-[10px]">
          {status.label}
        </span>
      </div>
    </div>
  );
}
