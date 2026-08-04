import { useState, useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  LogOut, Loader2, MapPin, Shield, AlertTriangle,
  CheckCircle2, Clock, BarChart3, Star, Building2, Trash2,
} from "lucide-react";
import { aws } from "@/lib/aws";
import { Button } from "@/components/ui/button";
import { STATUSES, type StatusValue, categoryLabel, departmentLabel } from "@/lib/reports";
import { formatDistanceToNow, format } from "date-fns";
import { toast } from "sonner";
import type { ReportRow } from "./feed";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({ meta: [{ title: "Profile · CivicPulse" }] }),
  component: ProfilePage,
});

function ProfilePage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();

  const [apiKey, setApiKey] = useState("");
  const [savingKey, setSavingKey] = useState(false);

  // Fetch settings on mount
  useEffect(() => {
    fetch("http://localhost:5000/api/settings")
      .then((res) => res.json())
      .then((data) => {
        setApiKey(data.gemini_api_key || "");
      })
      .catch((err) => console.error("Error loading key:", err));
  }, []);

  const saveSettings = async () => {
    setSavingKey(true);
    try {
      const res = await fetch("http://localhost:5000/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gemini_api_key: apiKey }),
      });
      if (!res.ok) throw new Error("Failed to save API key");
      toast.success("🔑 Gemini API Key saved successfully!");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSavingKey(false);
    }
  };

  const { data: profile } = useQuery({
    queryKey: ["profile", user.id],
    queryFn: async () => {
      const { data } = await aws.db.getProfile(user.id);
      return data;
    },
  });

  const { data: reports, isLoading } = useQuery({
    queryKey: ["my-reports", user.id],
    queryFn: async () => {
      const { data, error } = await aws.db.getReports(user.id);
      if (error) throw error;
      
      return (data ?? []) as unknown as ReportRow[];
    },
  });

  const queryClient = useQueryClient();
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await aws.db.deleteReport(id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("🗑️ Report deleted successfully!");
      queryClient.invalidateQueries({ queryKey: ["my-reports", user.id] });
      queryClient.invalidateQueries({ queryKey: ["reports-feed"] });
      queryClient.invalidateQueries({ queryKey: ["reports-map"] });
    },
    onError: (err) => {
      toast.error(err.message);
    }
  });

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this report?")) {
      deleteMutation.mutate(id);
    }
  };

  const signOut = async () => {
    await aws.auth.signOut();
    navigate({ to: "/auth" });
  };

  const counts = (reports ?? []).reduce<Record<string, number>>((acc, r) => {
    acc[r.status] = (acc[r.status] ?? 0) + 1;
    return acc;
  }, {});

  const initials = (profile?.display_name ?? user.email ?? "U").slice(0, 2).toUpperCase();
  const resolvedReports = (reports ?? []).filter((r) => r.status === "resolved");
  const avgEfficiency = resolvedReports.length > 0
    ? resolvedReports.reduce((sum, r) => sum + (r.govt_efficiency_score ?? 0), 0) / resolvedReports.length
    : null;

  const isBanned = profile?.is_banned && profile.ban_until && new Date(profile.ban_until) > new Date();
  const banDaysLeft = isBanned
    ? Math.ceil((new Date(profile!.ban_until!).getTime() - Date.now()) / 86400000)
    : 0;

  return (
    <div className="min-h-screen pb-24">
      {/* Ban Alert */}
      {isBanned && (
        <div className="sticky top-0 z-40 bg-status-rejected/20 border-b border-status-rejected-foreground/30 px-4 py-3 text-center text-sm text-status-rejected-foreground backdrop-blur">
          <AlertTriangle className="mr-2 inline size-4" />
          Account suspended · {banDaysLeft} days remaining · {profile.ban_reason}
        </div>
      )}

      {/* Profile Header */}
      <div
        className="relative overflow-hidden px-5 pb-8 pt-10"
        style={{
          background: "linear-gradient(135deg, oklch(0.65 0.22 255 / 0.2), oklch(0.72 0.26 280 / 0.1))",
          borderBottom: "1px solid oklch(1 0 0 / 0.08)",
        }}
      >
        {/* Background decoration */}
        <div
          className="absolute -top-20 -right-20 size-60 rounded-full opacity-20"
          style={{ background: "radial-gradient(circle, oklch(0.65 0.22 255), transparent)", filter: "blur(30px)" }}
        />

        <div className="relative flex items-start justify-between">
          <div className="flex items-center gap-4">
            {/* Avatar */}
            <div
              className="flex size-20 items-center justify-center rounded-3xl font-display text-2xl font-bold text-white shadow-lg"
              style={{
                background: isBanned
                  ? "linear-gradient(135deg, oklch(0.65 0.25 27), oklch(0.55 0.22 30))"
                  : "linear-gradient(135deg, oklch(0.65 0.22 255), oklch(0.6 0.2 280))",
                boxShadow: `0 0 30px ${isBanned ? "oklch(0.65 0.25 27 / 0.4)" : "oklch(0.65 0.22 255 / 0.4)"}`,
              }}
            >
              {isBanned ? <Shield className="size-9" /> : initials}
            </div>

            <div>
              <h1 className="font-display text-xl font-bold">
                {profile?.display_name ?? "Citizen"}
              </h1>
              <p className="text-sm text-muted-foreground">{user.email}</p>
              {profile?.area && (
                <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="size-3" />
                  <span>{profile.area}</span>
                </div>
              )}
              {isBanned && (
                <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-status-rejected/20 px-2 py-0.5 text-[10px] text-status-rejected-foreground">
                  <Shield className="size-3" /> Suspended · {banDaysLeft}d left
                </span>
              )}
            </div>
          </div>

          <Button
            size="icon"
            variant="ghost"
            onClick={signOut}
            className="rounded-xl text-muted-foreground hover:bg-white/10"
          >
            <LogOut className="size-5" />
          </Button>
        </div>

        {/* Stats grid */}
        <div className="mt-6 grid grid-cols-4 gap-2 rounded-2xl bg-white/5 p-3 backdrop-blur">
          {(Object.keys(STATUSES) as StatusValue[]).map((s) => (
            <div key={s} className="text-center">
              <div className="font-display text-xl font-bold">{counts[s] ?? 0}</div>
              <div className="text-[9px] uppercase tracking-wide text-muted-foreground">
                {STATUSES[s].label}
              </div>
            </div>
          ))}
        </div>

        {/* Efficiency card */}
        {avgEfficiency != null && (
          <div
            className="mt-3 flex items-center gap-3 rounded-2xl p-3"
            style={{ background: "oklch(0.72 0.2 155 / 0.1)", border: "1px solid oklch(0.72 0.2 155 / 0.3)" }}
          >
            <div className="flex size-10 items-center justify-center rounded-xl bg-status-resolved/20">
              <Star className="size-5 text-status-resolved-foreground" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Avg Govt Efficiency on your reports</p>
              <p className="font-display text-lg font-bold text-status-resolved-foreground">
                {avgEfficiency.toFixed(1)}%
              </p>
            </div>
          </div>
        )}
      </div>

      {/* AI Configuration Section */}
      <section className="mx-4 mt-6 p-4 rounded-2xl border border-border/50 bg-white/5 backdrop-blur-sm">
        <div className="flex items-center gap-2 mb-2">
          <Shield className="size-4 text-primary" />
          <h2 className="font-display text-sm font-bold text-foreground">AI Guardrail Configuration</h2>
        </div>
        <p className="text-[10px] text-muted-foreground mb-3 leading-relaxed">
          Input your Google Gemini API key. This empowers real-time multimodal guardrails that auto-classify issues, route tickets to specific departments, and discard unrelated content automatically.
        </p>
        <div className="flex gap-2">
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Enter Gemini API Key (AIzaSy...)"
            className="flex-1 rounded-xl border border-border/50 bg-black/40 px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <Button
            size="sm"
            onClick={saveSettings}
            disabled={savingKey}
            className="rounded-xl px-4 text-xs font-semibold"
          >
            {savingKey ? <Loader2 className="size-3 animate-spin" /> : "Save"}
          </Button>
        </div>
      </section>

      {/* Reports Section */}
      <section className="px-4 py-5">
        <h2 className="mb-4 px-1 font-display text-lg font-bold">My Reports</h2>

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="size-7 animate-spin text-primary" />
          </div>
        ) : !reports || reports.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border/50 bg-card/30 p-10 text-center">
            <div className="mb-3 text-4xl">📍</div>
            <p className="font-display text-base font-semibold">No reports yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Your civic reports will appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <ProfileReportCard
                key={r.id}
                report={r}
                onDelete={handleDelete}
                isDeleting={deleteMutation.isPending && deleteMutation.variables === r.id}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ProfileReportCard({
  report,
  onDelete,
  isDeleting,
}: {
  report: ReportRow;
  onDelete: (id: string) => void;
  isDeleting: boolean;
}) {
  const cat = categoryLabel(report.category);
  const dept = departmentLabel(report.ai_department ?? "unassigned");
  const mediaUrl = report.video_url ?? report.media_url ?? report.image_url;
  const statusCfg = STATUSES[report.status];

  const hasResponse = report.status === "resolved" && (
    report.resolution_notes || (report.resolution_media_urls?.length ?? 0) > 0
  );

  return (
    <article className="overflow-hidden rounded-2xl border border-border/50 glass-strong">
      {/* Media thumbnail */}
      {mediaUrl && (
        <div className="aspect-video w-full overflow-hidden relative">
          {report.video_url ? (
            <video src={mediaUrl} className="h-full w-full object-cover" />
          ) : (
            <img src={mediaUrl} alt={report.title} loading="lazy" className="h-full w-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        </div>
      )}

      <div className="p-4">
        {/* Header row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{cat.emoji}</span>
            <div>
              <h3 className="font-display text-sm font-semibold leading-tight">{report.title}</h3>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${statusCfg.className}`}>
                  {statusCfg.label}
                </span>
                {report.ai_department && (
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${dept.color}`}>
                    <Building2 className="size-2.5" /> {dept.label.split(" ")[0]}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="text-right text-[10px] text-muted-foreground shrink-0 flex flex-col items-end">
            <div className="flex items-center gap-1 justify-end">
              <Clock className="size-3" />
              {formatDistanceToNow(new Date(report.created_at), { addSuffix: true })}
            </div>
            {report.govt_efficiency_score != null && (
              <div className="mt-1 flex items-center gap-1 text-status-resolved-foreground font-semibold justify-end">
                <BarChart3 className="size-3" />
                {report.govt_efficiency_score.toFixed(0)}% efficient
              </div>
            )}
            <button
              onClick={() => onDelete(report.id)}
              disabled={isDeleting}
              className="mt-2 flex items-center gap-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 active:scale-95 transition-all text-red-400 px-2 py-1 text-[10px] font-semibold disabled:opacity-50"
              title="Delete Report"
            >
              {isDeleting ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Trash2 className="size-3" />
              )}
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Description */}
        {report.description && (
          <p className="mt-2 text-xs text-muted-foreground line-clamp-2">{report.description}</p>
        )}

        {/* AI Analysis */}
        {report.ai_analysis_text && (
          <div className="mt-2 text-[10px] text-muted-foreground bg-white/5 rounded-xl px-3 py-1.5">
            🤖 {report.ai_analysis_text}
          </div>
        )}

        {/* Government Response */}
        {hasResponse && (
          <div className="mt-3 rounded-xl border border-status-resolved-foreground/20 bg-status-resolved/10 p-3">
            <div className="flex items-center gap-2 mb-1.5">
              <CheckCircle2 className="size-4 text-status-resolved-foreground" />
              <span className="text-xs font-semibold text-status-resolved-foreground">Government Response</span>
            </div>
            {report.resolution_notes && (
              <p className="text-xs text-muted-foreground">{report.resolution_notes}</p>
            )}
            {(report.resolution_media_urls?.length ?? 0) > 0 && (
              <div className="mt-2 flex gap-2 overflow-x-auto">
                {report.resolution_media_urls!.map((url, i) => (
                  <a key={i} href={url} target="_blank" rel="noreferrer">
                    {url.match(/\.(mp4|mov|webm)/i) ? (
                      <video src={url} className="h-16 w-24 flex-shrink-0 rounded-lg border border-border/50 object-cover" />
                    ) : (
                      <img src={url} className="h-16 w-24 flex-shrink-0 rounded-lg border border-border/50 object-cover" />
                    )}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
