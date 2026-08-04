import { aws } from "@/lib/aws";

export type ReportStatus = "pending" | "in_progress" | "resolved" | "rejected";
export type ReportCategory =
  | "pothole" | "streetlight" | "garbage" | "graffiti"
  | "water" | "tree" | "drainage" | "road" | "encroachment" | "other";

export type Department =
  | "water" | "roads" | "forest" | "electricity"
  | "sanitation" | "land" | "drainage" | "unassigned";

export interface Report {
  id: string;
  title: string;
  description: string | null;
  category: string;
  status: ReportStatus;
  citizen_name: string | null;
  address: string | null;
  location_label: string | null;
  latitude: number | null;
  longitude: number | null;
  media_url: string | null;
  image_url: string | null;
  video_url: string | null;
  resolution_notes: string | null;
  resolution_media_urls: string[] | null;
  resolution_sent_at: string | null;
  govt_efficiency_score: number | null;
  ai_department: Department | null;
  ai_analysis_text: string | null;
  ai_priority: number | null;
  ai_content_safe: boolean | null;
  department: Department | null;
  created_at: string;
  updated_at?: string;
  resolved_at: string | null;
  profiles?: { display_name: string | null; email?: string | null } | null;
  likes_count?: number;
  comments_count?: number;
}

export const STATUS_META: Record<ReportStatus, { label: string; token: string; color: string }> = {
  pending: { label: "Pending", token: "pending", color: "oklch(0.78 0.18 75)" },
  in_progress: { label: "In Progress", token: "in-progress", color: "oklch(0.72 0.18 235)" },
  resolved: { label: "Resolved", token: "resolved", color: "oklch(0.72 0.2 155)" },
  rejected: { label: "Rejected", token: "rejected", color: "oklch(0.65 0.22 27)" },
};

export const CATEGORY_LABELS: Record<string, string> = {
  pothole: "Pothole",
  streetlight: "Streetlight",
  garbage: "Garbage",
  graffiti: "Graffiti",
  water: "Water Issue",
  tree: "Tree/Vegetation",
  drainage: "Drainage",
  road: "Road Damage",
  encroachment: "Encroachment",
  other: "Other",
};

export const CATEGORY_EMOJIS: Record<string, string> = {
  pothole: "🕳️", streetlight: "💡", garbage: "🗑️", graffiti: "🎨",
  water: "💧", tree: "🌳", drainage: "🌊", road: "🛣️", encroachment: "⚠️", other: "📍",
};

export const DEPARTMENTS: Record<Department, { label: string; emoji: string; color: string }> = {
  water: { label: "Water Department", emoji: "💧", color: "dept-water" },
  roads: { label: "Roads & Transport", emoji: "🛣️", color: "dept-roads" },
  forest: { label: "Forest & Environment", emoji: "🌳", color: "dept-forest" },
  electricity: { label: "Electricity Board", emoji: "⚡", color: "dept-electricity" },
  sanitation: { label: "Sanitation Dept", emoji: "🗑️", color: "dept-sanitation" },
  land: { label: "Land Revenue", emoji: "📋", color: "dept-land" },
  drainage: { label: "Drainage Authority", emoji: "🌊", color: "dept-drainage" },
  unassigned: { label: "Unassigned", emoji: "❓", color: "" },
};

/** Simulate AI efficiency evaluation */
export function simulateEfficiencyScore(report: Report): number {
  const hasNotes = (report.resolution_notes?.length ?? 0) > 20;
  const hasMedia = (report.resolution_media_urls?.length ?? 0) > 0;
  const timeTaken = report.resolved_at
    ? (new Date(report.resolved_at).getTime() - new Date(report.created_at).getTime()) / 3600000
    : 999;
  let score = 50;
  if (hasNotes) score += 20;
  if (hasMedia) score += 20;
  if (timeTaken < 24) score += 10;
  else if (timeTaken < 72) score += 5;
  else if (timeTaken > 168) score -= 20;
  return Math.min(100, Math.max(0, score));
}

export async function fetchReports(): Promise<Report[]> {
  const { data, error } = await aws.db.getReports();
  if (error) throw error;
  
  return (data ?? []) as unknown as Report[];
}

export async function updateReport(
  id: string,
  patch: Partial<{
    status: ReportStatus;
    resolution_notes: string;
    resolution_media_urls: string[];
    resolution_sent_at: string;
    govt_efficiency_score: number;
    department: Department;
    ai_department: Department;
  }>,
) {
  // If resolving, set resolved_at and compute efficiency
  const update: Record<string, unknown> = { ...patch };
  if (patch.status === "resolved") {
    update.resolved_at = new Date().toISOString();
    update.resolution_sent_at = new Date().toISOString();
  }
  const { error } = await aws.db.updateReport(id, update);
  if (error) throw error;
}

export async function uploadResolutionMedia(reportId: string, file: File): Promise<string> {
  const bucket = file.type.startsWith("video/") ? "report-videos" : "report-images";
  const { url, error } = await aws.storage.uploadFile(bucket, file);
  if (error) throw error;
  return url ?? "";
}

