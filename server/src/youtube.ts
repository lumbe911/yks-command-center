// YouTube bağlantılarını sunucu tarafında çözümler. API anahtarı yalnızca process.env üzerinden okunur.

export interface ImportedVideo {
  youtube_video_id: string;
  title: string;
  youtube_url: string;
  thumbnail_url: string | null;
  duration_minutes: number | null;
  order_index: number;
}

export interface YouTubeImport {
  kind: "playlist" | "video";
  source: "data_api" | "playlist_page" | "watch_page" | "oembed";
  playlist_id?: string;
  playlist_title?: string;
  videos: ImportedVideo[];
  warnings: string[];
}

type ParsedInput =
  | { kind: "playlist"; id: string }
  | { kind: "video"; id: string };

const API_KEY = () => String(process.env.YOUTUBE_API_KEY || "").trim();
const isConfigured = () => API_KEY().length > 0;

function fail(message: string): never {
  throw new Error(message);
}

function parseInput(input: string): ParsedInput {
  const raw = String(input || "").trim();
  if (!raw) fail("Bağlantı boş. Geçerli bir YouTube oynatma listesi veya video bağlantısı gir.");
  let url: URL;
  try {
    url = new URL(raw.includes("://") ? raw : `https://${raw}`);
  } catch {
    fail("Bağlantı okunamadı. Tam bir YouTube adresi girdiğinden emin ol.");
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const allowed = host === "youtube.com" || host === "youtu.be" || host.endsWith(".youtube.com");
  if (!allowed) fail("Bu bağlantı YouTube'a ait değil. Sadece youtube.com ve youtu.be bağlantıları desteklenir.");

  const list = (url.searchParams.get("list") || "").trim();
  const short = raw.match(/youtu\.be\/([A-Za-z0-9_-]{11})/i);
  const pathVideo = raw.match(/youtube\.com\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})/i);
  const watchVideo = url.searchParams.get("v");
  const videoId = short?.[1] || pathVideo?.[1] || (watchVideo && /^[A-Za-z0-9_-]{11}$/.test(watchVideo) ? watchVideo : null);

  if (list && !short && !pathVideo) {
    if (!/^[A-Za-z0-9_-]+$/.test(list)) fail("Oynatma listesi kimliği geçersiz.");
    return { kind: "playlist", id: list };
  }
  if (videoId) return { kind: "video", id: videoId };
  if (list) return { kind: "playlist", id: list };
  fail("Bağlantıdan video veya oynatma listesi kimliği çıkarılamadı. 'watch?v=...' ya da 'playlist?list=...' biçiminde bir adres kullan.");
}

async function request(url: string, timeoutMs = 9000): Promise<Response> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; YKSCommandCenter/1.0)" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

function thumbnailFrom(obj: any): string | null {
  const thumbs = obj?.thumbnails;
  if (Array.isArray(thumbs) && thumbs.length) return thumbs[thumbs.length - 1]?.url || null;
  if (thumbs?.maxres?.url) return thumbs.maxres.url;
  if (thumbs?.high?.url) return thumbs.high.url;
  if (thumbs?.medium?.url) return thumbs.medium.url;
  if (thumbs?.default?.url) return thumbs.default.url;
  return null;
}

function titleFrom(obj: any): string | null {
  if (typeof obj?.simpleText === "string") return obj.simpleText;
  if (Array.isArray(obj?.runs) && obj.runs.length) return obj.runs.map((r: any) => r.text || "").join("").trim();
  if (typeof obj === "string") return obj;
  return null;
}

function clockMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const parts = String(value).split(":").map((p) => Number(p));
  if (parts.some((p) => !Number.isFinite(p))) return null;
  if (parts.length === 3) return Math.max(1, Math.round(parts[0] * 60 + parts[1] + parts[2] / 60));
  if (parts.length === 2) return Math.max(1, Math.round(parts[0] + parts[1] / 60));
  return null;
}

function isoMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = String(value).match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/i);
  if (!m) return null;
  const seconds = Number(m[1] || 0) * 86400 + Number(m[2] || 0) * 3600 + Number(m[3] || 0) * 60 + Number(m[4] || 0);
  return seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : null;
}

function fallbackThumb(id: string) {
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}

function extractJsonObject(text: string, marker: string): any | null {
  const markerIdx = text.indexOf(marker);
  if (markerIdx < 0) return null;
  let start = text.indexOf("{", markerIdx + marker.length);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try { return JSON.parse(text.slice(start, i + 1)); } catch { return null; }
      }
    }
  }
  return null;
}

async function apiJson(path: string): Promise<any> {
  const key = API_KEY();
  const sep = path.includes("?") ? "&" : "?";
  const res = await request(`https://www.googleapis.com/youtube/v3/${path}${sep}key=${encodeURIComponent(key)}`);
  const data: any = await res.json();
  if (data.error) throw new Error(data.error?.message || "YouTube API hatası");
  return data;
}

async function importPlaylistWithApi(id: string): Promise<YouTubeImport> {
  let playlistTitle: string | undefined;
  try {
    const meta = await apiJson(`playlists?part=snippet&id=${encodeURIComponent(id)}&maxResults=1`);
    playlistTitle = meta.items?.[0]?.snippet?.title || undefined;
  } catch {
    // Başlık opsiyonel; liste yine alınabilir.
  }

  const raw: any[] = [];
  let pageToken = "";
  do {
    const path = `playlistItems?part=snippet,contentDetails&maxResults=50&playlistId=${encodeURIComponent(id)}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
    const data = await apiJson(path);
    raw.push(...(data.items || []));
    pageToken = data.nextPageToken || "";
  } while (pageToken && raw.length < 2000);

  const ordered = raw
    .filter((x: any) => x?.snippet?.resourceId?.videoId)
    .sort((a: any, b: any) => Number(a.snippet.position || 0) - Number(b.snippet.position || 0));

  const ids = Array.from(new Set(ordered.map((x: any) => x.snippet.resourceId.videoId)));
  const details: Record<string, any> = {};
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50).join(",");
    try {
      const data = await apiJson(`videos?part=snippet,contentDetails&maxResults=50&id=${encodeURIComponent(chunk)}`);
      for (const item of data.items || []) details[item.id] = item;
    } catch {
      // Süre bilgisi alınamazsa başlık/sıra korunur.
    }
  }

  const videos: ImportedVideo[] = ordered.map((item: any, index: number) => {
    const videoId = item.snippet.resourceId.videoId;
    const detail = details[videoId];
    return {
      youtube_video_id: videoId,
      title: detail?.snippet?.title || titleFrom(item.snippet?.title) || `Video ${index + 1}`,
      youtube_url: `https://www.youtube.com/watch?v=${videoId}`,
      thumbnail_url: thumbnailFrom(detail?.snippet) || thumbnailFrom(item.snippet) || fallbackThumb(videoId),
      duration_minutes: isoMinutes(detail?.contentDetails?.duration) || clockMinutes(titleFrom(item.contentDetails?.duration)),
      order_index: index,
    };
  });

  return { kind: "playlist", source: "data_api", playlist_id: id, playlist_title: playlistTitle, videos, warnings: [] };
}

function collectRendererNodes(obj: any): Array<{ type: string; node: any }> {
  const found: Array<{ type: string; node: any }> = [];
  const keys = new Set(["playlistVideoRenderer", "playlistPanelVideoRenderer", "videoRenderer", "gridVideoRenderer", "lockupViewModel"]);
  function walk(node: any, depth: number) {
    if (!node || typeof node !== "object" || depth > 30) return;
    if (Array.isArray(node)) { for (const x of node) walk(x, depth + 1); return; }
    for (const [k, v] of Object.entries(node)) {
      if (keys.has(k) && v && typeof v === "object") found.push({ type: k, node: v });
      else walk(v, depth + 1);
    }
  }
  walk(obj, 0);
  return found;
}

function videoFromNode(type: string, node: any, index: number): ImportedVideo | null {
  const videoId = node.videoId || node.contentId;
  if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  let title: string | null = null;
  let durationText: any = null;
  let thumb: string | null = null;
  if (type === "lockupViewModel") {
    title = node.metadata?.lockupMetadataViewModel?.title?.content || titleFrom(node.metadata?.lockupMetadataViewModel?.title);
    durationText = node.contentImage?.thumbnailViewModel?.overlays?.[0]?.thumbnailBottomOverlayViewModel?.badges?.[0]?.thumbnailBadgeViewModel?.text || null;
    const sources = node.contentImage?.thumbnailViewModel?.image?.sources;
    thumb = Array.isArray(sources) && sources.length ? sources[sources.length - 1]?.url || null : null;
  } else {
    title = titleFrom(node.title);
    durationText = titleFrom(node.lengthText) || node.lengthSeconds || null;
    thumb = thumbnailFrom(node.thumbnail);
  }
  return {
    youtube_video_id: videoId,
    title: title || `Video ${index + 1}`,
    youtube_url: `https://www.youtube.com/watch?v=${videoId}`,
    thumbnail_url: thumb || fallbackThumb(videoId),
    duration_minutes: typeof durationText === "number" ? Math.max(1, Math.round(durationText / 60)) : clockMinutes(durationText),
    order_index: index,
  };
}

interface InnertubeConfig { apiKey: string | null; clientVersion: string | null; visitorData: string | null; }

function innertubeConfig(html: string): InnertubeConfig {
  const pick = (key: string) => html.match(new RegExp(`"${key}":"(.*?)"`))?.[1] || null;
  return { apiKey: pick("INNERTUBE_API_KEY"), clientVersion: pick("INNERTUBE_CLIENT_VERSION"), visitorData: pick("VISITOR_DATA") };
}

// Oynatma listesi sayfası ilk 100 videoyu gömer; kalanlar continuation ile gelir.
function findPlaylistContinuationToken(data: any): string | null {
  let token: string | null = null;
  function walk(node: any) {
    if (!node || typeof node !== "object" || token) return;
    if (Array.isArray(node)) {
      const hasVideo = node.some((x: any) => x && typeof x === "object" && (x.lockupViewModel || x.playlistVideoRenderer || x.videoRenderer));
      if (hasVideo) {
        const cont = node.find((x: any) => x && typeof x === "object" && (x.continuationItemViewModel || x.continuationItemRenderer));
        const t = cont?.continuationItemViewModel?.continuationCommand?.innertubeCommand?.continuationCommand?.token
          || cont?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
        if (t) { token = t; return; }
      }
      for (const x of node) walk(x);
      return;
    }
    for (const v of Object.values(node)) walk(v);
  }
  walk(data);
  return token;
}

async function fetchBrowseContinuation(token: string, cfg: InnertubeConfig): Promise<any> {
  if (!cfg.apiKey || !cfg.clientVersion) throw new Error("YouTube devam bilgisi eksik");
  const res = await fetch(`https://www.youtube.com/youtubei/v1/browse?key=${encodeURIComponent(cfg.apiKey)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0 (compatible; YKSCommandCenter/1.0)",
      ...(cfg.visitorData ? { "X-Goog-Visitor-Id": cfg.visitorData } : {}),
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: "WEB", clientVersion: cfg.clientVersion, hl: "tr", gl: "TR",
          ...(cfg.visitorData ? { visitorData: cfg.visitorData } : {}),
        },
      },
      continuation: token,
    }),
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function importPlaylistFromPage(id: string): Promise<YouTubeImport> {
  const html = await (await request(`https://www.youtube.com/playlist?list=${encodeURIComponent(id)}&hl=tr`)).text();
  const data = extractJsonObject(html, "ytInitialData") || extractJsonObject(html, 'ytInitialData":');
  if (!data) fail("Oynatma listesi sayfası okunamadı. YouTube API anahtarı tanımlamak en güvenli yöntemdir.");

  const seen = new Set<string>();
  const videos: ImportedVideo[] = [];
  const append = (nodes: Array<{ type: string; node: any }>) => {
    for (const { type, node } of nodes) {
      const videoId = node.videoId || node.contentId;
      if (!videoId || seen.has(videoId)) continue;
      const video = videoFromNode(type, node, videos.length);
      if (!video) continue;
      seen.add(video.youtube_video_id);
      videos.push(video);
    }
  };

  append(collectRendererNodes(data));

  const cfg = innertubeConfig(html);
  let token = findPlaylistContinuationToken(data);
  let truncated = false;
  let pages = 0;
  while (token && pages < 40 && videos.length < 2000) {
    try {
      const more = await fetchBrowseContinuation(token, cfg);
      const before = videos.length;
      append(collectRendererNodes(more));
      token = findPlaylistContinuationToken(more);
      pages++;
      if (videos.length === before && token) { truncated = true; break; }
    } catch {
      truncated = true;
      break;
    }
  }
  if (token) truncated = true;

  if (!videos.length) fail("Oynatma listesinden video çıkarılamadı. Liste özel/boş olabilir veya YouTube sayfa yapısı değişmiş olabilir. YOUTUBE_API_KEY ekleyerek tekrar dene.");
  const playlistTitle = data?.metadata?.playlistMetadataRenderer?.title
    || titleFrom(data?.header?.pageHeaderRenderer?.pageTitle)
    || undefined;
  return {
    kind: "playlist",
    source: "playlist_page",
    playlist_id: id,
    playlist_title: playlistTitle,
    videos,
    warnings: [
      "API anahtarı olmadığı için oynatma listesi sayfasından okuma kullanıldı; süre bilgileri sınırlı olabilir.",
      ...(truncated ? [`Listenin tamamı alınamadı; ${videos.length} video alındı. Tamamı için YOUTUBE_API_KEY tanımla.`] : []),
    ],
  };
}

async function importVideoWithApi(id: string): Promise<YouTubeImport> {
  const data = await apiJson(`videos?part=snippet,contentDetails&maxResults=1&id=${encodeURIComponent(id)}`);
  const item = data.items?.[0];
  if (!item) fail("Video bulunamadı. Bağlantıyı veya API anahtarını kontrol et.");
  return {
    kind: "video",
    source: "data_api",
    videos: [{
      youtube_video_id: id,
      title: item.snippet?.title || `Video ${id}`,
      youtube_url: `https://www.youtube.com/watch?v=${id}`,
      thumbnail_url: thumbnailFrom(item.snippet) || fallbackThumb(id),
      duration_minutes: isoMinutes(item.contentDetails?.duration),
      order_index: 0,
    }],
    warnings: [],
  };
}

async function importVideoFromPage(id: string): Promise<YouTubeImport> {
  const warnings: string[] = [];
  let title = `Video ${id}`;
  let thumbnail = fallbackThumb(id);
  let duration: number | null = null;
  let source: YouTubeImport["source"] = "watch_page";

  try {
    const html = await (await request(`https://www.youtube.com/watch?v=${encodeURIComponent(id)}&hl=tr`)).text();
    const player = extractJsonObject(html, "ytInitialPlayerResponse") || extractJsonObject(html, 'ytInitialPlayerResponse":');
    const details = player?.videoDetails;
    if (details?.title) title = String(details.title);
    if (details?.lengthSeconds) duration = Math.max(1, Math.round(Number(details.lengthSeconds) / 60));
    thumbnail = thumbnailFrom(details?.thumbnail) || thumbnail;
  } catch {
    warnings.push("Video sayfası okunamadı; başlık için oEmbed kullanıldı.");
  }

  if (title === `Video ${id}`) {
    try {
      const data: any = await (await request(`https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`)).json();
      if (data.title) title = String(data.title);
      if (data.thumbnail_url) thumbnail = String(data.thumbnail_url);
      source = "oembed";
      warnings.push("Süre bilgisi alınamadı; planlama için varsayılan süre kullanılacak.");
    } catch {
      fail("Video bilgileri alınamadı. Bağlantının geçerli ve herkese açık olduğunu kontrol et veya YOUTUBE_API_KEY ekle.");
    }
  }
  if (source === "watch_page") warnings.push("API anahtarı olmadığı için video sayfasından okuma kullanıldı.");

  return {
    kind: "video",
    source,
    videos: [{ youtube_video_id: id, title, youtube_url: `https://www.youtube.com/watch?v=${id}`, thumbnail_url: thumbnail, duration_minutes: duration, order_index: 0 }],
    warnings,
  };
}

export async function importYouTube(input: string): Promise<YouTubeImport> {
  const parsed = parseInput(input);
  if (isConfigured()) {
    try {
      return parsed.kind === "playlist"
        ? await importPlaylistWithApi(parsed.id)
        : await importVideoWithApi(parsed.id);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "API hatası";
      const fallbackWarning = `YouTube API kullanılamadı (${msg}). Sayfa okuma yöntemine geçildi.`;
      const result = parsed.kind === "playlist"
        ? await importPlaylistFromPage(parsed.id)
        : await importVideoFromPage(parsed.id);
      return { ...result, warnings: [fallbackWarning, ...result.warnings] };
    }
  }
  return parsed.kind === "playlist"
    ? await importPlaylistFromPage(parsed.id)
    : await importVideoFromPage(parsed.id);
}

export function youtubeStatus() {
  return {
    configured: isConfigured(),
    source: isConfigured() ? "data_api" : "playlist_page_fallback",
    message: isConfigured()
      ? "YouTube Data API anahtarı aktif."
      : "API anahtarı yok; herkese açık sayfalardan okuma denenir. Başarısız olursa açık hata mesajı gösterilir.",
  };
}

export function parseYouTubeInput(input: string) {
  return parseInput(input);
}
