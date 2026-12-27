import {
  MetaConfig,
  getIntegrationConfig,
  saveIntegrationConfig,
} from "./integrations";

const META_GRAPH = "https://graph.facebook.com/v21.0";

export interface MetaConnectedAccount {
  pageId: string;
  pageName: string;
  pageAccessToken: string;
  fanCount?: number;
  igAccountId?: string;
  igUsername?: string;
  igFollowers?: number;
  igMediaCount?: number;
}

/**
 * Fetches all Facebook Pages and linked Instagram Business Accounts
 * accessible by the Meta Graph API Access Token (System User or User Token).
 */
export async function fetchMetaAccounts(overrideToken?: string): Promise<{
  ok: boolean;
  accounts: MetaConnectedAccount[];
  error?: string;
}> {
  const { config } = await getIntegrationConfig<MetaConfig>("META");
  const token = (overrideToken || config.accessToken || "").replace(/[\s"']/g, "");

  if (!token) {
    return {
      ok: false,
      accounts: [],
      error: "Falta el Token de Acceso de Meta Graph API.",
    };
  }

  try {
    const fields =
      "id,name,access_token,fan_count,instagram_business_account{id,username,name,followers_count,media_count}";
    const res = await fetch(
      `${META_GRAPH}/me/accounts?fields=${encodeURIComponent(fields)}&limit=50&access_token=${encodeURIComponent(
        token
      )}`
    );

    const json = await res.json();
    if (!res.ok || json.error) {
      return {
        ok: false,
        accounts: [],
        error: `Meta Graph API (${res.status}): ${
          json.error?.message || JSON.stringify(json).slice(0, 200)
        }`,
      };
    }

    const list: Array<Record<string, unknown>> = Array.isArray(json.data)
      ? json.data
      : [];

    const pageTokens: Record<string, string> = { ...(config.pageTokens || {}) };
    const accounts: MetaConnectedAccount[] = list.map((p) => {
      const pageId = String(p.id || "");
      const pageToken = String(p.access_token || token);
      if (pageId && pageToken) pageTokens[pageId] = pageToken;
      const ig = (p.instagram_business_account || null) as Record<
        string,
        unknown
      > | null;
      return {
        pageId,
        pageName: String(p.name || `Página ${pageId}`),
        pageAccessToken: pageToken,
        fanCount: typeof p.fan_count === "number" ? p.fan_count : undefined,
        igAccountId: ig?.id ? String(ig.id) : undefined,
        igUsername: ig?.username ? String(ig.username) : undefined,
        igFollowers:
          typeof ig?.followers_count === "number" ? ig.followers_count : undefined,
        igMediaCount:
          typeof ig?.media_count === "number" ? ig.media_count : undefined,
      };
    });

    // Persist discovered page tokens so direct publishing works smoothly
    await saveIntegrationConfig(
      "META",
      { accessToken: token, pageTokens },
      true,
      `Meta API (${accounts.length} página${accounts.length === 1 ? "" : "s"})`
    );

    return { ok: true, accounts };
  } catch (err) {
    return { ok: false, accounts: [], error: String(err) };
  }
}

/**
 * Publishes an Image, Carousel, or Reel directly to Instagram and/or Facebook
 * via the Official Meta Graph API v21.0.
 */
export async function publishToMetaOfficial(params: {
  pageId?: string;
  igAccountId?: string;
  caption: string;
  mediaUrls: string[];
  isVideo: boolean;
  publishInstagram: boolean;
  publishFacebook: boolean;
}): Promise<{
  ok: boolean;
  results: { instagramPostId?: string; facebookPostId?: string };
  error?: string;
}> {
  const { config } = await getIntegrationConfig<MetaConfig>("META");
  const baseToken = (config.accessToken || "").replace(/[\s"']/g, "");
  if (!baseToken) {
    return {
      ok: false,
      results: {},
      error: "Configura tu Meta Graph API Access Token en Integraciones (/settings).",
    };
  }

  const pageToken =
    (params.pageId && config.pageTokens?.[params.pageId]) || baseToken;
  const results: { instagramPostId?: string; facebookPostId?: string } = {};
  const errors: string[] = [];

  // 1) Publish to Instagram Business Account
  if (params.publishInstagram) {
    if (!params.igAccountId) {
      errors.push("Este cliente no tiene vinculada una cuenta de Instagram Business en Meta.");
    } else if (params.mediaUrls.length === 0) {
      errors.push("Instagram requiere al menos una imagen o video.");
    } else {
      try {
        let creationId = "";

        if (params.isVideo) {
          // Instagram Reel
          const createRes = await fetch(
            `${META_GRAPH}/${params.igAccountId}/media`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                media_type: "REELS",
                video_url: params.mediaUrls[0],
                caption: params.caption,
                access_token: baseToken,
              }),
            }
          );
          const createJson = await createRes.json();
          if (!createRes.ok || createJson.error) {
            throw new Error(createJson.error?.message || "Error creando contenedor Reel IG");
          }
          creationId = createJson.id;

          // Poll container status up to 20s for video processing
          for (let attempt = 0; attempt < 10; attempt++) {
            await new Promise((r) => setTimeout(r, 2000));
            const stRes = await fetch(
              `${META_GRAPH}/${creationId}?fields=status_code&access_token=${encodeURIComponent(
                baseToken
              )}`
            );
            const stJson = await stRes.json();
            if (stJson.status_code === "FINISHED") break;
            if (stJson.status_code === "ERROR") {
              throw new Error("Instagram rechazó el procesamiento del video.");
            }
          }
        } else if (params.mediaUrls.length > 1) {
          // Instagram Carousel
          const childIds: string[] = [];
          for (const url of params.mediaUrls.slice(0, 10)) {
            const cRes = await fetch(
              `${META_GRAPH}/${params.igAccountId}/media`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  image_url: url,
                  is_carousel_item: true,
                  access_token: baseToken,
                }),
              }
            );
            const cJson = await cRes.json();
            if (!cRes.ok || cJson.error) {
              throw new Error(cJson.error?.message || "Error creando lámina de carrusel IG");
            }
            childIds.push(cJson.id);
          }

          const parentRes = await fetch(
            `${META_GRAPH}/${params.igAccountId}/media`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                media_type: "CAROUSEL",
                children: childIds.join(","),
                caption: params.caption,
                access_token: baseToken,
              }),
            }
          );
          const parentJson = await parentRes.json();
          if (!parentRes.ok || parentJson.error) {
            throw new Error(parentJson.error?.message || "Error creando carrusel IG");
          }
          creationId = parentJson.id;
        } else {
          // Single Instagram Photo
          const cRes = await fetch(
            `${META_GRAPH}/${params.igAccountId}/media`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                image_url: params.mediaUrls[0],
                caption: params.caption,
                access_token: baseToken,
              }),
            }
          );
          const cJson = await cRes.json();
          if (!cRes.ok || cJson.error) {
            throw new Error(cJson.error?.message || "Error creando publicación IG");
          }
          creationId = cJson.id;
        }

        // Final Publish step
        const pubRes = await fetch(
          `${META_GRAPH}/${params.igAccountId}/media_publish`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              creation_id: creationId,
              access_token: baseToken,
            }),
          }
        );
        const pubJson = await pubRes.json();
        if (!pubRes.ok || pubJson.error) {
          throw new Error(pubJson.error?.message || "Error publicando en Instagram");
        }
        results.instagramPostId = pubJson.id;
      } catch (err) {
        errors.push(`Instagram: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  // 2) Publish to Facebook Page
  if (params.publishFacebook) {
    if (!params.pageId) {
      errors.push("Este cliente no tiene vinculada una Página de Facebook en Meta.");
    } else {
      try {
        if (params.isVideo && params.mediaUrls[0]) {
          const fbRes = await fetch(`${META_GRAPH}/${params.pageId}/videos`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              file_url: params.mediaUrls[0],
              description: params.caption,
              access_token: pageToken,
            }),
          });
          const fbJson = await fbRes.json();
          if (!fbRes.ok || fbJson.error) {
            throw new Error(fbJson.error?.message || "Error publicando video en Facebook");
          }
          results.facebookPostId = fbJson.id;
        } else if (params.mediaUrls[0]) {
          const fbRes = await fetch(`${META_GRAPH}/${params.pageId}/photos`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              url: params.mediaUrls[0],
              message: params.caption,
              access_token: pageToken,
            }),
          });
          const fbJson = await fbRes.json();
          if (!fbRes.ok || fbJson.error) {
            throw new Error(fbJson.error?.message || "Error publicando imagen en Facebook");
          }
          results.facebookPostId = fbJson.post_id || fbJson.id;
        } else {
          const fbRes = await fetch(`${META_GRAPH}/${params.pageId}/feed`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: params.caption,
              access_token: pageToken,
            }),
          });
          const fbJson = await fbRes.json();
          if (!fbRes.ok || fbJson.error) {
            throw new Error(fbJson.error?.message || "Error publicando en Facebook");
          }
          results.facebookPostId = fbJson.id;
        }
      } catch (err) {
        errors.push(`Facebook: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  if (errors.length > 0 && !results.instagramPostId && !results.facebookPostId) {
    return { ok: false, results, error: errors.join(" | ") };
  }

  return {
    ok: true,
    results,
    error: errors.length > 0 ? errors.join(" | ") : undefined,
  };
}

/**
 * Fetches live Instagram & Facebook metrics from Meta Graph API v21.0
 */
export async function fetchMetaMetrics(params: {
  pageId?: string;
  igAccountId?: string;
}): Promise<{
  ok: boolean;
  instagram?: {
    username: string;
    followers: number;
    mediaCount: number;
    avgEngagementRate: number;
    recentMedia: Array<{
      id: string;
      caption: string;
      mediaType: string;
      likes: number;
      comments: number;
      timestamp: string;
      permalink: string;
    }>;
  };
  facebook?: {
    pageName: string;
    fans: number;
    followers: number;
  };
  error?: string;
}> {
  const { config } = await getIntegrationConfig<MetaConfig>("META");
  const token = (config.accessToken || "").replace(/[\s"']/g, "");
  if (!token) {
    return {
      ok: false,
      error: "Configura tu Token de Meta Graph API en Integraciones (/settings).",
    };
  }

  try {
    let instagram;
    let facebook;

    if (params.igAccountId) {
      const igRes = await fetch(
        `${META_GRAPH}/${params.igAccountId}?fields=username,followers_count,media_count,media.limit(8){id,caption,media_type,like_count,comments_count,timestamp,permalink}&access_token=${encodeURIComponent(
          token
        )}`
      );
      const igJson = await igRes.json();
      if (igRes.ok && !igJson.error) {
        const followers = Number(igJson.followers_count || 0);
        const recent = (igJson.media?.data || []).map(
          (m: Record<string, unknown>) => ({
            id: String(m.id || ""),
            caption: String(m.caption || "").slice(0, 90),
            mediaType: String(m.media_type || "IMAGE"),
            likes: Number(m.like_count || 0),
            comments: Number(m.comments_count || 0),
            timestamp: String(m.timestamp || ""),
            permalink: String(m.permalink || ""),
          })
        );
        const avgInteractions =
          recent.length > 0
            ? recent.reduce(
                (s: number, m: { likes: number; comments: number }) =>
                  s + m.likes + m.comments,
                0
              ) / recent.length
            : 0;
        const avgEngagementRate =
          followers > 0 ? Number(((avgInteractions / followers) * 100).toFixed(2)) : 0;

        instagram = {
          username: String(igJson.username || ""),
          followers,
          mediaCount: Number(igJson.media_count || 0),
          avgEngagementRate,
          recentMedia: recent,
        };
      }
    }

    if (params.pageId) {
      const pageToken = config.pageTokens?.[params.pageId] || token;
      const fbRes = await fetch(
        `${META_GRAPH}/${params.pageId}?fields=name,fan_count,followers_count&access_token=${encodeURIComponent(
          pageToken
        )}`
      );
      const fbJson = await fbRes.json();
      if (fbRes.ok && !fbJson.error) {
        facebook = {
          pageName: String(fbJson.name || ""),
          fans: Number(fbJson.fan_count || 0),
          followers: Number(fbJson.followers_count || fbJson.fan_count || 0),
        };
      }
    }

    if (!instagram && !facebook) {
      return {
        ok: false,
        error: "No se pudieron obtener métricas. Verifica que el cliente tenga vinculada su Página/IG en Integraciones.",
      };
    }

    return { ok: true, instagram, facebook };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}
