import { useState, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Camera, Loader2, MapPin, X, Upload, Video, Sparkles,
  AlertTriangle, CheckCircle2, Ban, Plus, Building2,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { aws } from "@/lib/aws";
import {
  CATEGORIES, type CategoryValue, type DepartmentValue,
  simulateAIModerationCheck, simulateAIDepartmentRouting,
} from "@/lib/reports";

const schema = z.object({
  title: z.string().trim().min(3, "Title is too short").max(120),
  description: z.string().trim().max(1000).optional(),
  category: z.enum(["pothole", "streetlight", "garbage", "graffiti", "water", "tree", "drainage", "road", "encroachment", "other"]),
});

type AICheckState = "idle" | "checking" | "safe" | "unsafe";

export function SubmitReportFab() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<CategoryValue>("pothole");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [isVideo, setIsVideo] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [aiCheck, setAiCheck] = useState<AICheckState>("idle");
  const [aiResult, setAiResult] = useState<{
    isCivic: boolean;
    confidence: number;
    reason: string;
    department?: DepartmentValue;
    priority?: number;
    analysis?: string;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();

  const reset = () => {
    setTitle(""); setDescription(""); setCategory("pothole");
    setFile(null); setPreview(null); setCoords(null);
    setAiCheck("idle"); setAiResult(null); setIsVideo(false);
  };

  const onFile = (f: File | null) => {
    if (!f) return;
    const isVid = f.type.startsWith("video/");
    const isImg = f.type.startsWith("image/");
    if (!isVid && !isImg) { toast.error("Please choose an image or video"); return; }
    if (f.size > 100 * 1024 * 1024) { toast.error("File too large (max 100MB)"); return; }
    setFile(f);
    setIsVideo(isVid);
    setPreview(URL.createObjectURL(f));
  };

  const captureGps = () => {
    if (!("geolocation" in navigator)) { toast.error("Geolocation not supported"); return; }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsLoading(false);
        toast.success("📍 JioTag captured!");
      },
      (err) => { setGpsLoading(false); toast.error(err.message || "Could not get location"); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const runAICheck = async () => {
    if (!title.trim()) { toast.error("Enter a title first"); return; }
    setAiCheck("checking");
    // Simulate AI delay
    await new Promise((r) => setTimeout(r, 1800));
    const moderation = simulateAIModerationCheck(title, description, category);
    if (!moderation.isCivic) {
      setAiCheck("unsafe");
      setAiResult(moderation);
      return;
    }
    const routing = simulateAIDepartmentRouting(category, title, description);
    setAiCheck("safe");
    setAiResult({
      ...moderation,
      department: routing.department,
      priority: routing.priority,
      analysis: routing.analysis,
    });
  };

  const submit = useMutation({
    mutationFn: async () => {
      const parsed = schema.safeParse({ title, description: description || undefined, category });
      if (!parsed.success) throw new Error(parsed.error.issues[0].message);

      const { user } = await aws.auth.getUser();
      if (!user) throw new Error("Not signed in");

      // Check user ban status
      const { data: profile } = await aws.db.getProfile(user.id);

      if (profile?.is_banned && profile.ban_until && new Date(profile.ban_until) > new Date()) {
        const daysLeft = Math.ceil(
          (new Date(profile.ban_until).getTime() - Date.now()) / 86400000
        );
        throw new Error(`🚫 Your account is banned for ${daysLeft} more days.`);
      }

      // Upload media
      let image_url: string | null = null;
      let video_url: string | null = null;

      if (file) {
        const bucket = isVideo ? "report-videos" : "report-images";
        const { url: fileUrl, error: upErr } = await aws.storage.uploadFile(bucket, file);
        if (upErr) throw upErr;
        if (isVideo) video_url = fileUrl;
        else image_url = fileUrl;
      }

      const { error } = await aws.db.createReport({
        user_id: user.id,
        title: parsed.data.title,
        description: parsed.data.description ?? null,
        category: parsed.data.category,
        image_url,
        video_url,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        likes_count: 0,
        comments_count: 0,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("🎉 Report submitted! AI has routed it to the right department.");
      qc.invalidateQueries({ queryKey: ["reports-feed"] });
      qc.invalidateQueries({ queryKey: ["my-reports"] });
      reset();
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <button
          aria-label="New report"
          className="fixed bottom-20 right-5 z-50 flex size-16 items-center justify-center rounded-2xl transition-all duration-300 active:scale-90 hover:scale-105"
          style={{
            background: "linear-gradient(135deg, oklch(0.65 0.22 255), oklch(0.6 0.2 280))",
            boxShadow: "0 0 30px oklch(0.65 0.22 255 / 0.5), 0 8px 32px oklch(0 0 0 / 0.4)",
          }}
        >
          <Plus className="size-8 text-white" strokeWidth={2.5} />
        </button>
      </DialogTrigger>

      <DialogContent className="glass-strong max-h-[92vh] overflow-y-auto border-border/50 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl gradient-text">
            Report a Civic Issue
          </DialogTitle>
          <p className="text-xs text-muted-foreground">
            🤖 AI will analyze your content. Non-civic posts result in a 3-month ban.
          </p>
        </DialogHeader>

        <div className="space-y-5">
          {/* Media dropzone */}
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => onFile(e.target.files?.[0] ?? null)}
            />
            {preview ? (
              <div className="relative overflow-hidden rounded-2xl border border-border/50">
                {isVideo ? (
                  <video src={preview} className="aspect-video w-full object-cover" controls />
                ) : (
                  <img src={preview} alt="" className="aspect-video w-full object-cover" />
                )}
                <button
                  onClick={() => { setFile(null); setPreview(null); setAiCheck("idle"); setAiResult(null); }}
                  className="absolute right-2 top-2 rounded-full bg-background/80 p-1.5 shadow backdrop-blur"
                  aria-label="Remove media"
                >
                  <X className="size-4" />
                </button>
                {isVideo && (
                  <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">
                    <Video className="size-3" /> Video
                  </span>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border/50 bg-muted/20 text-muted-foreground transition-all hover:border-primary hover:text-primary hover:bg-primary/5"
              >
                <div className="flex gap-3">
                  <Camera className="size-7" />
                  <Video className="size-7" />
                  <Upload className="size-7" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium">Photo, Video, or Screenshot</p>
                  <p className="text-xs opacity-60">Max 100MB • Images & Videos</p>
                </div>
              </button>
            )}
          </div>

          {/* Category */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Category</Label>
            <Select value={category} onValueChange={(v) => { setCategory(v as CategoryValue); setAiCheck("idle"); setAiResult(null); }}>
              <SelectTrigger className="glass rounded-xl border-border/50">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="glass-strong border-border/50">
                {CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value} className="rounded-lg">
                    <span className="mr-2">{c.emoji}</span>{c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Title */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Title *</Label>
            <Input
              value={title}
              maxLength={120}
              onChange={(e) => { setTitle(e.target.value); setAiCheck("idle"); setAiResult(null); }}
              placeholder="Briefly describe the issue..."
              className="glass rounded-xl border-border/50 bg-transparent"
            />
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Description</Label>
            <Textarea
              value={description}
              maxLength={1000}
              onChange={(e) => { setDescription(e.target.value); setAiCheck("idle"); setAiResult(null); }}
              placeholder="Provide more details — location landmarks, severity, how long it's been like this..."
              rows={3}
              className="glass resize-none rounded-xl border-border/50 bg-transparent"
            />
          </div>

          {/* GPS / JioTag */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">JioTag (GPS Location)</Label>
            <Button
              type="button"
              variant="outline"
              className="w-full justify-start rounded-xl border-border/50 glass"
              onClick={captureGps}
              disabled={gpsLoading}
            >
              {gpsLoading ? (
                <Loader2 className="mr-2 size-4 animate-spin" />
              ) : (
                <MapPin className="mr-2 size-4 text-primary" />
              )}
              {coords
                ? <span className="text-primary font-medium">📍 {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}</span>
                : "Capture JioTag (GPS Coordinates)"}
            </Button>
          </div>

          {/* AI Check Button */}
          <Button
            type="button"
            variant="outline"
            className="w-full rounded-xl border-primary/30 glass text-primary hover:bg-primary/10"
            onClick={runAICheck}
            disabled={aiCheck === "checking" || !title.trim()}
          >
            {aiCheck === "checking" ? (
              <><Loader2 className="mr-2 size-4 animate-spin" /> AI Analyzing Content...</>
            ) : (
              <><Sparkles className="mr-2 size-4" /> Run AI Moderation Check</>
            )}
          </Button>

          {/* AI Result */}
          {aiResult && (
            <div
              className={`rounded-2xl p-4 text-sm ${
                aiResult.isCivic
                  ? "border border-status-resolved-foreground/30 bg-status-resolved/10"
                  : "border border-status-rejected-foreground/30 bg-status-rejected/10"
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {aiResult.isCivic ? (
                  <CheckCircle2 className="size-5 text-status-resolved-foreground" />
                ) : (
                  <Ban className="size-5 text-status-rejected-foreground" />
                )}
                <span className={aiResult.isCivic ? "text-status-resolved-foreground" : "text-status-rejected-foreground"}>
                  {aiResult.isCivic ? "AI Approved ✅" : "AI Flagged 🚫"}
                </span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {(aiResult.confidence * 100).toFixed(0)}% confidence
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">{aiResult.reason}</p>
              {aiResult.isCivic && aiResult.department && (
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <Building2 className="size-3.5 text-primary" />
                  <span>Routed → <strong className="text-primary">{aiResult.department}</strong></span>
                  <span className="ml-auto">Priority: {'⭐'.repeat(Math.max(1, 4 - (aiResult.priority ?? 3)))}</span>
                </div>
              )}
              {aiResult.analysis && (
                <p className="mt-1.5 text-xs italic text-muted-foreground">{aiResult.analysis}</p>
              )}
              {!aiResult.isCivic && (
                <p className="mt-2 text-xs font-medium text-status-rejected-foreground">
                  ⚠️ Submitting this will result in a 3-month account ban.
                </p>
              )}
            </div>
          )}

          {/* Submit */}
          <Button
            className="w-full rounded-xl py-6 text-base font-semibold"
            style={{
              background: "linear-gradient(135deg, oklch(0.65 0.22 255), oklch(0.6 0.2 280))",
              boxShadow: "0 0 20px oklch(0.65 0.22 255 / 0.3)",
            }}
            size="lg"
            disabled={submit.isPending || !title.trim()}
            onClick={() => submit.mutate()}
          >
            {submit.isPending ? (
              <><Loader2 className="mr-2 size-5 animate-spin" /> Submitting & Routing...</>
            ) : (
              <><MapPin className="mr-2 size-5" /> Submit Civic Report</>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
