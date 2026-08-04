import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend,
  Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, RadialBar, RadialBarChart,
} from "recharts";
import {
  fetchReports, CATEGORY_LABELS, DEPARTMENTS, STATUS_META,
  simulateEfficiencyScore, type Report, type Department,
} from "@/lib/reports";
import { Loader2, Brain, TrendingUp, TrendingDown, Award, AlertCircle, Clock, CheckCircle2, Star } from "lucide-react";
import { format, subDays, startOfDay } from "date-fns";
import { ThreeDNetwork } from "@/components/ThreeDNetwork";

export const Route = createFileRoute("/analytics")({
  head: () => ({ meta: [{ title: "Analytics · CivicOps" }] }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const { data, isLoading } = useQuery({ queryKey: ["reports"], queryFn: fetchReports });
  const reports = data ?? [];

  const stats = useMemo(() => computeStats(reports), [reports]);

  const overallEfficiency = stats.avgResolutionHours != null
    ? Math.min(100, Math.max(0, 100 - (stats.avgResolutionHours / 72) * 50))
    : 0;

  return (
    <div className="bg-grid min-h-screen">
      {/* Header */}
      <div className="border-b border-border px-6 py-5">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Operations Analytics
        </div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight gradient-text">
          AI Performance Dashboard
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Real-time efficiency metrics across all government departments.
        </p>
      </div>

      {isLoading ? (
        <div className="grid place-items-center py-40">
          <Brain className="size-10 animate-pulse text-primary" />
        </div>
      ) : (
        <div className="space-y-6 p-6">
          {/* Holographic 3D Geospatial Globe */}
          <ThreeDNetwork />

          {/* Government Efficiency Score — Hero */}
          <div
            className="relative overflow-hidden rounded-2xl border border-primary/20 p-6"
            style={{
              background: "linear-gradient(135deg, oklch(0.78 0.18 75 / 0.08), oklch(0.72 0.16 65 / 0.05))",
            }}
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                  Overall Government Efficiency Score
                </div>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="font-display text-6xl font-bold gradient-text">
                    {stats.avgEfficiencyScore.toFixed(1)}
                  </span>
                  <span className="text-2xl text-muted-foreground">/ 100</span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  {stats.avgEfficiencyScore >= 70 ? (
                    <><TrendingUp className="size-4 text-green-400" /><span className="text-sm text-green-400">Good Performance</span></>
                  ) : stats.avgEfficiencyScore >= 50 ? (
                    <><AlertCircle className="size-4 text-yellow-400" /><span className="text-sm text-yellow-400">Needs Improvement</span></>
                  ) : (
                    <><TrendingDown className="size-4 text-red-400" /><span className="text-sm text-red-400">Critical — Underperforming</span></>
                  )}
                </div>
              </div>

              {/* Radial gauge */}
              <div className="relative h-40 w-40">
                <ResponsiveContainer width="100%" height="100%">
                  <RadialBarChart
                    innerRadius="65%"
                    outerRadius="100%"
                    data={[{ value: stats.avgEfficiencyScore, fill: "oklch(0.78 0.18 75)" }]}
                    startAngle={180}
                    endAngle={0}
                  >
                    <RadialBar
                      dataKey="value"
                      background={{ fill: "oklch(1 0 0 / 0.05)" }}
                      cornerRadius={8}
                    />
                  </RadialBarChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex items-center justify-center">
                  <Award className="size-8 text-primary" />
                </div>
              </div>
            </div>

            {/* Efficiency bar */}
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                <span>0%</span>
                <span>50%</span>
                <span>100%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="eff-bar h-full rounded-full transition-all duration-1000"
                  style={{
                    width: `${stats.avgEfficiencyScore}%`,
                    background: stats.avgEfficiencyScore >= 70
                      ? "linear-gradient(90deg, oklch(0.72 0.2 155), oklch(0.78 0.22 160))"
                      : stats.avgEfficiencyScore >= 50
                      ? "linear-gradient(90deg, oklch(0.78 0.18 75), oklch(0.82 0.2 80))"
                      : "linear-gradient(90deg, oklch(0.65 0.22 27), oklch(0.7 0.24 30))",
                  }}
                />
              </div>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Total Reports" value={reports.length} icon={<Brain className="size-5" />} />
            <KpiCard
              label="Open Issues"
              value={reports.filter((r) => r.status !== "resolved" && r.status !== "rejected").length}
              icon={<AlertCircle className="size-5" />}
              accent="text-yellow-400"
            />
            <KpiCard
              label="Resolved"
              value={reports.filter((r) => r.status === "resolved").length}
              icon={<CheckCircle2 className="size-5" />}
              accent="text-green-400"
            />
            <KpiCard
              label="Avg Resolution"
              value={stats.avgResolutionHours != null ? `${stats.avgResolutionHours.toFixed(1)}h` : "—"}
              icon={<Clock className="size-5" />}
              accent="text-blue-400"
            />
          </div>

          {/* Charts row */}
          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Volume by Category">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={stats.byCategory} margin={{ left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="oklch(1 0 0 / 0.05)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "oklch(0.55 0.02 250)", fontSize: 10 }} />
                  <YAxis tick={{ fill: "oklch(0.55 0.02 250)", fontSize: 10 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {stats.byCategory.map((_, i) => (
                      <Cell key={i} fill={`oklch(0.65 0.22 ${255 - i * 20})`} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Department Efficiency Scores (%)">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={stats.deptEfficiency} margin={{ left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="oklch(1 0 0 / 0.05)" vertical={false} />
                  <XAxis dataKey="dept" tick={{ fill: "oklch(0.55 0.02 250)", fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: "oklch(0.55 0.02 250)", fontSize: 10 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="score" name="Efficiency %" radius={[4, 4, 0, 0]}>
                    {stats.deptEfficiency.map((d, i) => (
                      <Cell
                        key={i}
                        fill={
                          d.score >= 70 ? "oklch(0.72 0.2 155)"
                          : d.score >= 50 ? "oklch(0.78 0.18 75)"
                          : "oklch(0.65 0.22 27)"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Daily Intake (Last 14 Days)">
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={stats.daily} margin={{ left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="oklch(1 0 0 / 0.05)" vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: "oklch(0.55 0.02 250)", fontSize: 10 }} />
                  <YAxis tick={{ fill: "oklch(0.55 0.02 250)", fontSize: 10 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line
                    type="monotone" dataKey="count" name="Reports"
                    stroke="oklch(0.72 0.26 270)" strokeWidth={2.5}
                    dot={{ fill: "oklch(0.72 0.26 270)", r: 3 }}
                    activeDot={{ r: 5, fill: "oklch(0.72 0.26 270)" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Status Distribution">
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie
                    data={stats.statusDist}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={65}
                    outerRadius={100}
                    paddingAngle={3}
                  >
                    {stats.statusDist.map((s, i) => (
                      <Cell key={i} fill={s.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                  <Legend
                    wrapperStyle={{ fontSize: 11, color: "oklch(0.55 0.02 250)" }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Department Leaderboard */}
          <div className="rounded-xl border border-border bg-card/40 p-5">
            <div className="mb-4 flex items-center gap-2">
              <Star className="size-4 text-primary" />
              <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                Department Efficiency Leaderboard
              </span>
            </div>
            <div className="space-y-3">
              {stats.deptEfficiency
                .sort((a, b) => b.score - a.score)
                .map((d, i) => (
                  <div key={d.dept} className="flex items-center gap-3">
                    <span className="font-mono text-sm font-bold text-muted-foreground w-5">
                      #{i + 1}
                    </span>
                    <span className="text-base">{d.emoji}</span>
                    <div className="flex-1">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium">{d.dept}</span>
                        <span className={
                          d.score >= 70 ? "text-green-400 font-bold"
                          : d.score >= 50 ? "text-yellow-400 font-bold"
                          : "text-red-400 font-bold"
                        }>
                          {d.score.toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${d.score}%`,
                            background: d.score >= 70
                              ? "oklch(0.72 0.2 155)"
                              : d.score >= 50
                              ? "oklch(0.78 0.18 75)"
                              : "oklch(0.65 0.22 27)",
                          }}
                        />
                      </div>
                      <div className="mt-0.5 text-[10px] text-muted-foreground">
                        {d.count} reports · {d.resolved} resolved
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({ label, value, icon, accent = "text-primary" }: {
  label: string; value: string | number; icon: React.ReactNode; accent?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card/60 p-4">
      <div className={`mb-3 ${accent}`}>{icon}</div>
      <div className={`font-display text-3xl font-bold ${accent}`}>{value}</div>
      <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card/60 p-4">
      <div className="mb-4 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{title}</div>
      {children}
    </div>
  );
}

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-popover p-3 shadow-lg text-xs">
      {label && <p className="mb-1 font-mono text-muted-foreground">{label}</p>}
      {payload.map((p, i) => (
        <p key={i} className="font-semibold">{p.name}: {p.value}</p>
      ))}
    </div>
  );
}

function computeStats(reports: Report[]) {
  const byCategoryMap = new Map<string, number>();
  const deptMap = new Map<string, { count: number; resolved: number; totalEff: number }>();
  let totalEff = 0;
  let effCount = 0;
  let totalResHours = 0;
  let resolvedCount = 0;

  for (const r of reports) {
    const cat = CATEGORY_LABELS[r.category] ?? r.category;
    byCategoryMap.set(cat, (byCategoryMap.get(cat) ?? 0) + 1);

    const dept = r.ai_department ?? r.department ?? "unassigned";
    if (!deptMap.has(dept)) deptMap.set(dept, { count: 0, resolved: 0, totalEff: 0 });
    const dm = deptMap.get(dept)!;
    dm.count++;

    if (r.status === "resolved") {
      const eff = r.govt_efficiency_score ?? simulateEfficiencyScore(r);
      dm.resolved++;
      dm.totalEff += eff;
      totalEff += eff;
      effCount++;

      if (r.resolved_at) {
        const hours = (new Date(r.resolved_at).getTime() - new Date(r.created_at).getTime()) / 3600000;
        totalResHours += hours;
        resolvedCount++;
      }
    }
  }

  const byCategory = Array.from(byCategoryMap.entries()).map(([name, count]) => ({ name, count }));

  const deptEfficiency = Array.from(deptMap.entries()).map(([dept, data]) => {
    const deptMeta = DEPARTMENTS[dept as Department] ?? DEPARTMENTS.unassigned;
    return {
      dept: deptMeta.label.split(" ")[0],
      emoji: deptMeta.emoji,
      score: data.resolved > 0 ? data.totalEff / data.resolved : 0,
      count: data.count,
      resolved: data.resolved,
    };
  }).filter(d => d.count > 0);

  const today = startOfDay(new Date());
  const daily = Array.from({ length: 14 }, (_, i) => {
    const d = subDays(today, 13 - i);
    const dayStr = format(d, "MMM d");
    const count = reports.filter((r) => startOfDay(new Date(r.created_at)).getTime() === d.getTime()).length;
    return { day: dayStr, count };
  });

  const statusDist = [
    { name: "Pending", value: reports.filter((r) => r.status === "pending").length, color: "oklch(0.78 0.18 75)" },
    { name: "In Progress", value: reports.filter((r) => r.status === "in_progress").length, color: "oklch(0.72 0.18 235)" },
    { name: "Resolved", value: reports.filter((r) => r.status === "resolved").length, color: "oklch(0.72 0.2 155)" },
    { name: "Rejected", value: reports.filter((r) => r.status === "rejected").length, color: "oklch(0.65 0.22 27)" },
  ].filter(s => s.value > 0);

  return {
    byCategory,
    deptEfficiency,
    daily,
    statusDist,
    avgResolutionHours: resolvedCount ? totalResHours / resolvedCount : null,
    avgEfficiencyScore: effCount ? totalEff / effCount : 0,
  };
}
