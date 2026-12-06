const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  }
});

const REPOSITORY = "pranavjovan1/yt-playback-enhancer";
const BRANCH = "main";
const MAX_FILE_BYTES = 1024 * 1024 * 1024;
const ALLOWED_LIBRARY_FORMATS = new Set([
  "pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "csv", "txt", "md",
  "jpg", "jpeg", "png", "gif", "webp", "svg",
  "mp3", "wav", "ogg", "mp4", "webm", "m3u", "m3u8"
]);
const ROOT_ALLOWLIST = new Set([
  "YT-enhancer-v2.3.js",
  "english_video_playlist_updated.m3u"
]);

function fileFormat(path) {
  const ext = path.split(".").pop().toLowerCase();
  return ext.toUpperCase();
}

function mimeType(path) {
  const ext = path.split(".").pop().toLowerCase();
  const types = {
    pdf: "application/pdf", doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    csv: "text/csv", txt: "text/plain", md: "text/markdown",
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
    gif: "image/gif", webp: "image/webp", svg: "image/svg+xml",
    mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg",
    mp4: "video/mp4", webm: "video/webm",
    m3u: "audio/x-mpegurl", m3u8: "application/vnd.apple.mpegurl",
    js: "text/javascript"
  };
  return types[ext] || "application/octet-stream";
}

function isPublicLibraryFile(item) {
  if (item.type !== "blob" || !item.path || item.path.startsWith(".") || item.path.includes("/.")) return false;
  if (!Number.isInteger(item.size) || item.size < 0 || item.size > MAX_FILE_BYTES) return false;
  if (ROOT_ALLOWLIST.has(item.path)) return true;
  if (!item.path.startsWith("library/")) return false;
  const ext = item.path.split(".").pop().toLowerCase();
  return ALLOWED_LIBRARY_FORMATS.has(ext);
}

async function listGitHubFiles(env) {
  const cacheKey = new Request("https://fileit-internal-cache.local/api/files");
  const cache = caches.default;
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const response = await fetch(
    "https://api.github.com/repos/" + REPOSITORY + "/git/trees/" + BRANCH + "?recursive=1",
    {
      headers: {
        "Accept": "application/vnd.github+json",
        "User-Agent": "Fileit-Resource-Library",
        "X-GitHub-Api-Version": "2022-11-28"
      }
    }
  );

  if (!response.ok) {
    console.error("GitHub resource index request failed:", response.status);
    throw new Error("The GitHub resource index is temporarily unavailable.");
  }

  const tree = await response.json();
  if (tree.truncated) throw new Error("The GitHub resource index is too large to list safely.");

  const files = (tree.tree || [])
    .filter(isPublicLibraryFile)
    .map(item => ({
      id: "github:" + item.path,
      name: item.path.split("/").pop(),
      path: item.path,
      format: fileFormat(item.path),
      mimeType: mimeType(item.path),
      size: item.size,
      source: "github",
      downloadUrl: "https://raw.githubusercontent.com/" + REPOSITORY + "/" + BRANCH + "/" +
        item.path.split("/").map(encodeURIComponent).join("/"),
      updatedAt: null
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  if (files.length) {
    const statements = files.map(file => env.DB.prepare(
      "INSERT INTO resources (id,name,path,format,mime_type,size_bytes,source,status,updated_at) " +
      "VALUES (?1,?2,?3,?4,?5,?6,'github','approved',strftime('%Y-%m-%dT%H:%M:%fZ','now')) " +
      "ON CONFLICT(path) DO UPDATE SET name=excluded.name,format=excluded.format," +
      "mime_type=excluded.mime_type,size_bytes=excluded.size_bytes,status='approved'," +
      "updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')"
    ).bind(file.id, file.name, file.path, file.format, file.mimeType, file.size));
    await env.DB.batch(statements);
  }

  const result = json({ ok: true, count: files.length, files, source: "github" });
  result.headers.set("cache-control", "public, max-age=60");
  await cache.put(cacheKey, result.clone());
  return result;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      if (request.method !== "GET") return json({ ok: false, error: "Method not allowed" }, 405);
      try {
        const row = await env.DB.prepare("SELECT 1 AS connected").first();
        return json({
          ok: row?.connected === 1,
          service: "Fileit",
          database: row?.connected === 1 ? "connected" : "unavailable",
          checkedAt: new Date().toISOString()
        }, row?.connected === 1 ? 200 : 503);
      } catch (error) {
        console.error("Fileit database health check failed:", error);
        return json({ ok: false, service: "Fileit", database: "unavailable" }, 503);
      }
    }

    if (url.pathname === "/api/files") {
      if (request.method !== "GET") return json({ ok: false, error: "Method not allowed" }, 405);
      try {
        return await listGitHubFiles(env);
      } catch (error) {
        console.error("Fileit file index failed:", error);
        return json({ ok: false, error: "Unable to load the file library right now." }, 502);
      }
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ ok: false, error: "API route not found" }, 404);
    }

    return env.ASSETS.fetch(request);
  }
};
