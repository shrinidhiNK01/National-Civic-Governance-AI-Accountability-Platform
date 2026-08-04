import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Heart, MessageCircle, Share2, MapPin, Loader2,
  Volume2, VolumeX, MoreVertical, Bookmark, ExternalLink, Trash2,
} from "lucide-react";
import { aws } from "@/lib/aws";
import { categoryLabel, departmentLabel, type StatusValue } from "@/lib/reports";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { CommentsDialog } from "@/components/CommentsDialog";

const PAGE = 5;

export interface ReportRow {
  id: string;
  title: string;
  description: string | null;
  category: string;
  status: StatusValue;
  image_url: string | null;
  video_url: string | null;
  media_url: string | null;
  location_label: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  ai_department: string | null;
  ai_analysis_text: string | null;
  ai_content_safe: boolean | null;
  resolution_media_urls: string[] | null;
  resolution_notes: string | null;
  govt_efficiency_score: number | null;
  likes_count: number | null;
  comments_count: number | null;
  profiles?: { display_name: string | null; avatar_url: string | null } | null;
}

export const Route = createFileRoute("/_authenticated/feed")({
  head: () => ({ meta: [{ title: "Feed · CivicPulse" }] }),
  component: FeedPage,
});

function FeedPage() {
  const { user } = Route.useRouteContext();
  const [mutedVideos, setMutedVideos] = useState<Set<string>>(new Set());
  const [likedReports, setLikedReports] = useState<Set<string>>(new Set());
  const [expandedDesc, setExpandedDesc] = useState<Set<string>>(new Set());

  const likedReportsQuery = useQuery<string[]>({
    queryKey: ["liked-report-ids", user.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await aws.db.getLikedReports(user!.id);
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (likedReportsQuery.data) {
      setLikedReports(new Set(likedReportsQuery.data));
    }
  }, [likedReportsQuery.data]);

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading } = useInfiniteQuery({
    queryKey: ["reports-feed"],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const from = (pageParam as number) * PAGE;
      const to = from + PAGE - 1;
      const { data, error } = await aws.db.getReports();
      if (error) throw error;

      const reportsList = data ?? [];
      const sliced = reportsList.slice(from, to + 1);
      return sliced as unknown as ReportRow[];
    },
    getNextPageParam: (last, all) => (last.length < PAGE ? undefined : all.length),
  });

  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sentinel.current) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) fetchNextPage();
      },
      { rootMargin: "200px" },
    );
    obs.observe(sentinel.current);
    return () => obs.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const reports = data?.pages.flat() ?? [];

  const toggleMute = (id: string) => {
    setMutedVideos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const queryClient = useQueryClient();
  const likeMutation = useMutation({
    mutationFn: async ({ report, liked }: { report: ReportRow; liked: boolean }) => {
      if (!user) throw new Error("Not signed in");
      const { error } = await aws.db.toggleLike(report.id, user.id, liked);
      if (error) throw error;
      return { report, liked };
    },
    onSuccess: (_data, variables) => {
      setLikedReports((prev) => {
        const next = new Set(prev);
        if (variables.liked) next.delete(variables.report.id);
        else next.add(variables.report.id);
        return next;
      });
      queryClient.invalidateQueries({ queryKey: ["reports-feed"] });
      queryClient.invalidateQueries({ queryKey: ["liked-report-ids", user.id] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const toggleLike = (report: ReportRow) => {
    likeMutation.mutate({ report, liked: likedReports.has(report.id) });
  };

  const share = async (report: ReportRow) => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: report.title,
          text: report.description ?? "",
          url: window.location.href,
        });
      } catch (_) { /* user cancelled */ }
    } else {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Link copied!");
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await aws.db.deleteReport(id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("🗑️ Post deleted successfully!");
      queryClient.invalidateQueries({ queryKey: ["reports-feed"] });
      queryClient.invalidateQueries({ queryKey: ["my-reports", user.id] });
      queryClient.invalidateQueries({ queryKey: ["reports-map"] });
    },
    onError: (err) => {
      toast.error(err.message);
    }
  });

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this post?")) {
      deleteMutation.mutate(id);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div
            className="size-12 rounded-2xl flex items-center justify-center pulse-live"
            style={{ background: "linear-gradient(135deg, oklch(0.65 0.22 255), oklch(0.72 0.26 280))" }}
          >
            <MapPin className="size-6 text-white" />
          </div>
          <p className="text-sm text-muted-foreground">Loading civic reports...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="snap-feed">
      {reports.length === 0 ? (
        <div className="snap-item flex items-center justify-center p-8">
          <div className="glass-strong rounded-3xl p-10 text-center">
            <div className="mb-4 text-5xl">📍</div>
            <h2 className="font-display text-xl font-semibold">No reports yet</h2>
            <p className="mt-2 text-sm text-muted-foreground">Be the first to report a civic issue in your community.</p>
          </div>
        </div>
      ) : (
        reports.map((report) => (
          <FeedCard
            key={report.id}
            report={report}
            isMuted={mutedVideos.has(report.id)}
            isLiked={likedReports.has(report.id)}
            isExpanded={expandedDesc.has(report.id)}
            onToggleMute={() => toggleMute(report.id)}
            onToggleLike={() => toggleLike(report)}
            onExpand={() => setExpandedDesc((p) => {
              const n = new Set(p);
              if (n.has(report.id)) n.delete(report.id);
              else n.add(report.id);
              return n;
            })}
            onShare={() => share(report)}
            currentUserId={user.id}
            onDelete={handleDelete}
            isDeleting={deleteMutation.isPending && deleteMutation.variables === report.id}
          />
        ))
      )}

      <div ref={sentinel} className="h-10" />
      {isFetchingNextPage && (
        <div className="flex snap-item items-center justify-center">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      )}
    </div>
  );
}

function FeedCard({
  report,
  isMuted,
  isLiked,
  isExpanded,
  onToggleMute,
  onToggleLike,
  onExpand,
  onShare,
  currentUserId,
  onDelete,
  isDeleting,
}: {
  report: ReportRow;
  isMuted: boolean;
  isLiked: boolean;
  isExpanded: boolean;
  onToggleMute: () => void;
  onToggleLike: () => void;
  onExpand: () => void;
  onShare: () => void;
  currentUserId: string;
  onDelete: (id: string) => void;
  isDeleting: boolean;
}) {
  const cat = categoryLabel(report.category);
  const dept = departmentLabel(report.ai_department ?? "unassigned");
  const mediaUrl = report.video_url ?? report.media_url ?? report.image_url;
  const isVideo = !!report.video_url;
  const videoRef = useRef<HTMLVideoElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [heartAnim, setHeartAnim] = useState(false);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
        if (isVideo && videoRef.current) {
          if (entry.isIntersecting) videoRef.current.play().catch(() => {});
          else { videoRef.current.pause(); videoRef.current.currentTime = 0; }
        }
      },
      { threshold: 0.7 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [isVideo]);

  const handleDoubleTap = () => {
    onToggleLike();
    setHeartAnim(true);
    setTimeout(() => setHeartAnim(false), 1000);
  };

  const efficiency = report.govt_efficiency_score;
  const effColor =
    efficiency == null ? "text-muted-foreground"
    : efficiency >= 80 ? "text-status-resolved-foreground"
    : efficiency >= 50 ? "text-status-progress-foreground"
    : "text-status-rejected-foreground";

  return (
    <div ref={cardRef} className="snap-item feed-card" onDoubleClick={handleDoubleTap}>
      {/* Media */}
      {mediaUrl ? (
        isVideo ? (
          <video
            ref={videoRef}
            src={mediaUrl}
            className="absolute inset-0 h-full w-full object-cover"
            loop
            playsInline
            muted={isMuted}
          />
        ) : (
          <img
            src={mediaUrl}
            alt={report.title}
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
          />
        )
      ) : (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{
            background: `linear-gradient(135deg, oklch(0.1 0.02 250), oklch(0.08 0.04 280))`,
          }}
        >
          <span className="text-[120px] opacity-30">{cat.emoji}</span>
        </div>
      )}

      {/* Gradient overlay */}
      <div className="feed-card-overlay" />

      {/* Top bar */}
      <div className="absolute left-0 right-0 top-0 flex items-start justify-between p-4 pt-safe">
        <div className="flex items-center gap-2">
          {/* Avatar */}
          <div
            className="flex size-9 items-center justify-center rounded-full text-sm font-bold text-white"
            style={{
              background: "linear-gradient(135deg, oklch(0.65 0.22 255), oklch(0.72 0.26 280))",
              boxShadow: "0 0 12px oklch(0.65 0.22 255 / 0.4)",
            }}
          >
            {(report.profiles?.display_name ?? "A").slice(0, 1).toUpperCase()}
          </div>
          <div>
            <p className="text-xs font-semibold text-white drop-shadow">
              {report.profiles?.display_name ?? "Anonymous"}
            </p>
            <p className="text-[10px] text-white/60">
              {formatDistanceToNow(new Date(report.created_at), { addSuffix: true })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Dept badge */}
          <span className={`rounded-full px-2.5 py-1 text-[10px] font-medium ${dept.color} backdrop-blur`}>
            {dept.emoji} {dept.label.split(" ")[0]}
          </span>
          {isVideo && (
            <button
              onClick={onToggleMute}
              className="rounded-full bg-black/40 p-2 text-white backdrop-blur"
            >
              {isMuted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
          )}
          {report.user_id === currentUserId && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(report.id);
              }}
              disabled={isDeleting}
              className="rounded-full bg-red-500/80 hover:bg-red-600 p-2 text-white backdrop-blur active:scale-95 transition-all disabled:opacity-50 z-30"
              title="Delete Post"
            >
              {isDeleting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Trash2 className="size-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Heart animation */}
      {heartAnim && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 animate-float-up pointer-events-none">
          <Heart className="size-24 fill-red-500 text-red-500 drop-shadow-2xl" />
        </div>
      )}

      {/* Bottom content */}
      <div className="absolute bottom-0 left-0 right-0 flex gap-4 p-4 pb-24">
        {/* Text content */}
        <div className="flex-1 min-w-0">
          {/* Category + Status */}
          <div className="mb-2 flex items-center gap-2">
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur">
              {cat.emoji} {cat.label}
            </span>
            <StatusDot status={report.status} />
          </div>

          {/* Title */}
          <h2 className="font-display text-lg font-bold leading-tight text-white drop-shadow-lg">
            {report.title}
          </h2>

          {/* Description */}
          {report.description && (
            <p
              className={`mt-1 text-sm text-white/80 drop-shadow ${isExpanded ? "" : "line-clamp-2"}`}
              onClick={onExpand}
            >
              {report.description}
            </p>
          )}

          {/* Location */}
          {(report.location_label ?? report.address) && (
            <div className="mt-2 flex items-center gap-1 text-[11px] text-white/60">
              <MapPin className="size-3" />
              <span className="truncate">{report.location_label ?? report.address}</span>
            </div>
          )}

          {/* AI Analysis */}
          {report.ai_analysis_text && isVisible && (
            <div className="mt-2 rounded-xl bg-black/30 px-3 py-1.5 text-[11px] text-white/70 backdrop-blur">
              🤖 {report.ai_analysis_text}
            </div>
          )}

          {/* Resolution response */}
          {report.status === "resolved" && report.resolution_notes && (
            <div className="mt-2 rounded-xl border border-status-resolved-foreground/20 bg-status-resolved/20 px-3 py-2 text-[11px] text-status-resolved-foreground backdrop-blur">
              <p className="font-semibold">✅ Govt Response:</p>
              <p className="mt-0.5 line-clamp-2">{report.resolution_notes}</p>
              {report.resolution_media_urls && report.resolution_media_urls.length > 0 && (
                <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                  {report.resolution_media_urls.map((url, i) => (
                    url.match(/\.(mp4|mov|webm)/i) ? (
                      <video key={i} src={url} className="h-16 w-16 rounded-md object-cover border border-white/10" muted playsInline loop autoPlay />
                    ) : (
                      <img key={i} src={url} className="h-16 w-16 rounded-md object-cover border border-white/10" alt="Resolution evidence" />
                    )
                  ))}
                </div>
              )}
              {efficiency != null && (
                <p className={`mt-1 font-bold ${effColor}`}>Efficiency: {efficiency.toFixed(0)}%</p>
              )}
            </div>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex flex-col items-center gap-5 pb-2">
          {/* Like */}
          <button
            onClick={onToggleLike}
            className="flex flex-col items-center gap-1"
          >
            <div
              className={`flex size-12 items-center justify-center rounded-full transition-all duration-300 ${
                isLiked
                  ? "bg-red-500/20 scale-110"
                  : "bg-white/10 backdrop-blur"
              }`}
            >
              <Heart
                className={`size-6 transition-all ${isLiked ? "fill-red-500 text-red-500" : "text-white"}`}
              />
            </div>
            <span className="text-[10px] font-medium text-white/80">
              {report.likes_count ?? 0}
            </span>
          </button>

          {/* Comment */}
          <CommentsDialog
            reportId={report.id}
            commentsCount={report.comments_count ?? 0}
            currentUserId={currentUserId}
            currentUserName={localStorage.getItem('civic_name') || "Citizen"}
          />

          {/* Share */}
          <button onClick={onShare} className="flex flex-col items-center gap-1">
            <div className="flex size-12 items-center justify-center rounded-full bg-white/10 backdrop-blur">
              <Share2 className="size-6 text-white" />
            </div>
            <span className="text-[10px] font-medium text-white/80">Share</span>
          </button>

          {/* Resolution media */}
          {(report.resolution_media_urls?.length ?? 0) > 0 && (
            <button className="flex flex-col items-center gap-1">
              <div className="flex size-12 items-center justify-center rounded-full bg-status-resolved/30 backdrop-blur border border-status-resolved-foreground/30">
                <ExternalLink className="size-5 text-status-resolved-foreground" />
              </div>
              <span className="text-[10px] font-medium text-status-resolved-foreground">Fixed</span>
            </button>
          )}

          {/* Category emoji */}
          <div className="flex size-12 items-center justify-center rounded-full bg-white/10 backdrop-blur text-2xl">
            {cat.emoji}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusDot({ status }: { status: StatusValue }) {
  const colors: Record<StatusValue, string> = {
    pending: "bg-status-pending-foreground",
    in_progress: "bg-status-progress-foreground",
    resolved: "bg-status-resolved-foreground",
    rejected: "bg-status-rejected-foreground",
  };
  const labels: Record<StatusValue, string> = {
    pending: "Pending",
    in_progress: "In Progress",
    resolved: "Resolved",
    rejected: "Rejected",
  };
  return (
    <span className="flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur">
      <span className={`size-1.5 rounded-full ${colors[status]}`} />
      {labels[status]}
    </span>
  );
}
