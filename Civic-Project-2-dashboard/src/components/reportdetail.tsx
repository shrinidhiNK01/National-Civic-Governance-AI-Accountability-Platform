import { useEffect, useState } from "react";
import {
  Dialog, DialogContent, DialogHeader,
  DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CommentsDialog } from "@/components/CommentsDialog";
import {
  CATEGORY_LABELS, CATEGORY_EMOJIS, STATUS_META, DEPARTMENTS,
  updateReport, uploadResolutionMedia, simulateEfficiencyScore,
  type Report, type ReportStatus, type Department,
} from "@/lib/reports";
import {
  Upload, MapPin, User, Calendar, Loader2, Brain,
  Building2, Send, Star, CheckCircle2, Play, Image,
} from "lucide-react";
import { format } from "date-fns";

export function ReportDetailModal({
  report,
  onClose,
}: {
  report: Report | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<ReportStatus>(report?.status ?? "pending");
  const [notes, setNotes] = useState(report?.resolution_notes ?? "");
  const [uploads, setUploads] = useState<string[]>(report?.resolution_media_urls ?? []);
  const [uploading, setUploading] = useState(false);
  const [selectedDept, setSelectedDept] = useState<Department>(
    (report?.ai_department ?? report?.department ?? "unassigned") as Department
  );
  const [aiEvalRunning, setAiEvalRunning] = useState(false);
  const [aiEvalScore, setAiEvalScore] = useState<number | null>(report?.govt_efficiency_score ?? null);

  useEffect(() => {
    if (!report) return;
    setStatus(report.status);
    setNotes(report.resolution_notes ?? "");
    setUploads(report.resolution_media_urls ?? []);
    setSelectedDept((report.ai_department ?? report.department ?? "unassigned") as Department);
    setAiEvalScore(report.govt_efficiency_score ?? null);
  }, [report?.id]);

  const save = useMutation({
    mutationFn: async () => {
      if (!report) return;
      await updateReport(report.id, {
        status,
        resolution_notes: notes,
        resolution_media_urls: uploads,
        ai_department: selectedDept,
        department: selectedDept,
        ...(status === "resolved" ? { resolution_sent_at: new Date().toISOString() } : {}),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reports"] });
      toast.success("✅ Report updated and sent to citizen!");
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const runAiEvaluation = async () => {
    if (!report) return;
    setAiEvalRunning(true);
    try {
      const res = await fetch(`http://localhost:5000/api/reports/${report.id}/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resolution_notes: notes,
          resolution_media_urls: uploads,
        })
      });
      if (!res.ok) {
        throw new Error("Failed to evaluate. Make sure proof media is uploaded first!");
      }
      const data = await res.json();
      setAiEvalScore(data.score);
      
      // Update local notes with the AI response text
      const aiSnippet = `🤖 AI Verification Report: ${data.evaluation}`;
      setNotes((n) => {
        if (n.includes("AI Verification Report:")) {
          return n.replace(/🤖 AI Verification Report:[\s\S]*/g, aiSnippet);
        }
        return n ? `${n}\n\n${aiSnippet}` : aiSnippet;
      });

      qc.invalidateQueries({ queryKey: ["reports"] });
      
      if (data.score === 0.0) {
        toast.warning("🚨 Fraud Alert: Uploaded verification image is identical to the original!");
      } else {
        toast.success(`🤖 AI Evaluation Complete! Resolution Score: ${data.score.toFixed(1)}%`);
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setAiEvalRunning(false);
    }
  };

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    if (!report) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadResolutionMedia(report.id, file);
      setUploads((u) => [...u, url]);
      toast.success("📎 Resolution media uploaded!");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  const open = !!report;
  const effColor = aiEvalScore == null ? "text-muted-foreground"
    : aiEvalScore >= 70 ? "text-green-400"
    : aiEvalScore >= 50 ? "text-yellow-400"
    : "text-red-400";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[94vh] max-w-5xl overflow-y-auto border-border/60 bg-card/95 backdrop-blur">
        {report && (
          <>
            <DialogHeader>
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                <span>#{report.id.slice(0, 8)}</span>
                <span>·</span>
                <span>{CATEGORY_EMOJIS[report.category] ?? "📍"} {CATEGORY_LABELS[report.category] ?? report.category}</span>
                <span>·</span>
                <span
                  className="inline-flex items-center gap-1"
                  style={{ color: STATUS_META[report.status].color }}
                >
                  <span className="size-1.5 rounded-full" style={{ background: STATUS_META[report.status].color }} />
                  {STATUS_META[report.status].label}
                </span>
                {aiEvalScore != null && (
                  <>
                    <span>·</span>
                    <span className={`flex items-center gap-1 ${effColor}`}>
                      <Star className="size-3" />
                      Efficiency: {aiEvalScore.toFixed(1)}%
                    </span>
                  </>
                )}
              </div>
              <DialogTitle className="text-xl">{report.title}</DialogTitle>
              {report.description && (
                <DialogDescription className="text-sm">{report.description}</DialogDescription>
              )}
            </DialogHeader>

            <div className="grid gap-6 md:grid-cols-2">
              {/* Left: Citizen Media + Meta */}
              <div className="space-y-4">
                {/* Citizen Media */}
                <div>
                  <div className="mb-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    Citizen Media (Original)
                  </div>
                  {(report.video_url ?? report.media_url ?? report.image_url) ? (
                    report.video_url ? (
                      <video
                        src={report.video_url}
                        controls
                        className="aspect-video w-full rounded-lg border border-border object-cover"
                      />
                    ) : (
                      <img
                        src={report.media_url ?? report.image_url ?? ""}
                        alt={report.title}
                        className="aspect-video w-full rounded-lg border border-border object-cover"
                      />
                    )
                  ) : (
                    <div className="grid aspect-video w-full place-items-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
                      No media submitted
                    </div>
                  )}
                </div>

                {/* AI Analysis Box */}
                {report.ai_analysis_text && (
                  <div
                    className="rounded-lg p-3 text-sm"
                    style={{ background: "oklch(0.72 0.26 270 / 0.08)", border: "1px solid oklch(0.72 0.26 270 / 0.2)" }}
                  >
                    <div className="mb-1.5 flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                      <Brain className="size-3.5 text-blue-400" />
                      AI Analysis
                    </div>
                    <p className="text-sm text-foreground/80">{report.ai_analysis_text}</p>
                    {report.ai_priority != null && (
                      <div className="mt-1.5 text-xs text-muted-foreground">
                        Priority Level: <span className="font-semibold text-foreground">{report.ai_priority}/5</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Meta info */}
                <div className="rounded-lg border border-border bg-muted/20 p-3 text-xs space-y-2">
                  <Row icon={<User className="h-3 w-3" />} label="Citizen" value={report.profiles?.display_name ?? "Anonymous"} />
                  <Row icon={<MapPin className="h-3 w-3" />} label="Location" value={report.location_label ?? report.address ?? "—"} />
                  <Row icon={<Calendar className="h-3 w-3" />} label="Submitted" value={format(new Date(report.created_at), "PPp")} />
                  {report.resolved_at && (
                    <Row icon={<CheckCircle2 className="h-3 w-3" />} label="Resolved" value={format(new Date(report.resolved_at), "PPp")} />
                  )}
                </div>
              </div>

              {/* Right: Map + Controls */}
              <div className="space-y-4">
                {/* Map */}
                <div>
                  <div className="mb-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    JioTag Location
                  </div>
                  <MiniMap lat={report.latitude} lng={report.longitude} />
                </div>

                {/* Department Assignment */}
                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    <Building2 className="size-3" />
                    Assign to Department (AI Suggested: {report.ai_department ?? "unassigned"})
                  </Label>
                  <Select value={selectedDept} onValueChange={(v) => setSelectedDept(v as Department)}>
                    <SelectTrigger className="border-border/60">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-border/60 bg-popover/95 backdrop-blur">
                      {Object.entries(DEPARTMENTS).map(([key, dept]) => (
                        <SelectItem key={key} value={key}>
                          {dept.emoji} {dept.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Status */}
                <div className="space-y-1.5">
                  <Label className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    Status
                  </Label>
                  <Select value={status} onValueChange={(v) => setStatus(v as ReportStatus)}>
                    <SelectTrigger className="border-border/60">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border-border/60 bg-popover/95 backdrop-blur">
                      <SelectItem value="pending">⏳ Pending</SelectItem>
                      <SelectItem value="in_progress">🔄 In Progress</SelectItem>
                      <SelectItem value="resolved">✅ Resolved</SelectItem>
                      <SelectItem value="rejected">❌ Rejected</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Resolution Notes */}
                <div className="space-y-1.5">
                  <Label className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    Resolution Notes
                  </Label>
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Action taken, crew assigned, materials used, area cleaned…"
                    rows={3}
                    className="resize-none border-border/60 bg-background/50"
                  />
                </div>

                {/* Resolution Proof Upload */}
                <div className="space-y-2">
                  <Label className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    Resolution Proof (Before/After Photos & Videos)
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {uploads.map((u, i) => (
                      <a key={i} href={u} target="_blank" rel="noreferrer" className="group relative block">
                        {u.match(/\.(mp4|mov|webm)/i) ? (
                          <div className="relative">
                            <video src={u} className="aspect-square w-full rounded-lg border border-border object-cover" />
                            <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
                              <Play className="size-6 text-white" />
                            </div>
                          </div>
                        ) : (
                          <div className="relative">
                            <img src={u} className="aspect-square w-full rounded-lg border border-border object-cover" />
                            <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
                              <Image className="size-6 text-white" />
                            </div>
                          </div>
                        )}
                      </a>
                    ))}
                    <label className="grid aspect-square cursor-pointer place-items-center rounded-lg border border-dashed border-border text-xs text-muted-foreground hover:border-primary hover:text-primary transition-colors">
                      {uploading ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <span className="flex flex-col items-center gap-1">
                          <Upload className="h-5 w-5" />
                          Upload
                        </span>
                      )}
                      <input
                        type="file"
                        accept="image/*,video/*"
                        className="hidden"
                        onChange={onFile}
                        disabled={uploading}
                      />
                    </label>
                  </div>
                </div>

                {/* AI Evaluation */}
                {(status === "resolved" || uploads.length > 0) && (
                  <Button
                    variant="outline"
                    className="w-full border-blue-400/30 text-blue-400 hover:bg-blue-400/10"
                    onClick={runAiEvaluation}
                    disabled={aiEvalRunning}
                  >
                    {aiEvalRunning ? (
                      <><Loader2 className="mr-2 size-4 animate-spin" /> AI Evaluating Resolution...</>
                    ) : (
                      <><Brain className="mr-2 size-4" /> Run AI Efficiency Evaluation</>
                    )}
                  </Button>
                )}

                {/* Efficiency result */}
                {aiEvalScore != null && !aiEvalRunning && (
                  <div
                    className={`rounded-lg p-3 text-center ${
                      aiEvalScore >= 70
                        ? "border border-green-400/20 bg-green-400/5"
                        : aiEvalScore >= 50
                        ? "border border-yellow-400/20 bg-yellow-400/5"
                        : "border border-red-400/20 bg-red-400/5"
                    }`}
                  >
                    <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                      AI Efficiency Score
                    </div>
                    <div className={`font-display text-4xl font-bold ${effColor}`}>
                      {aiEvalScore.toFixed(1)}%
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {aiEvalScore >= 70 ? "✅ Government resolved this effectively" :
                       aiEvalScore >= 50 ? "⚠️ Acceptable resolution — could improve" :
                       "❌ Poor resolution — review needed"}
                    </div>
                  </div>
                )}
                {/* Comments Section */}
                <div className="flex justify-between items-center py-2 border-t border-b border-border/50 my-1">
                  <span className="text-xs text-muted-foreground">Citizen-Officer Discussion</span>
                  <CommentsDialog
                    reportId={report.id}
                    commentsCount={report.comments_count ?? 0}
                    currentUserId="government"
                    currentUserName="Gov Official"
                  />
                </div>

                {/* Action buttons */}
                <div className="flex gap-2 pt-1">
                  <Button variant="ghost" onClick={onClose} className="flex-1">
                    Cancel
                  </Button>
                  <Button
                    onClick={() => save.mutate()}
                    disabled={save.isPending}
                    className="flex-1 btn-amber"
                  >
                    {save.isPending ? (
                      <><Loader2 className="mr-2 size-4 animate-spin" /> Saving...</>
                    ) : (
                      <><Send className="mr-2 size-4" /> Save & Send to Citizen</>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2">
      <div className="mt-0.5 text-muted-foreground shrink-0">{icon}</div>
      <div className="flex-1 min-w-0">
        <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">{label}</div>
        <div className="truncate text-foreground">{value}</div>
      </div>
    </div>
  );
}

function MiniMap({ lat, lng }: { lat: number | null; lng: number | null }) {
  if (lat == null || lng == null) {
    return (
      <div className="grid aspect-video w-full place-items-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
        <MapPin className="mb-1 size-5" />
        No JioTag coordinates
      </div>
    );
  }
  const d = 0.005;
  const bbox = `${lng - d},${lat - d},${lng + d},${lat + d}`;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <iframe
        title="Report location"
        src={src}
        className="block aspect-video w-full"
        style={{ filter: "invert(85%) hue-rotate(180deg) saturate(0.8)" }}
      />
      <div className="flex items-center justify-between border-t border-border bg-muted/20 px-3 py-1.5 font-mono text-[10px] text-muted-foreground">
        <span>LAT {lat.toFixed(5)}</span>
        <a
          href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`}
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          Open Map ↗
        </a>
        <span>LNG {lng.toFixed(5)}</span>
      </div>
    </div>
  );
}
