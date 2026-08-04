import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { z } from "zod";
import {
  fetchReports, STATUS_META, DEPARTMENTS, CATEGORY_EMOJIS,
  type Report, type ReportStatus, type Department, updateReport, simulateEfficiencyScore,
} from "@/lib/reports";
import { ReportDetailModal } from "@/components/reportdetail";
import {
  Loader2, Brain, Filter, BarChart3, MapPin, Clock, AlertCircle,
  Building2, ChevronDown, Zap, Star, TrendingUp,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { FuturisticGlobe } from "@/components/FuturisticGlobe";

const queueSearchSchema = z.object({
  dept: z.string().optional(),
});

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => queueSearchSchema.parse(search),
  head: () => ({ meta: [{ title: "Queue · CivicOps" }] }),
  component: QueuePage,
});

const COLUMNS: ReportStatus[] = ["pending", "in_progress", "resolved"];

const PRIORITY_LABEL = ["", "🔴 Critical", "🟠 High", "🟡 Medium", "🟢 Low", "⚪ Minimal"];
const PRIORITY_COLOR = ["", "text-red-400", "text-orange-400", "text-yellow-400", "text-green-400", "text-muted-foreground"];

function QueuePage() {
  const { data, isLoading } = useQuery({ queryKey: ["reports"], queryFn: fetchReports });
  const [open, setOpen] = useState<Report | null>(null);
  const { dept } = Route.useSearch();
  const filterDept = dept || "all";
  const navigate = useNavigate({ from: "/" });
  const [showFilter, setShowFilter] = useState(false);
  const qc = useQueryClient();

  const reassign = useMutation({
    mutationFn: ({ id, dept }: { id: string; dept: Department }) =>
      updateReport(id, { ai_department: dept, department: dept }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reports"] }),
  });

  const reports = data ?? [];
  const filtered = filterDept === "all" ? reports : reports.filter((r) => (r.ai_department ?? r.department) === filterDept);

  const byStatus = useMemo(() => {
    const map: Record<ReportStatus, Report[]> = { pending: [], in_progress: [], resolved: [], rejected: [] };
    filtered.forEach((r) => map[r.status]?.push(r));
    return map;
  }, [filtered]);

  // AI Stats
  const totalReports = reports.length;
  const pending = reports.filter((r) => r.status === "pending").length;
  const inProgress = reports.filter((r) => r.status === "in_progress").length;
  const resolved = reports.filter((r) => r.status === "resolved").length;
  const avgEff = resolved > 0
    ? reports.filter(r => r.status === "resolved")
        .reduce((s, r) => s + (r.govt_efficiency_score ?? simulateEfficiencyScore(r)), 0) / resolved
    : 0;

  return (
    <div className="bg-grid min-h-screen relative overflow-x-hidden">
      <FuturisticGlobe />
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              CivicOps Command Center
            </div>
            <h1 className="mt-0.5 text-2xl font-bold gradient-text">Incident Queue</h1>
          </div>
          <div className="flex items-center gap-3">
            {/* Live indicator */}
            <span className="flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs">
              <span className="pulse-dot size-2 rounded-full bg-primary" />
              Live
            </span>
            <button
              onClick={() => setShowFilter(!showFilter)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                filterDept !== "all" ? "border-primary/50 bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              <Filter className="size-3.5" />
              Filter
              <ChevronDown className={`size-3 transition-transform ${showFilter ? "rotate-180" : ""}`} />
            </button>
          </div>
        </div>

        {/* KPI strip */}
        <div className="grid grid-cols-4 divide-x divide-border border-t border-border">
          <KpiStrip label="Total" value={totalReports} icon={<BarChart3 className="size-3.5" />} />
          <KpiStrip label="Pending" value={pending} icon={<Clock className="size-3.5" />} accent="text-primary" />
          <KpiStrip label="In Progress" value={inProgress} icon={<Zap className="size-3.5" />} accent="text-blue-400" />
          <KpiStrip label="Efficiency" value={`${avgEff.toFixed(0)}%`} icon={<Star className="size-3.5" />} accent={avgEff >= 70 ? "text-green-400" : "text-yellow-400"} />
        </div>

        {/* Department filter */}
        {showFilter && (
          <div className="border-t border-border bg-background/90 px-6 py-3">
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => navigate({ search: { dept: undefined } })}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-all ${
                  filterDept === "all" ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                All Departments
              </button>
              {Object.entries(DEPARTMENTS).filter(([k]) => k !== "unassigned").map(([key, dept]) => (
                <button
                  key={key}
                  onClick={() => navigate({ search: { dept: key } })}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-all ${
                    filterDept === key ? `${dept.color}` : "border border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {dept.emoji} {dept.label.split(" ")[0]}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {isLoading ? (
        <div className="grid place-items-center py-40">
          <div className="flex flex-col items-center gap-4">
            <Brain className="size-10 animate-pulse text-primary" />
            <p className="text-sm text-muted-foreground">AI loading civic reports...</p>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 p-6 md:grid-cols-3">
          {COLUMNS.map((status) => {
            const meta = STATUS_META[status];
            const items = byStatus[status];
            return (
              <div key={status} className="kanban-col flex flex-col rounded-xl border border-border bg-card/40">
                {/* Column header */}
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="size-2.5 rounded-full"
                      style={{ background: meta.color, boxShadow: `0 0 8px ${meta.color}` }}
                    />
                    <span className="font-display text-sm font-semibold">{meta.label}</span>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {items.length.toString().padStart(2, "0")}
                  </span>
                </div>

                <div className="flex flex-col gap-3 p-3">
                  {items.length === 0 && (
                    <div className="py-10 text-center text-xs text-muted-foreground">
                      No reports
                    </div>
                  )}
                  {items.map((r) => (
                    <KanbanCard
                      key={r.id}
                      report={r}
                      onClick={() => setOpen(r)}
                      onReassign={(dept) => reassign.mutate({ id: r.id, dept })}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ReportDetailModal report={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function KpiStrip({
  label, value, icon, accent = "text-foreground",
}: { label: string; value: string | number; icon: React.ReactNode; accent?: string }) {
  return (
    <div className="flex items-center gap-2 px-4 py-2.5">
      <span className="text-muted-foreground">{icon}</span>
      <div>
        <div className={`font-display text-lg font-bold ${accent}`}>{value}</div>
        <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}

function KanbanCard({
  report,
  onClick,
  onReassign,
}: {
  report: Report;
  onClick: () => void;
  onReassign: (dept: Department) => void;
}) {
  const dept = report.ai_department ?? report.department ?? "unassigned";
  const deptMeta = DEPARTMENTS[dept as Department] ?? DEPARTMENTS.unassigned;
  const priority = report.ai_priority ?? 3;
  const mediaUrl = report.video_url ?? report.media_url ?? report.image_url;
  const hasResponse = (report.resolution_media_urls?.length ?? 0) > 0;

  return (
    <article
      className="group cursor-pointer overflow-hidden rounded-lg border border-border bg-card/60 transition-all duration-200 hover:border-primary/30 hover:bg-card animate-slide-in"
      onClick={onClick}
    >
      {/* Media */}
      {mediaUrl && (
        <div className="relative overflow-hidden">
          {report.video_url ? (
            <video src={mediaUrl} className="aspect-video w-full object-cover opacity-70 group-hover:opacity-90 transition-opacity" />
          ) : (
            <img src={mediaUrl} alt={report.title} className="aspect-video w-full object-cover opacity-70 group-hover:opacity-90 transition-opacity" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-card to-transparent" />

          {/* Priority badge */}
          <span className={`absolute top-2 right-2 rounded-full bg-background/80 px-2 py-0.5 text-[10px] font-medium backdrop-blur ${PRIORITY_COLOR[priority]}`}>
            {PRIORITY_LABEL[priority]}
          </span>
        </div>
      )}

      <div className="p-3">
        {/* Category + Dept */}
        <div className="mb-2 flex items-center gap-1.5 flex-wrap">
          <span className="text-base">{CATEGORY_EMOJIS[report.category] ?? "📍"}</span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${deptMeta.color}`}>
            {deptMeta.emoji} {deptMeta.label.split(" ")[0]}
          </span>
          {!mediaUrl && (
            <span className={`ml-auto rounded-full bg-background/80 px-2 py-0.5 text-[10px] font-medium ${PRIORITY_COLOR[priority]}`}>
              {PRIORITY_LABEL[priority]}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="font-display text-sm font-semibold leading-snug line-clamp-2 group-hover:text-primary transition-colors">
          {report.title}
        </h3>

        {/* Meta row */}
        <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <MapPin className="size-2.5" />
            <span className="truncate max-w-[120px]">{report.location_label ?? report.address ?? "No location"}</span>
          </span>
          <span className="flex items-center gap-1">
            <Clock className="size-2.5" />
            {formatDistanceToNow(new Date(report.created_at), { addSuffix: true })}
          </span>
        </div>

        {/* AI Analysis */}
        {report.ai_analysis_text && (
          <div className="mt-2 rounded-md bg-muted/30 px-2 py-1 text-[10px] text-muted-foreground line-clamp-2">
            🤖 {report.ai_analysis_text}
          </div>
        )}

        {/* Resolution indicator */}
        {hasResponse && (
          <div className="mt-2 flex items-center gap-1 text-[10px] text-green-400">
            <TrendingUp className="size-3" />
            Resolution proof uploaded
            {report.govt_efficiency_score != null && (
              <span className="ml-auto font-semibold">{report.govt_efficiency_score.toFixed(0)}%</span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
