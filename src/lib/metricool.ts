import { MetricoolConfig, getIntegrationConfig } from "./integrations";
import { prisma } from "./prisma";
import { readFile } from "fs/promises";
import path from "path";

const METRICOOL_BASE = "https://app.metricool.com/api";

/**
 * Uploads a local file from public/uploads/ to a 1-hour ephemeral HTTPS staging host
 * so Metricool's servers can fetch and permanently copy it (saveExternalMediaFiles: true)
 * when Cranealo Studio is running on localhost.
 */
export async function stageLocalFileToPublicHttps(
  localPathOrUrl: string
): Promise<{ ok: boolean; publicUrl?: string; error?: string }> {
  try {
    const clean = localPathOrUrl.split("?")[0];
    const filename = path.basename(clean);
    if (!filename || filename.includes("..")) {
      return { ok: false, error: "Nombre de archivo local inválido." };
    }

    const fullPath = path.join(process.cwd(), "public", "uploads", filename);
    const buffer = await readFile(fullPath);

    const ext = path.extname(filename).toLowerCase();
    const mimeMap: Record<string, string> = {
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".webp": "image/webp",
      ".gif": "image/gif",
      ".mp4": "video/mp4",
      ".mov": "video/quicktime",
      ".webm": "video/webm",
    };
    const mime = mimeMap[ext] || "application/octet-stream";

    // Attempt 1 (Primary): uguu.se (3-hour auto-expiry, verified 200 OK with Metricool saveExternalMediaFiles)
    try {
      const form1 = new FormData();
      form1.append("files[]", new Blob([buffer], { type: mime }), filename);
      const res1 = await fetch("https://uguu.se/upload", {
        method: "POST",
        body: form1,
      });
      if (res1.ok) {
        const json1 = (await res1.json()) as {
          success?: boolean;
          files?: Array<{ url?: string }>;
        };
        const url1 = json1?.files?.[0]?.url;
        if (url1 && url1.startsWith("https://")) {
          return { ok: true, publicUrl: url1 };
        }
      }
    } catch {
      // fall through to Attempt 2
    }

    // Attempt 2 (Fallback): tmpfiles.org (60-minute auto-expiry)
    try {
      const form2 = new FormData();
      form2.append("file", new Blob([buffer], { type: mime }), filename);
      const res2 = await fetch("https://tmpfiles.org/api/v1/upload", {
        method: "POST",
        body: form2,
      });
      if (res2.ok) {
        const json2 = (await res2.json()) as {
          status?: string;
          data?: { url?: string };
        };
        const rawUrl = json2?.data?.url;
        if (rawUrl && rawUrl.startsWith("http")) {
          const directUrl = rawUrl
            .replace(/^http:\/\//i, "https://")
            .replace("tmpfiles.org/", "tmpfiles.org/dl/");
          return { ok: true, publicUrl: directUrl };
        }
      }
    } catch {
      // fall through
    }

    return {
      ok: false,
      error:
        "No se pudo generar un enlace HTTPS temporal para que Metricool descargue el archivo local.",
    };
  } catch (err) {
    return {
      ok: false,
      error: `Error leyendo archivo local para Metricool: ${String(err)}`,
    };
  }
}

export interface MetricoolBrandProfile {
  blogId: string;
  userId: string;
  label: string;
  instagram?: string;
  facebook?: string;
  linkedin?: string;
  tiktok?: string;
}

/**
 * Fetches all brands/blogs connected to the user's Metricool account using X-Mc-Auth token.
 */
export async function fetchMetricoolBrands(
  overrideToken?: string,
  overrideUserId?: string
): Promise<{
  ok: boolean;
  brands: MetricoolBrandProfile[];
  detectedUserId?: string;
  error?: string;
}> {
  const { config } = await getIntegrationConfig<MetricoolConfig>("METRICOOL");
  const apiToken = (overrideToken || config.apiToken || "").replace(/[\s"']/g, "");
  const userId = (overrideUserId || config.userId || "").trim();

  if (!apiToken) {
    return {
      ok: false,
      brands: [],
      error: "Falta el Token API de Metricool (X-Mc-Auth).",
    };
  }

  try {
    const qs = userId ? `?userId=${encodeURIComponent(userId)}` : "";
    const res = await fetch(`${METRICOOL_BASE}/admin/simpleProfiles${qs}`, {
      headers: {
        "X-Mc-Auth": apiToken,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      const txt = await res.text();
      return {
        ok: false,
        brands: [],
        error: `Metricool API (${res.status}): ${txt.slice(0, 180)}`,
      };
    }

    const raw = await res.json();
    const list: Array<Record<string, unknown>> = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.data)
      ? raw.data
      : [];

    const brands: MetricoolBrandProfile[] = list.map((b) => ({
      blogId: String(b.id || b.blogId || ""),
      userId: String(b.userId || userId || ""),
      label: String(b.label || b.name || b.instagram || b.facebook || `Marca ${b.id}`),
      instagram: b.instagram ? String(b.instagram) : undefined,
      facebook: b.facebook ? String(b.facebook) : undefined,
      linkedin: b.linkedinCompanyName ? String(b.linkedinCompanyName) : undefined,
      tiktok: b.tiktok ? String(b.tiktok) : undefined,
    }));

    return {
      ok: true,
      brands,
      detectedUserId: brands[0]?.userId || userId || undefined,
    };
  } catch (err) {
    return { ok: false, brands: [], error: String(err) };
  }
}

/**
 * Schedules a post directly to Metricool Scheduler API v2!
 */
export async function schedulePostToMetricool(params: {
  blogId: string;
  text: string;
  mediaUrls?: string[];
  publicationDateIso: string; // e.g. "2026-12-05T15:00:00"
  timezone?: string;
  providers: Array<"instagram" | "facebook" | "linkedin" | "tiktok">;
  autoPublish?: boolean;
  isVideo?: boolean;
}): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  const { config } = await getIntegrationConfig<MetricoolConfig>("METRICOOL");
  const apiToken = (config.apiToken || "").replace(/[\s"']/g, "");
  let userId = (config.userId || "").trim();

  if (!apiToken) {
    return {
      ok: false,
      error: "Configura tu Token API de Metricool en Integraciones (/settings).",
    };
  }

  if (!params.blogId) {
    return {
      ok: false,
      error: "Vincula la marca de Metricool a este cliente en Integraciones (/settings).",
    };
  }

  // Auto-detect userId if not saved yet
  if (!userId) {
    const check = await fetchMetricoolBrands(apiToken);
    if (check.detectedUserId) userId = check.detectedUserId;
  }

  const dateClean = params.publicationDateIso.slice(0, 19);
  const validMedia = (params.mediaUrls || []).filter((u) =>
    /^https?:\/\/(?!localhost|127\.0\.0\.1|192\.168\.|10\.)/i.test(u)
  );

  const payload: Record<string, unknown> = {
    text: params.text,
    autoPublish: params.autoPublish !== false,
    saveExternalMediaFiles: true,
    publicationDate: {
      dateTime: dateClean,
      timezone: params.timezone || "America/Panama",
    },
    providers: params.providers.map((network) => ({ network })),
    media: validMedia,
  };

  if (params.providers.includes("instagram") && params.isVideo) {
    payload.instagramData = {
      type: "REEL",
    };
  }

  try {
    const qs = new URLSearchParams({
      blogId: params.blogId,
      ...(userId ? { userId } : {}),
    });

    const res = await fetch(
      `${METRICOOL_BASE}/v2/scheduler/posts?${qs.toString()}`,
      {
        method: "POST",
        headers: {
          "X-Mc-Auth": apiToken,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      }
    );

    const textRes = await res.text();
    let jsonRes: unknown = textRes;
    try {
      jsonRes = JSON.parse(textRes);
    } catch {
      // keep text
    }

    if (!res.ok) {
      return {
        ok: false,
        error: `Metricool API (${res.status}): ${textRes.slice(0, 220)}`,
      };
    }

    return { ok: true, data: jsonRes };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

const MONTHS_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/**
 * Computes the exact previous calendar month window based on today's date.
 * Example: in December 2026 -> November 2026 (2026-11-01T00:00:00 to 2026-11-30T23:59:59).
 * Example: in January 2027 -> December 2026 (2026-12-01T00:00:00 to 2026-12-31T23:59:59).
 */
export function getPreviousMonthWindow(now = new Date()) {
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const year = prevMonthDate.getFullYear();
  const monthIdx = prevMonthDate.getMonth(); // 0-11
  const lastDay = new Date(year, monthIdx + 1, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, "0");

  const monthKey = `${year}-${pad(monthIdx + 1)}`;
  const monthLabel = `${MONTHS_ES[monthIdx]} ${year}`;
  const from = `${year}-${pad(monthIdx + 1)}-01T00:00:00`;
  const to = `${year}-${pad(monthIdx + 1)}-${pad(lastDay)}T23:59:59`;

  return { monthKey, monthLabel, from, to };
}

interface NormalizedMetricoolPost {
  channel: string;
  format: string;
  content: string;
  publishedAt: string;
  likes: number;
  comments: number;
  shares: number;
  saved: number;
  interactions: number;
  engagement: number;
  reach: number;
  views: number;
}

/**
 * Automatically fetches and caches the PREVIOUS MONTH's real Metricool performance
 * for a client project. Only queries Metricool when the month changes (or forceRefresh=true).
 */
export async function getOrSyncPreviousMonthMetricoolInsights(
  projectId: string,
  forceRefresh = false
): Promise<{
  ok: boolean;
  cached?: boolean;
  monthKey: string;
  monthLabel: string;
  totalPosts: number;
  topInsights: string;
  summary?: Record<string, unknown>;
  error?: string;
}> {
  const { monthKey, monthLabel, from, to } = getPreviousMonthWindow();
  const cacheFileName = `AUTO_SYNC_${monthKey}`;

  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) {
    return {
      ok: false,
      monthKey,
      monthLabel,
      totalPosts: 0,
      topInsights: "",
      error: "Cliente no encontrado.",
    };
  }

  if (!project.metricoolBlogId) {
    return {
      ok: false,
      monthKey,
      monthLabel,
      totalPosts: 0,
      topInsights: "",
      error: "Este cliente aún no tiene una marca de Metricool vinculada.",
    };
  }

  // 1. Return cached previous-month snapshot if already synced this month (and already has up to Top 8)!
  if (!forceRefresh) {
    const existing = await prisma.metricoolReport.findFirst({
      where: { projectId, fileName: cacheFileName },
      orderBy: { createdAt: "desc" },
    });
    if (existing) {
      let parsedSummary: Record<string, unknown> = {};
      try {
        parsedSummary = JSON.parse(existing.summaryJson || "{}");
      } catch {
        // ignore
      }
      const cachedTotal = Number(parsedSummary.totalPosts || 0);
      const cachedTopLen = Array.isArray(parsedSummary.topPosts)
        ? parsedSummary.topPosts.length
        : 0;
      const needsTop8Upgrade = cachedTotal > cachedTopLen && cachedTopLen < 8;

      if (!needsTop8Upgrade) {
        return {
          ok: true,
          cached: true,
          monthKey,
          monthLabel,
          totalPosts: cachedTotal,
          topInsights: existing.topInsights,
          summary: parsedSummary,
        };
      }
    }
  }

  // 2. Fetch fresh previous-month analytics from Metricool API v2
  const { config } = await getIntegrationConfig<MetricoolConfig>("METRICOOL");
  const apiToken = (config.apiToken || "").replace(/[\s"']/g, "");
  let userId = (config.userId || "").trim();

  if (!apiToken) {
    return {
      ok: false,
      monthKey,
      monthLabel,
      totalPosts: 0,
      topInsights: "",
      error: "Falta configurar el Token API de Metricool en Integraciones.",
    };
  }

  if (!userId) {
    const check = await fetchMetricoolBrands(apiToken);
    if (check.detectedUserId) userId = check.detectedUserId;
  }

  const qs = new URLSearchParams({
    blogId: project.metricoolBlogId,
    ...(userId ? { userId } : {}),
    from,
    to,
  });

  const endpoints = [
    { path: "v2/analytics/posts/instagram", channel: "Instagram Feed" },
    { path: "v2/analytics/reels/instagram", channel: "Instagram Reels" },
    { path: "v2/analytics/posts/facebook", channel: "Facebook" },
    { path: "v2/analytics/posts/tiktok", channel: "TikTok" },
  ];

  const allPosts: NormalizedMetricoolPost[] = [];

  await Promise.all(
    endpoints.map(async (ep) => {
      try {
        const res = await fetch(
          `${METRICOOL_BASE}/${ep.path}?${qs.toString()}`,
          {
            headers: { "X-Mc-Auth": apiToken, Accept: "application/json" },
          }
        );
        if (!res.ok) return;
        const json = await res.json();
        const rows: Array<Record<string, unknown>> = Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json)
          ? json
          : [];

        for (const row of rows) {
          const pubObj = row.publishedAt as { dateTime?: string } | undefined;
          const rawType = String(row.type || ep.channel);
          const formatLabel =
            ep.channel === "Instagram Reels" || /reel/i.test(rawType)
              ? "Reel / Video"
              : /carousel/i.test(rawType)
              ? "Carrusel"
              : ep.channel === "TikTok"
              ? "TikTok Video"
              : ep.channel === "Facebook"
              ? "Facebook Post"
              : "Post Estático IG";

          allPosts.push({
            channel: ep.channel,
            format: formatLabel,
            content: String(row.content || row.text || row.title || "")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 160),
            publishedAt: String(pubObj?.dateTime || row.date || ""),
            likes: Number(row.likes || 0),
            comments: Number(row.comments || 0),
            shares: Number(row.shares || 0),
            saved: Number(row.saved || 0),
            interactions: Number(
              row.interactions ||
                Number(row.likes || 0) +
                  Number(row.comments || 0) +
                  Number(row.shares || 0) +
                  Number(row.saved || 0)
            ),
            engagement: Number(row.engagement || 0),
            reach: Number(row.reach || row.impressionsTotal || 0),
            views: Number(row.views || row.videoViews || 0),
          });
        }
      } catch {
        // skip unavailable channel for this brand
      }
    })
  );

  // Deduplicate by content + publishedAt
  const seen = new Set<string>();
  const uniquePosts = allPosts.filter((p) => {
    const k = `${p.channel}|${p.publishedAt}|${p.content.slice(0, 40)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  // Compute format ranking
  const byFormat: Record<
    string,
    { count: number; totalEng: number; totalReach: number; totalInteractions: number }
  > = {};
  for (const p of uniquePosts) {
    if (!byFormat[p.format]) {
      byFormat[p.format] = {
        count: 0,
        totalEng: 0,
        totalReach: 0,
        totalInteractions: 0,
      };
    }
    byFormat[p.format].count += 1;
    byFormat[p.format].totalEng += p.engagement;
    byFormat[p.format].totalReach += p.reach;
    byFormat[p.format].totalInteractions += p.interactions;
  }

  const formatRanking = Object.entries(byFormat)
    .map(([format, st]) => ({
      format,
      count: st.count,
      avgEngagement: Number((st.totalEng / st.count).toFixed(2)),
      avgReach: Math.round(st.totalReach / st.count),
      avgInteractions: Math.round(st.totalInteractions / st.count),
    }))
    .sort((a, b) => b.avgInteractions - a.avgInteractions);

  // Rank top 8 winning posts by weighted score (interactions + saved*2 + reach/100)
  const topPosts = [...uniquePosts]
    .sort(
      (a, b) =>
        b.interactions + b.saved * 2 + b.reach / 100 -
        (a.interactions + a.saved * 2 + a.reach / 100)
    )
    .slice(0, 8);

  // Build crisp AI-ready insights string
  let topInsights = "";
  if (uniquePosts.length === 0) {
    topInsights = `Sincronización Metricool (${monthLabel}): no se registraron publicaciones en ${monthLabel} para esta cuenta (${project.metricoolBrand || project.metricoolBlogId}).`;
  } else {
    const formatLines = formatRanking
      .map(
        (f) =>
          `${f.format} (${f.count} posts · prom. ${f.avgInteractions} interacciones, ${f.avgReach} alcance, ${f.avgEngagement}% eng.)`
      )
      .join(" | ");

    const topLines = topPosts
      .map(
        (p, idx) =>
          `${idx + 1}. [${p.format}] "${p.content || "Sin texto"}" — ${p.interactions} interacciones, ${p.reach} alcance, ${p.saved} guardados`
      )
      .join("\n");

    topInsights = `ESTADÍSTICAS REALES DE METRICOOL (${monthLabel} — ${uniquePosts.length} publicaciones analizadas, Top ${topPosts.length} ganadoras):
• Rendimiento por formato: ${formatLines}
• Top ${topPosts.length} contenidos que MEJOR funcionaron el mes anterior (${monthLabel}):
${topLines}
• Directriz para nuevas ideas: prioriza los formatos y temáticas ganadoras anteriores, replica los ángulos que generaron más guardados/interacciones y evita repetir formatos con bajo alcance.`;
  }

  const summary = {
    monthKey,
    monthLabel,
    totalPosts: uniquePosts.length,
    formatRanking,
    topPosts,
    syncedAt: new Date().toISOString(),
  };

  // Upsert monthly cache into MetricoolReport
  await prisma.metricoolReport.deleteMany({
    where: { projectId, fileName: cacheFileName },
  });
  await prisma.metricoolReport.create({
    data: {
      projectId,
      fileName: cacheFileName,
      periodLabel: monthLabel,
      topInsights,
      summaryJson: JSON.stringify(summary),
    },
  });

  return {
    ok: true,
    cached: false,
    monthKey,
    monthLabel,
    totalPosts: uniquePosts.length,
    topInsights,
    summary,
  };
}
