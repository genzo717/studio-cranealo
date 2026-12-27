import { MetricoolConfig, getIntegrationConfig } from "./integrations";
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
