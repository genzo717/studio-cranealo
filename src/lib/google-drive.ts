import {
  GoogleConfig,
  getIntegrationConfig,
  saveIntegrationConfig,
} from "./integrations";

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/drive",
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/userinfo.email",
].join(" ");

const PERSONAL_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "hotmail.com",
  "outlook.com",
  "yahoo.com",
  "icloud.com",
]);

export function isCorporateEmail(email: string, hostedDomain?: string): boolean {
  const clean = email.trim().toLowerCase();
  const domain = clean.split("@")[1] || "";
  if (!domain) return false;
  if (PERSONAL_EMAIL_DOMAINS.has(domain)) return false;
  if (hostedDomain && !PERSONAL_EMAIL_DOMAINS.has(hostedDomain.toLowerCase())) {
    return true;
  }
  return Boolean(domain.includes("."));
}

export function getGoogleRedirectUri(origin?: string): string {
  const isLocal = Boolean(
    origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
  );
  let base = "";
  if (isLocal && origin) {
    base = origin;
  } else {
    const envBase = (
      process.env.NEXT_APP_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      ""
    ).trim();
    if (envBase) {
      base = /^https?:\/\//i.test(envBase) ? envBase : `https://${envBase}`;
    } else if (origin) {
      base = origin;
    } else {
      base = "http://localhost:3000";
    }
  }
  return `${base.replace(/\/$/, "")}/api/integrations/google/callback`;
}

export async function buildGoogleOAuthUrl(
  origin?: string,
  options?: {
    loginHint?: string;
    returnTo?: string;
    corporateOnly?: boolean;
  }
): Promise<string | null> {
  const { config } = await getIntegrationConfig<GoogleConfig>("GOOGLE");
  if (!config.clientId) return null;

  const statePayload = JSON.stringify({
    returnTo: options?.returnTo || "/settings",
    corporateOnly: Boolean(options?.corporateOnly),
  });

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: getGoogleRedirectUri(origin),
    response_type: "code",
    scope: GOOGLE_SCOPES,
    access_type: "offline",
    prompt: "select_account consent",
    state: Buffer.from(statePayload).toString("base64url"),
  });

  if (options?.loginHint?.trim()) {
    params.set("login_hint", options.loginHint.trim());
    const hintDomain = options.loginHint.trim().split("@")[1];
    if (hintDomain && !PERSONAL_EMAIL_DOMAINS.has(hintDomain.toLowerCase())) {
      params.set("hd", hintDomain.toLowerCase());
    }
  } else if (options?.corporateOnly) {
    params.set("hd", "*");
  }

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCode(
  code: string,
  origin?: string,
  options?: { corporateOnly?: boolean }
) {
  const { config } = await getIntegrationConfig<GoogleConfig>("GOOGLE");
  if (!config.clientId || !config.clientSecret) {
    throw new Error("Faltan Google Client ID o Client Secret en Configuración");
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: getGoogleRedirectUri(origin),
      grant_type: "authorization_code",
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error_description || data.error || "Error OAuth Google");
  }

  let userEmail = config.userEmail || "";
  let hostedDomain = "";
  if (data.access_token) {
    const infoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${data.access_token}` },
    });
    if (infoRes.ok) {
      const info = await infoRes.json();
      userEmail = info.email || userEmail;
      hostedDomain = info.hd || "";
    }
  }

  if (options?.corporateOnly && !isCorporateEmail(userEmail, hostedDomain)) {
    throw new Error(
      `La cuenta ${userEmail || "(personal)"} no es un correo de Gmail con dominio de empresa (Google Workspace). Conecta un correo corporativo (ej. nombre@tuempresa.com).`
    );
  }

  await saveIntegrationConfig(
    "GOOGLE",
    {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || config.refreshToken,
      expiresAt: Date.now() + Number(data.expires_in || 3500) * 1000,
      userEmail,
    },
    true,
    userEmail || "Google Workspace Conectado"
  );

  return { userEmail, hostedDomain };
}

export async function getValidGoogleAccessToken(): Promise<string | null> {
  const { enabled, config } = await getIntegrationConfig<GoogleConfig>("GOOGLE");
  if (!enabled || !config.accessToken) return null;

  // Still valid (with 60s margin)
  if (config.expiresAt && Date.now() < config.expiresAt - 60_000) {
    return config.accessToken;
  }

  // Refresh token flow
  if (config.refreshToken && config.clientId && config.clientSecret) {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        refresh_token: config.refreshToken,
        grant_type: "refresh_token",
      }),
    });

    if (res.ok) {
      const data = await res.json();
      await saveIntegrationConfig(
        "GOOGLE",
        {
          accessToken: data.access_token,
          expiresAt: Date.now() + Number(data.expires_in || 3500) * 1000,
        },
        true
      );
      return data.access_token;
    }
  }

  return config.accessToken;
}

export const DEFAULT_CLIENT_DRIVE_ROOT_ID = "14NCd5MkuRbloAZCnEZvumN1wJMcMPMfF";

export async function getGoogleDriveFolderMeta(folderId: string) {
  const token = await getValidGoogleAccessToken();
  if (!token || !folderId) return null;

  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
    folderId
  )}?fields=id,name,webViewLink&supportsAllDrives=true`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return {
    id: String(data.id || folderId),
    name: String(data.name || "Carpeta Drive"),
    webViewLink: String(
      data.webViewLink || `https://drive.google.com/drive/folders/${folderId}`
    ),
  };
}

export async function listGoogleDriveFolders(query = "", parentId?: string) {
  const token = await getValidGoogleAccessToken();
  if (!token) return null;

  const qParts = ["mimeType='application/vnd.google-apps.folder'", "trashed=false"];
  if (parentId && parentId.trim()) {
    qParts.push(`'${parentId.replace(/'/g, "\\'")}' in parents`);
  }
  if (query.trim()) {
    qParts.push(`name contains '${query.replace(/'/g, "\\'")}'`);
  }

  const orderBy = parentId ? "name" : "modifiedTime desc";
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    qParts.join(" and ")
  )}&fields=files(id,name,webViewLink,modifiedTime)&pageSize=100&orderBy=${encodeURIComponent(
    orderBy
  )}&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  return (data.files || []) as Array<{
    id: string;
    name: string;
    webViewLink: string;
    modifiedTime?: string;
  }>;
}

export async function listClientDriveHistory(folderId: string) {
  const token = await getValidGoogleAccessToken();
  if (!token || !folderId) return [];

  const q = `'${folderId}' in parents and trashed=false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&fields=files(id,name,mimeType,webViewLink,modifiedTime)&pageSize=15&orderBy=modifiedTime desc`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.files || []) as Array<{
    id: string;
    name: string;
    mimeType: string;
    webViewLink: string;
    modifiedTime: string;
  }>;
}

/**
 * Uploads HTML and converts it natively into a Google Doc inside the client's Drive folder!
 */
export async function createGoogleDocInFolder(params: {
  folderId?: string;
  title: string;
  htmlContent: string;
}): Promise<{ id: string; webViewLink: string } | null> {
  const token = await getValidGoogleAccessToken();
  if (!token) return null;

  const boundary = "cranealo_doc_boundary_" + Date.now();
  const metadata: Record<string, unknown> = {
    name: params.title,
    mimeType: "application/vnd.google-apps.document",
  };
  if (params.folderId) {
    metadata.parents = [params.folderId];
  }

  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: text/html; charset=UTF-8\r\n\r\n` +
    `${params.htmlContent}\r\n` +
    `--${boundary}--`;

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!res.ok) {
    console.error("Google Drive Doc upload failed:", await res.text());
    return null;
  }

  const file = await res.json();
  return {
    id: file.id,
    webViewLink:
      file.webViewLink || `https://docs.google.com/document/d/${file.id}/edit`,
  };
}

/**
 * Uploads CSV and converts it natively into a Google Sheet inside the client's Drive folder!
 */
export async function createGoogleSheetInFolder(params: {
  folderId?: string;
  title: string;
  csvContent: string;
}): Promise<{ id: string; webViewLink: string } | null> {
  const token = await getValidGoogleAccessToken();
  if (!token) return null;

  const boundary = "cranealo_sheet_boundary_" + Date.now();
  const metadata: Record<string, unknown> = {
    name: params.title,
    mimeType: "application/vnd.google-apps.spreadsheet",
  };
  if (params.folderId) {
    metadata.parents = [params.folderId];
  }

  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: text/csv; charset=UTF-8\r\n\r\n` +
    `${params.csvContent}\r\n` +
    `--${boundary}--`;

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!res.ok) {
    console.error("Google Drive Sheet upload failed:", await res.text());
    return null;
  }

  const file = await res.json();
  return {
    id: file.id,
    webViewLink:
      file.webViewLink ||
      `https://docs.google.com/spreadsheets/d/${file.id}/edit`,
  };
}

/**
 * Sends a real HTML email directly from the user's connected Google Workspace (Gmail) account
 * using the exact same OAuth 2.0 connection — zero SMTP passwords needed!
 */
export async function sendEmailViaGmailApi(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ sent: boolean; from?: string; error?: string }> {
  const token = await getValidGoogleAccessToken();
  if (!token) {
    return { sent: false, error: "Google Workspace no conectado" };
  }

  const { config } = await getIntegrationConfig<GoogleConfig>("GOOGLE");
  const fromAddress = config.userEmail || "me";

  const encodedSubject = `=?UTF-8?B?${Buffer.from(params.subject, "utf-8").toString("base64")}?=`;
  const rawMessage = [
    `From: Cranealo Studio <${fromAddress}>`,
    `To: ${params.to}`,
    `Subject: ${encodedSubject}`,
    "MIME-Version: 1.0",
    'Content-Type: text/html; charset="UTF-8"',
    "",
    params.html,
  ].join("\r\n");

  const encodedMessage = Buffer.from(rawMessage, "utf-8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const res = await fetch(
    "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: encodedMessage }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    console.error("Gmail API send error:", errText);
    return { sent: false, error: errText.slice(0, 200) };
  }

  return { sent: true, from: fromAddress };
}

export interface GmailInboxMessage {
  gmailId: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  snippet: string;
  receivedAt: string;
}

function parseFromHeader(rawFrom: string): { name: string; email: string } {
  const match = rawFrom.match(/^(?:"?([^"]*)"?\s)?<?([^\s<>]+@[^\s<>]+)>?$/);
  if (match) {
    const email = match[2].trim();
    const name = (match[1] || email.split("@")[0]).trim();
    return { name, email };
  }
  return { name: rawFrom.trim() || "Cliente", email: rawFrom.trim() };
}

/**
 * Fetches recent inbox emails from the connected corporate Gmail account (Google Workspace).
 */
export async function fetchRecentGmailMessages(
  maxResults = 15
): Promise<{
  ok: boolean;
  messages: GmailInboxMessage[];
  accountEmail?: string;
  error?: string;
}> {
  const token = await getValidGoogleAccessToken();
  const { config } = await getIntegrationConfig<GoogleConfig>("GOOGLE");

  if (!token) {
    return {
      ok: false,
      messages: [],
      error: "No hay una cuenta de Gmail corporativo conectada.",
    };
  }

  if (config.userEmail && !isCorporateEmail(config.userEmail)) {
    return {
      ok: false,
      messages: [],
      error: `La cuenta conectada (${config.userEmail}) no es un correo de dominio de empresa.`,
    };
  }

  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}&q=${encodeURIComponent(
      "in:inbox -category:promotions -category:social"
    )}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (!listRes.ok) {
    const errText = await listRes.text();
    return {
      ok: false,
      messages: [],
      error: `Error leyendo Gmail (${listRes.status}): ${errText.slice(0, 200)}`,
    };
  }

  const listData = (await listRes.json()) as {
    messages?: Array<{ id: string }>;
  };
  const ids = (listData.messages || []).map((m) => m.id);
  if (ids.length === 0) {
    return { ok: true, messages: [], accountEmail: config.userEmail };
  }

  const details = await Promise.all(
    ids.map(async (msgId) => {
      try {
        const res = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msgId}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          id: string;
          snippet?: string;
          internalDate?: string;
          payload?: {
            headers?: Array<{ name: string; value: string }>;
          };
        };
        const headers = data.payload?.headers || [];
        const getH = (name: string) =>
          headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ||
          "";
        const from = parseFromHeader(getH("From"));
        const subject = getH("Subject") || "(Sin asunto)";
        const receivedAt = data.internalDate
          ? new Date(Number(data.internalDate)).toISOString()
          : new Date().toISOString();

        return {
          gmailId: data.id,
          senderName: from.name,
          senderEmail: from.email,
          subject,
          snippet: (data.snippet || "").trim() || subject,
          receivedAt,
        } as GmailInboxMessage;
      } catch {
        return null;
      }
    })
  );

  return {
    ok: true,
    messages: details.filter((m): m is GmailInboxMessage => Boolean(m)),
    accountEmail: config.userEmail,
  };
}

export interface DriveKnowledgeExtract {
  totalFilesScanned: number;
  folderNames: string[];
  fileNames: string[];
  brandManualUrl: string;
  excerpts: Array<{ name: string; mimeType: string; excerpt: string }>;
}

/**
 * Recursively scans a client's connected Google Drive folder (2 levels deep),
 * detects any Brand Manual / Brandbook link, and extracts real text from
 * Google Docs, Google Sheets, Google Slides, and text/CSV files so AI can
 * enrich the client's strategic profile.
 */
export async function extractClientDriveKnowledge(
  rootFolderId: string
): Promise<{ ok: boolean; data?: DriveKnowledgeExtract; error?: string }> {
  const token = await getValidGoogleAccessToken();
  if (!token) {
    return {
      ok: false,
      error: "Conecta Google Workspace en Integraciones (/settings) primero.",
    };
  }
  if (!rootFolderId) {
    return {
      ok: false,
      error: "Primero selecciona una carpeta de Google Drive para este cliente.",
    };
  }

  type DriveEntry = {
    id: string;
    name: string;
    mimeType: string;
    webViewLink?: string;
    modifiedTime?: string;
  };

  async function listChildren(parentId: string, pageSize = 40): Promise<DriveEntry[]> {
    const q = `'${parentId.replace(/'/g, "\\'")}' in parents and trashed=false`;
    const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      q
    )}&fields=files(id,name,mimeType,webViewLink,modifiedTime)&pageSize=${pageSize}&orderBy=modifiedTime desc&supportsAllDrives=true&includeItemsFromAllDrives=true`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json.files) ? json.files : [];
  }

  try {
    const level1 = await listChildren(rootFolderId, 50);
    const subfolders = level1.filter(
      (f) => f.mimeType === "application/vnd.google-apps.folder"
    );
    const allFiles: DriveEntry[] = level1.filter(
      (f) => f.mimeType !== "application/vnd.google-apps.folder"
    );

    // Prioritize valuable subfolders (brandbook, guiones, parrillas, estrategia, etc.)
    const prioritizedFolders = [...subfolders]
      .sort((a, b) => {
        const score = (n: string) =>
          /brand|marca|manual|estrateg|guion|parrilla|brief|context|2026|2025/i.test(n)
            ? 0
            : 1;
        return score(a.name) - score(b.name);
      })
      .slice(0, 6);

    const nestedLists = await Promise.all(
      prioritizedFolders.map((sf) => listChildren(sf.id, 20))
    );
    for (const list of nestedLists) {
      for (const item of list) {
        if (item.mimeType !== "application/vnd.google-apps.folder") {
          allFiles.push(item);
        }
      }
    }

    // Detect Brand Manual / Brandbook URL if present
    const brandManualFile = allFiles.find((f) =>
      /manual|brandbook|brand\s*book|identidad|lineamientos|guia\s*de\s*marca/i.test(
        f.name
      )
    );
    const brandManualUrl = brandManualFile?.webViewLink || "";

    // Select up to 8 most informative readable documents (Docs, Sheets, Slides, TXT/CSV/MD)
    const readableFiles = allFiles
      .filter(
        (f) =>
          f.mimeType === "application/vnd.google-apps.document" ||
          f.mimeType === "application/vnd.google-apps.spreadsheet" ||
          f.mimeType === "application/vnd.google-apps.presentation" ||
          f.mimeType === "text/plain" ||
          f.mimeType === "text/csv" ||
          f.mimeType === "text/markdown"
      )
      .slice(0, 8);

    const excerpts: Array<{ name: string; mimeType: string; excerpt: string }> = [];

    for (const f of readableFiles) {
      try {
        let contentUrl = "";
        if (f.mimeType === "application/vnd.google-apps.document") {
          contentUrl = `https://www.googleapis.com/drive/v3/files/${f.id}/export?mimeType=text/plain`;
        } else if (f.mimeType === "application/vnd.google-apps.spreadsheet") {
          contentUrl = `https://www.googleapis.com/drive/v3/files/${f.id}/export?mimeType=text/csv`;
        } else if (f.mimeType === "application/vnd.google-apps.presentation") {
          contentUrl = `https://www.googleapis.com/drive/v3/files/${f.id}/export?mimeType=text/plain`;
        } else {
          contentUrl = `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`;
        }

        const r = await fetch(contentUrl, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!r.ok) continue;
        const txt = (await r.text()).replace(/\s+/g, " ").trim().slice(0, 1800);
        if (txt.length > 20) {
          excerpts.push({ name: f.name, mimeType: f.mimeType, excerpt: txt });
        }
      } catch {
        // skip unreadable file
      }
    }

    return {
      ok: true,
      data: {
        totalFilesScanned: allFiles.length + subfolders.length,
        folderNames: subfolders.map((s) => s.name),
        fileNames: allFiles.slice(0, 40).map((f) => f.name),
        brandManualUrl,
        excerpts,
      },
    };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}
