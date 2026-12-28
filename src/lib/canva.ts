import crypto from "crypto";
import {
  CanvaConfig,
  getIntegrationConfig,
  saveIntegrationConfig,
} from "./integrations";
import { saveMediaFile } from "./storage";

const CANVA_API = "https://api.canva.com/rest/v1";
const CANVA_SCOPES = [
  "design:meta:read",
  "design:content:read",
  "asset:read",
  "profile:read",
].join(" ");

export interface CanvaDesignItem {
  id: string;
  title: string;
  thumbnailUrl?: string;
  pageCount?: number;
  editUrl?: string;
  updatedAt?: number;
}

export function getCanvaRedirectUri(origin?: string): string {
  const base =
    origin ||
    process.env.NEXT_APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://127.0.0.1:3000";
  return `${base.replace(/\/$/, "")}/api/integrations/canva/callback`;
}

export async function buildCanvaOAuthUrl(origin?: string): Promise<string | null> {
  const { config } = await getIntegrationConfig<CanvaConfig>("CANVA");
  if (!config.clientId) return null;

  // PKCE (S256) required by Canva Connect API
  const codeVerifier = crypto.randomBytes(64).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");

  await saveIntegrationConfig("CANVA", { codeVerifier }, Boolean(config.accessToken));

  const params = new URLSearchParams({
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    scope: CANVA_SCOPES,
    response_type: "code",
    client_id: config.clientId.trim(),
    redirect_uri: getCanvaRedirectUri(origin),
  });

  return `https://www.canva.com/api/oauth/authorize?${params.toString()}`;
}

export async function exchangeCanvaCode(code: string, origin?: string) {
  const { config } = await getIntegrationConfig<CanvaConfig>("CANVA");
  if (!config.clientId || !config.clientSecret || !config.codeVerifier) {
    throw new Error("Faltan credenciales de Canva Connect o PKCE verifier.");
  }

  const basic = Buffer.from(
    `${config.clientId.trim()}:${config.clientSecret.trim()}`
  ).toString("base64");

  const res = await fetch(`${CANVA_API}/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      code_verifier: config.codeVerifier,
      redirect_uri: getCanvaRedirectUri(origin),
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      data.error_description || data.message || data.error || "Error OAuth Canva"
    );
  }

  let userName = config.userName || "Cuenta Canva";
  if (data.access_token) {
    try {
      const profRes = await fetch(`${CANVA_API}/users/me/profile`, {
        headers: { Authorization: `Bearer ${data.access_token}` },
      });
      if (profRes.ok) {
        const prof = await profRes.json();
        userName = prof.profile?.display_name || userName;
      }
    } catch {
      // keep default
    }
  }

  await saveIntegrationConfig(
    "CANVA",
    {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || config.refreshToken,
      expiresAt: Date.now() + Number(data.expires_in || 14000) * 1000,
      userName,
    },
    true,
    userName
  );

  return { userName };
}

export async function getValidCanvaToken(): Promise<string | null> {
  const { enabled, config } = await getIntegrationConfig<CanvaConfig>("CANVA");
  if (!enabled || !config.accessToken) return null;

  if (config.expiresAt && Date.now() < config.expiresAt - 60_000) {
    return config.accessToken;
  }

  if (config.refreshToken && config.clientId && config.clientSecret) {
    const basic = Buffer.from(
      `${config.clientId.trim()}:${config.clientSecret.trim()}`
    ).toString("base64");
    const res = await fetch(`${CANVA_API}/oauth/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: config.refreshToken,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      await saveIntegrationConfig(
        "CANVA",
        {
          accessToken: data.access_token,
          refreshToken: data.refresh_token || config.refreshToken,
          expiresAt: Date.now() + Number(data.expires_in || 14000) * 1000,
        },
        true
      );
      return data.access_token;
    }
  }

  return config.accessToken;
}

export async function listCanvaDesigns(query = ""): Promise<{
  ok: boolean;
  designs: CanvaDesignItem[];
  error?: string;
}> {
  const token = await getValidCanvaToken();
  if (!token) {
    return {
      ok: false,
      designs: [],
      error: "Conecta tu cuenta de Canva primero en Integraciones (/settings).",
    };
  }

  try {
    const qs = new URLSearchParams({
      ownership: "any",
      sort_by: "modified_descending",
      ...(query.trim() ? { query: query.trim() } : {}),
    });

    const res = await fetch(`${CANVA_API}/designs?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    if (!res.ok) {
      return {
        ok: false,
        designs: [],
        error: json.message || `Canva API (${res.status})`,
      };
    }

    const items: Array<Record<string, unknown>> = Array.isArray(json.items)
      ? json.items
      : [];

    const designs: CanvaDesignItem[] = items.map((d) => {
      const thumb = d.thumbnail as { url?: string } | undefined;
      const urls = d.urls as { edit_url?: string } | undefined;
      return {
        id: String(d.id || ""),
        title: String(d.title || "Diseño sin título"),
        thumbnailUrl: thumb?.url,
        pageCount: typeof d.page_count === "number" ? d.page_count : undefined,
        editUrl: urls?.edit_url,
        updatedAt: typeof d.updated_at === "number" ? d.updated_at : undefined,
      };
    });

    return { ok: true, designs };
  } catch (err) {
    return { ok: false, designs: [], error: String(err) };
  }
}

/**
 * Exports a Canva design (1 page -> IMAGE, multiple pages -> CAROUSEL, or MP4 -> VIDEO)
 * and saves all exported files locally into public/uploads/ so Cranealo can preview,
 * review, approve, and publish them directly!
 */
export async function exportCanvaDesignToUploads(params: {
  designId: string;
  format?: "png" | "jpg" | "mp4";
  versionNumber: number;
}): Promise<{ ok: boolean; mediaUrls: string[]; error?: string }> {
  const token = await getValidCanvaToken();
  if (!token) {
    return {
      ok: false,
      mediaUrls: [],
      error: "Conecta tu cuenta de Canva primero en Integraciones (/settings).",
    };
  }

  const formatType = params.format || "png";
  const formatPayload: Record<string, unknown> =
    formatType === "mp4"
      ? { type: "mp4", quality: "vertical_1080p" }
      : formatType === "jpg"
      ? { type: "jpg", quality: 92 }
      : { type: "png" };

  try {
    // 1. Start export job
    const startRes = await fetch(`${CANVA_API}/exports`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        design_id: params.designId,
        format: formatPayload,
      }),
    });
    const startJson = await startRes.json();
    if (!startRes.ok) {
      return {
        ok: false,
        mediaUrls: [],
        error: startJson.message || `Error iniciando exportación Canva (${startRes.status})`,
      };
    }

    const jobId = startJson.job?.id;
    if (!jobId) {
      return { ok: false, mediaUrls: [], error: "Canva no devolvió jobId de exportación." };
    }

    // 2. Poll export job up to 30 seconds
    let downloadUrls: string[] = [];
    for (let attempt = 0; attempt < 15; attempt++) {
      await new Promise((r) => setTimeout(r, 2000));
      const pollRes = await fetch(`${CANVA_API}/exports/${jobId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const pollJson = await pollRes.json();
      const status = pollJson.job?.status;
      if (status === "success") {
        downloadUrls = Array.isArray(pollJson.job?.urls) ? pollJson.job.urls : [];
        break;
      }
      if (status === "failed") {
        return {
          ok: false,
          mediaUrls: [],
          error: pollJson.job?.error?.message || "La exportación de Canva falló.",
        };
      }
    }

    if (downloadUrls.length === 0) {
      return {
        ok: false,
        mediaUrls: [],
        error: "Canva tardó demasiado o no devolvió archivos exportados.",
      };
    }

    // 3. Save all exported pages via hybrid storage (Vercel Blob in prod, public/uploads locally)
    const ext = formatType === "mp4" ? "mp4" : formatType === "jpg" ? "jpg" : "png";
    const mime =
      formatType === "mp4"
        ? "video/mp4"
        : formatType === "jpg"
        ? "image/jpeg"
        : "image/png";
    const savedUrls: string[] = [];

    for (let i = 0; i < downloadUrls.length; i++) {
      const fileRes = await fetch(downloadUrls[i]);
      if (!fileRes.ok) continue;
      const arrBuf = await fileRes.arrayBuffer();
      const fileName = `${Date.now()}_v${params.versionNumber}_canva_${i + 1}.${ext}`;
      const savedUrl = await saveMediaFile({
        buffer: Buffer.from(arrBuf),
        fileName,
        folder: "uploads",
        contentType: mime,
      });
      savedUrls.push(savedUrl);
    }

    if (savedUrls.length === 0) {
      return {
        ok: false,
        mediaUrls: [],
        error: "No se pudieron descargar los archivos exportados de Canva.",
      };
    }

    return { ok: true, mediaUrls: savedUrls };
  } catch (err) {
    return { ok: false, mediaUrls: [], error: String(err) };
  }
}
