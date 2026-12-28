export const SESSION_COOKIE_NAME = "cranealo_session";
export const SUPERADMIN_EMAIL = "valverde@cranealo.com";

export interface EmailVerifyPayload {
  email: string;
  code: string;
  exp: number;
}

export interface CorporateSessionPayload {
  email: string;
  name: string;
  picture?: string;
  role: "ADMIN" | "OPERATIVO" | "FILMMAKER" | "CLIENTE";
  exp: number;
}

export function getAllowedAuthDomains(): string[] {
  const raw = process.env.ALLOWED_AUTH_DOMAINS || "cranealo.com,cranealo.net";
  return raw
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowedCorporateEmail(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  const domain = clean.split("@")[1] || "";
  if (!domain) return false;
  return getAllowedAuthDomains().includes(domain);
}

function getSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    "cranealo-studio-local-dev-secret-2026"
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function hmacSign(data: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
  return toBase64Url(new Uint8Array(sig));
}

export async function createSessionToken(
  payload: Omit<CorporateSessionPayload, "exp">
): Promise<string> {
  const full: CorporateSessionPayload = {
    ...payload,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
  };
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(full)));
  const sig = await hmacSign(body);
  return `${body}.${sig}`;
}

export async function verifySessionToken(
  token?: string | null
): Promise<CorporateSessionPayload | null> {
  if (!token || !token.includes(".")) return null;
  try {
    const [body, sig] = token.split(".");
    const expectedSig = await hmacSign(body);
    if (sig !== expectedSig) return null;

    const jsonStr = new TextDecoder().decode(fromBase64Url(body));
    const parsed = JSON.parse(jsonStr) as CorporateSessionPayload;
    if (!parsed.email || !parsed.exp || Date.now() > parsed.exp) return null;
    if (!isAllowedCorporateEmail(parsed.email)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function createEmailVerifyToken(
  email: string,
  code: string
): Promise<string> {
  const payload: EmailVerifyPayload = {
    email: email.trim().toLowerCase(),
    code: code.trim(),
    exp: Date.now() + 20 * 60 * 1000, // 20 minutes
  };
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await hmacSign(`verify:${body}`);
  return `${body}.${sig}`;
}

export async function verifyEmailVerifyToken(
  token?: string | null
): Promise<EmailVerifyPayload | null> {
  if (!token || !token.includes(".")) return null;
  try {
    const [body, sig] = token.split(".");
    const expectedSig = await hmacSign(`verify:${body}`);
    if (sig !== expectedSig) return null;
    const jsonStr = new TextDecoder().decode(fromBase64Url(body));
    const parsed = JSON.parse(jsonStr) as EmailVerifyPayload;
    if (!parsed.email || !parsed.code || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
