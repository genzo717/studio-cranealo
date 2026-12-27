export type StageKey =
  | "PREPRODUCTION"
  | "CREATIVE_TEAM"
  | "DIRECTION"
  | "CLIENT_REVIEW"
  | "APPROVED"
  | "PUBLISHED";

export interface StageConfig {
  key: StageKey;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  dotColor: string;
  nextStage?: StageKey;
}

export const STAGES: StageConfig[] = [
  {
    key: "PREPRODUCTION",
    label: "Preproducción",
    shortLabel: "Prepro",
    description: "Storyboards, guiones y referencias visuales",
    badgeClass: "bg-[#F6F3FA] text-[#4C2371] border-[#4C2371]/20",
    dotColor: "#7E4CA5",
    nextStage: "CREATIVE_TEAM",
  },
  {
    key: "CREATIVE_TEAM",
    label: "Equipo Creativo",
    shortLabel: "Creativo",
    description: "Edición interna y notas Team-Only",
    badgeClass: "bg-[#4C2371]/10 text-[#4C2371] border-[#4C2371]/25",
    dotColor: "#4C2371",
    nextStage: "DIRECTION",
  },
  {
    key: "DIRECTION",
    label: "Dirección",
    shortLabel: "Dirección",
    description: "Control de calidad y visto bueno interno",
    badgeClass: "bg-[#FACC15]/20 text-[#080E12] border-[#FACC15]/60",
    dotColor: "#FACC15",
    nextStage: "CLIENT_REVIEW",
  },
  {
    key: "CLIENT_REVIEW",
    label: "Revisión Cliente",
    shortLabel: "Cliente",
    description: "Enlace mágico enviado vía WhatsApp / Email",
    badgeClass: "bg-[#C07EFF]/20 text-[#4C2371] border-[#9810FA]/30",
    dotColor: "#9810FA",
    nextStage: "APPROVED",
  },
  {
    key: "APPROVED",
    label: "Aprobado",
    shortLabel: "Aprobado",
    description: "Luz verde del cliente, listo para publicar",
    badgeClass: "bg-[#00D294]/15 text-[#046C4E] border-[#00D294]/40",
    dotColor: "#00D294",
    nextStage: "PUBLISHED",
  },
  {
    key: "PUBLISHED",
    label: "Publicado",
    shortLabel: "Publicado",
    description: "Entregado o programado en canales finales",
    badgeClass: "bg-[#080E12] text-white border-[#080E12]",
    dotColor: "#080E12",
  },
];

export const STAGE_MAP: Record<StageKey, StageConfig> = STAGES.reduce(
  (acc, s) => {
    acc[s.key] = s;
    return acc;
  },
  {} as Record<StageKey, StageConfig>
);

export const PLATFORMS: Record<
  string,
  { label: string; aspect: string; badge: string }
> = {
  IG_REELS: { label: "Instagram Reels", aspect: "9:16", badge: "IG REELS" },
  IG_FEED: { label: "Instagram Feed / Grid", aspect: "4:5", badge: "IG FEED" },
  TIKTOK: { label: "TikTok", aspect: "9:16", badge: "TIKTOK" },
  LINKEDIN: { label: "LinkedIn", aspect: "1.91:1", badge: "LINKEDIN" },
  GENERAL: { label: "Diseño / PDF", aspect: "4:3", badge: "DISEÑO" },
};

export function formatTimecode(seconds: number, fps = 24): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const frames = Math.floor((safe - Math.floor(safe)) * fps);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(
    2,
    "0"
  )}:${String(frames).padStart(2, "0")}`;
}

export function generateToken(prefix = "crn"): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < 12; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}_${out}`;
}

export function buildPremiereCsv(
  assetTitle: string,
  comments: Array<{
    timestampSec: number | null;
    authorName: string;
    body: string;
    visibility: string;
  }>,
  fps = 24
): string {
  const header = "Marker Name,Description,In,Out,Duration,Marker Type";
  const rows = comments
    .filter((c) => c.timestampSec !== null)
    .map((c) => {
      const tc = formatTimecode(c.timestampSec ?? 0, fps);
      const safeBody = c.body.replace(/"/g, '""');
      const markerType = c.visibility === "INTERNAL" ? "Team Note" : "Client Feedback";
      return `"${c.authorName}","${safeBody}","${tc}","${tc}","00:00:00:01","${markerType}"`;
    });
  return [`# Cranealo Studio NLE Markers — ${assetTitle}`, header, ...rows].join("\n");
}
