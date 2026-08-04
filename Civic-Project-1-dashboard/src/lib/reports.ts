export const CATEGORIES = [
  { value: "pothole", label: "Pothole", emoji: "🕳️", department: "roads", color: "dept-roads" },
  { value: "streetlight", label: "Streetlight", emoji: "💡", department: "electricity", color: "dept-electricity" },
  { value: "garbage", label: "Garbage", emoji: "🗑️", department: "sanitation", color: "dept-sanitation" },
  { value: "graffiti", label: "Graffiti", emoji: "🎨", department: "land", color: "dept-land" },
  { value: "water", label: "Water Issue", emoji: "💧", department: "water", color: "dept-water" },
  { value: "tree", label: "Tree / Vegetation", emoji: "🌳", department: "forest", color: "dept-forest" },
  { value: "drainage", label: "Drainage", emoji: "🌊", department: "drainage", color: "dept-drainage" },
  { value: "road", label: "Road Damage", emoji: "🛣️", department: "roads", color: "dept-roads" },
  { value: "encroachment", label: "Encroachment", emoji: "⚠️", department: "land", color: "dept-land" },
  { value: "other", label: "Other", emoji: "📍", department: "unassigned", color: "" },
] as const;

export type CategoryValue = (typeof CATEGORIES)[number]["value"];

export const DEPARTMENTS = [
  { value: "water", label: "Water Department", emoji: "💧", color: "dept-water" },
  { value: "roads", label: "Roads & Transport", emoji: "🛣️", color: "dept-roads" },
  { value: "forest", label: "Forest & Environment", emoji: "🌳", color: "dept-forest" },
  { value: "electricity", label: "Electricity Board", emoji: "⚡", color: "dept-electricity" },
  { value: "sanitation", label: "Sanitation Dept", emoji: "🗑️", color: "dept-sanitation" },
  { value: "land", label: "Land Revenue", emoji: "📋", color: "dept-land" },
  { value: "drainage", label: "Drainage Authority", emoji: "🌊", color: "dept-drainage" },
  { value: "unassigned", label: "Unassigned", emoji: "❓", color: "" },
] as const;

export type DepartmentValue = (typeof DEPARTMENTS)[number]["value"];

export const STATUSES = {
  pending: { label: "Pending", className: "bg-status-pending text-status-pending-foreground" },
  in_progress: { label: "In Progress", className: "bg-status-progress text-status-progress-foreground" },
  resolved: { label: "Resolved", className: "bg-status-resolved text-status-resolved-foreground" },
  rejected: { label: "Rejected", className: "bg-status-rejected text-status-rejected-foreground" },
} as const;

export type StatusValue = keyof typeof STATUSES;

export const categoryLabel = (v: string) =>
  CATEGORIES.find((c) => c.value === v) ?? CATEGORIES[CATEGORIES.length - 1];

export const departmentLabel = (v: string) =>
  DEPARTMENTS.find((d) => d.value === v) ?? DEPARTMENTS[DEPARTMENTS.length - 1];

/** Simulate AI content moderation */
export function simulateAIModerationCheck(title: string, description: string, category: string): {
  isCivic: boolean;
  confidence: number;
  reason: string;
} {
  const nonCivicKeywords = ["dance", "fun", "meme", "selfie", "food", "travel", "fashion", "music", "gaming"];
  const lowerText = `${title} ${description}`.toLowerCase();
  const hasNonCivic = nonCivicKeywords.some((kw) => lowerText.includes(kw));
  
  if (hasNonCivic) {
    return { isCivic: false, confidence: 0.92, reason: "Content appears non-civic. Only civic infrastructure problems are allowed." };
  }
  return { isCivic: true, confidence: 0.88, reason: "Content verified as civic issue." };
}

/** Simulate AI department routing */
export function simulateAIDepartmentRouting(category: string, title: string, description: string): {
  department: DepartmentValue;
  priority: number;
  analysis: string;
} {
  const cat = CATEGORIES.find((c) => c.value === category);
  const dept = (cat?.department ?? "unassigned") as DepartmentValue;
  const priority = title.toLowerCase().includes("urgent") || title.toLowerCase().includes("danger") ? 1
    : description && description.length > 100 ? 2 : 3;
  
  return {
    department: dept,
    priority,
    analysis: `AI Analysis: This ${cat?.label ?? "issue"} has been classified under ${DEPARTMENTS.find(d => d.value === dept)?.label ?? "General"} with priority level ${priority}/5.`,
  };
}

/** Simulate AI efficiency evaluation */
export function simulateEfficiencyScore(report: {
  created_at: string;
  resolved_at?: string | null;
  resolution_notes?: string | null;
  resolution_media_urls?: string[] | null;
}): number {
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
