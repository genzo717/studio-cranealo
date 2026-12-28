import { prisma } from "./prisma";

/**
 * Normalizes and validates a public http/https website URL (prevents SSRF to local/private IPs).
 */
export function normalizePublicWebsiteUrl(raw: string): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith(".local")
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    });
}

function extractPageSignals(html: string, baseUrl: string) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, " ").trim() : "";

  const metaDescMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i) ||
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
  const description = metaDescMatch
    ? decodeHtmlEntities(metaDescMatch[1]).replace(/\s+/g, " ").trim()
    : "";

  // Extract headings H1-H3
  const headings: string[] = [];
  const headingRegex = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi;
  let hMatch: RegExpExecArray | null;
  while ((hMatch = headingRegex.exec(html)) !== null && headings.length < 18) {
    const clean = decodeHtmlEntities(hMatch[1].replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
    if (clean.length >= 3 && clean.length <= 140 && !headings.includes(clean)) {
      headings.push(clean);
    }
  }

  // Discover high-value internal links (services, products, about, solutions)
  const internalLinks: string[] = [];
  try {
    const base = new URL(baseUrl);
    const linkRegex = /<a[^>]+href=["']([^"'#]+)["'][^>]*>/gi;
    let lMatch: RegExpExecArray | null;
    while ((lMatch = linkRegex.exec(html)) !== null) {
      const href = lMatch[1].trim();
      if (!href || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) {
        continue;
      }
      try {
        const resolved = new URL(href, base);
        if (resolved.origin !== base.origin) continue;
        if (resolved.pathname === base.pathname || resolved.pathname === "/") continue;
        if (
          /(servic|product|solucion|solution|about|nosotros|quienes|empresa|catalogo|portfolio|proyectos|planes|precios|blog)/i.test(
            resolved.pathname
          )
        ) {
          const cleanUrl = `${resolved.origin}${resolved.pathname}`;
          if (!internalLinks.includes(cleanUrl)) {
            internalLinks.push(cleanUrl);
          }
        }
      } catch {
        // skip invalid link
      }
    }
  } catch {
    // ignore
  }

  // Strip scripts, styles, svg, noscript, footer boilerplate and extract readable body text
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, " ")
    .replace(/<[^>]+>/g, " ");

  const bodyText = decodeHtmlEntities(stripped)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2600);

  return { title, description, headings, internalLinks, bodyText };
}

async function fetchHtmlWithTimeout(url: string, timeoutMs = 6500): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; CranealoStudioBot/1.0; +https://studio.cranealo.com)",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "es-PA,es;q=0.9,en;q=0.8",
      },
    });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return null;
    }
    const text = await res.text();
    return text.slice(0, 350_000);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches the client's website homepage + up to 2 key internal pages (services/products/about)
 * and builds a clean, compact context summary for AI content generation.
 */
export async function fetchClientWebsiteContent(rawUrl: string): Promise<{
  ok: boolean;
  url?: string;
  title?: string;
  pagesRead?: number;
  contextText?: string;
  error?: string;
}> {
  const url = normalizePublicWebsiteUrl(rawUrl);
  if (!url) {
    return { ok: false, error: "URL de sitio web inválida." };
  }

  const homeHtml = await fetchHtmlWithTimeout(url, 7000);
  if (!homeHtml) {
    return {
      ok: false,
      error: `No se pudo leer el sitio web (${url}). Verifica que esté público y accesible.`,
    };
  }

  const home = extractPageSignals(homeHtml, url);
  const subUrls = home.internalLinks.slice(0, 2);

  const subResults = await Promise.all(
    subUrls.map(async (subUrl) => {
      const subHtml = await fetchHtmlWithTimeout(subUrl, 4500);
      if (!subHtml) return null;
      const sig = extractPageSignals(subHtml, subUrl);
      return { url: subUrl, ...sig };
    })
  );

  const validSubs = subResults.filter(
    (s): s is NonNullable<typeof s> => Boolean(s && (s.headings.length > 0 || s.bodyText.length > 80))
  );

  const sections: string[] = [
    `SITIO WEB OFICIAL: ${url}`,
    home.title ? `Título: ${home.title}` : "",
    home.description ? `Descripción: ${home.description}` : "",
    home.headings.length > 0
      ? `Secciones y oferta principal: ${home.headings.slice(0, 12).join(" | ")}`
      : "",
    home.bodyText ? `Contenido de portada: ${home.bodyText.slice(0, 1600)}` : "",
  ];

  for (const sub of validSubs) {
    sections.push(
      `Subpágina (${new URL(sub.url).pathname}): ${
        sub.headings.slice(0, 6).join(" | ") || sub.title
      } — ${sub.bodyText.slice(0, 750)}`
    );
  }

  const contextText = sections.filter(Boolean).join("\n").slice(0, 4200);

  return {
    ok: true,
    url,
    title: home.title || url,
    pagesRead: 1 + validSubs.length,
    contextText,
  };
}

/**
 * Ensures a project with `websiteUrl` has cached `websiteContext`.
 * If `websiteContext` is empty, fetches it once and persists it to the DB.
 */
export async function ensureClientWebsiteContext(project: {
  id: string;
  websiteUrl?: string | null;
  websiteContext?: string | null;
}): Promise<string> {
  const existing = (project.websiteContext || "").trim();
  if (existing) return existing;

  const rawUrl = (project.websiteUrl || "").trim();
  if (!rawUrl) return "";

  const res = await fetchClientWebsiteContent(rawUrl);
  if (res.ok && res.contextText) {
    try {
      await prisma.project.update({
        where: { id: project.id },
        data: { websiteContext: res.contextText },
      });
    } catch {
      // non-fatal
    }
    return res.contextText;
  }
  return "";
}
