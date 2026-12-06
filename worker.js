const FILE_MANAGER_JS = "(() => {\n\"use strict\";\n\nconst RAW = \"https://raw.githubusercontent.com/pranavjovan1/yt-playback-enhancer/main/\";\nconst initialFiles = [\n  { id:\"github:YT-enhancer-v2.3.js\", name:\"YT-enhancer-v2.3.js\", format:\"JS\", size:18417, downloadUrl:RAW+\"YT-enhancer-v2.3.js\" },\n  { id:\"github:english_video_playlist_updated.m3u\", name:\"english_video_playlist_updated.m3u\", format:\"M3U\", size:5842, downloadUrl:RAW+\"english_video_playlist_updated.m3u\" }\n];\nlet files = initialFiles;\nlet listMode = false;\n\nconst grid = document.getElementById(\"fileGrid\");\nif (!grid) return;\n\nconst search = document.getElementById(\"searchInput\");\nconst filter = document.getElementById(\"typeFilter\");\nconst sort = document.getElementById(\"sortSelect\");\nconst count = document.getElementById(\"resultCount\");\nconst modal = document.getElementById(\"previewModal\");\nconst modalTitle = document.getElementById(\"modalTitle\");\nconst modalBody = document.getElementById(\"modalBody\");\n\nconst bytes = n => {\n  const size = Number(n) || 0;\n  if (size < 1024) return size + \" B\";\n  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + \" KB\";\n  if (size < 1024 * 1024 * 1024) return (size / 1024 / 1024).toFixed(1) + \" MB\";\n  return (size / 1024 / 1024 / 1024).toFixed(2) + \" GB\";\n};\nconst esc = value => String(value ?? \"\").replace(/[&<>\"']/g, char => ({\n  \"&\":\"&amp;\", \"<\":\"&lt;\", \">\":\"&gt;\", '\"':\"&quot;\", \"'\":\"&#39;\"\n}[char]));\n\nfunction updateFormats() {\n  const selected = filter.value;\n  const formats = [...new Set(files.map(file => file.format).filter(Boolean))].sort();\n  filter.innerHTML = '<option value=\"all\">All file types</option>' +\n    formats.map(format => '<option value=\"' + esc(format) + '\">' + esc(format) + '</option>').join(\"\");\n  filter.value = formats.includes(selected) ? selected : \"all\";\n}\n\nfunction render() {\n  const term = search.value.trim().toLowerCase();\n  let rows = files.filter(file => {\n    const matchesSearch = (file.name + \" \" + file.path + \" \" + file.format).toLowerCase().includes(term);\n    const matchesFormat = filter.value === \"all\" || file.format === filter.value;\n    return matchesSearch && matchesFormat;\n  });\n\n  if (sort.value === \"name\") rows.sort((a,b) => a.name.localeCompare(b.name));\n  else if (sort.value === \"oldest\") rows.sort((a,b) => String(a.updatedAt || \"\").localeCompare(String(b.updatedAt || \"\")));\n  else rows.sort((a,b) => String(b.updatedAt || \"\").localeCompare(String(a.updatedAt || \"\")) || a.name.localeCompare(b.name));\n\n  count.textContent = rows.length + \" \" + (rows.length === 1 ? \"file\" : \"files\");\n  grid.classList.toggle(\"list\", listMode);\n\n  grid.innerHTML = rows.length ? rows.map(file => {\n    const previewable = [\"JS\",\"M3U\",\"M3U8\",\"TXT\",\"MD\",\"CSV\",\"PDF\",\"PNG\",\"JPG\",\"JPEG\",\"GIF\",\"WEBP\",\"SVG\"].includes(file.format);\n    return '<article class=\"filecard\">' +\n      '<div class=\"fileicon\">' + esc(file.format || \"FILE\") + '</div>' +\n      '<div class=\"fileinfo\"><div class=\"filename\">' + esc(file.name) + '</div>' +\n      '<div class=\"filemeta\"><span>' + esc(file.format || \"File\") + '</span><span>·</span><span>' + bytes(file.size) + '</span></div></div>' +\n      '<div class=\"fileactions\">' +\n      (previewable ? '<button class=\"btn smallbtn primary\" type=\"button\" data-preview=\"' + esc(file.id) + '\">Preview</button>' : '') +\n      '<a class=\"btn smallbtn\" href=\"' + esc(file.downloadUrl) + '\" download=\"' + esc(file.name) + '\" rel=\"noopener\">Download</a>' +\n      '</div></article>';\n  }).join(\"\") : '<div class=\"empty\">No files match your search. Try another name or file type.</div>';\n}\n\nasync function loadFiles() {\n  try {\n    const response = await fetch(\"/api/files\", { headers: { \"Accept\": \"application/json\" } });\n    if (!response.ok) throw new Error(\"File index unavailable\");\n    const data = await response.json();\n    if (!data.ok || !Array.isArray(data.files)) throw new Error(\"Invalid file index\");\n    files = data.files;\n    updateFormats();\n    render();\n  } catch (error) {\n    console.warn(\"Fileit is using its built-in file list:\", error);\n    count.textContent = files.length + \" files · offline list\";\n  }\n}\n\nasync function preview(id) {\n  const file = files.find(item => item.id === id);\n  if (!file) return;\n\n  modalTitle.textContent = file.name;\n  modalBody.textContent = \"Loading preview…\";\n  modal.classList.add(\"open\");\n  document.body.style.overflow = \"hidden\";\n\n  try {\n    const response = await fetch(file.downloadUrl);\n    if (!response.ok) throw new Error(\"Could not load preview (\" + response.status + \").\");\n    const format = file.format;\n    const contentType = response.headers.get(\"content-type\") || \"\";\n\n    if (format === \"JS\" || format === \"TXT\" || format === \"MD\" || format === \"CSV\") {\n      const pre = document.createElement(\"pre\");\n      pre.className = \"previewcode\";\n      pre.textContent = await response.text();\n      modalBody.replaceChildren(pre);\n      return;\n    }\n\n    if (format === \"M3U\" || format === \"M3U8\") {\n      const text = await response.text();\n      let title = \"Untitled entry\";\n      const entries = [];\n      text.split(/\\r?\\n/).forEach(line => {\n        const value = line.trim();\n        if (!value) return;\n        if (value.startsWith(\"#EXTINF:\")) title = value.slice(value.indexOf(\",\") + 1).trim() || \"Untitled entry\";\n        else if (!value.startsWith(\"#\")) {\n          try {\n            const url = new URL(value);\n            if (url.protocol === \"https:\" || url.protocol === \"http:\") entries.push({ title, url: url.href });\n          } catch {}\n          title = \"Untitled entry\";\n        }\n      });\n      modalBody.innerHTML = entries.length\n        ? entries.map((entry,index) => '<div class=\"playlistitem\"><strong>' + (index+1) + '. ' + esc(entry.title) + '</strong><a href=\"' + esc(entry.url) + '\" target=\"_blank\" rel=\"noopener noreferrer\">' + esc(entry.url) + '</a></div>').join(\"\")\n        : '<p class=\"notice\">No valid web stream entries were found.</p>';\n      const note = document.createElement(\"p\");\n      note.className = \"notice\";\n      note.textContent = entries.length + \" entries. The preview does not automatically play streams.\";\n      modalBody.append(note);\n      return;\n    }\n\n    if (format === \"PDF\") {\n      const frame = document.createElement(\"iframe\");\n      frame.title = \"PDF preview\";\n      frame.src = file.downloadUrl;\n      frame.style.cssText = \"width:100%;height:70vh;border:0;background:white\";\n      modalBody.replaceChildren(frame);\n      return;\n    }\n\n    if ([\"PNG\",\"JPG\",\"JPEG\",\"GIF\",\"WEBP\",\"SVG\"].includes(format)) {\n      const image = document.createElement(\"img\");\n      image.src = file.downloadUrl;\n      image.alt = file.name;\n      image.style.cssText = \"display:block;max-width:100%;max-height:70vh;margin:auto\";\n      modalBody.replaceChildren(image);\n      return;\n    }\n\n    if (contentType.startsWith(\"text/\")) {\n      const pre = document.createElement(\"pre\");\n      pre.className = \"previewcode\";\n      pre.textContent = await response.text();\n      modalBody.replaceChildren(pre);\n      return;\n    }\n\n    modalBody.textContent = \"A browser preview is not available for this format. Download the original file instead.\";\n  } catch (error) {\n    modalBody.textContent = error.message + \" You can still download the original file.\";\n  }\n}\n\ngrid.addEventListener(\"click\", event => {\n  const button = event.target.closest(\"[data-preview]\");\n  if (button) preview(button.dataset.preview);\n});\n\nsearch.addEventListener(\"input\", render);\nfilter.addEventListener(\"change\", render);\nsort.addEventListener(\"change\", render);\n\ndocument.getElementById(\"gridView\").addEventListener(\"click\", () => {\n  listMode = false;\n  document.getElementById(\"gridView\").classList.add(\"active\");\n  document.getElementById(\"listView\").classList.remove(\"active\");\n  render();\n});\ndocument.getElementById(\"listView\").addEventListener(\"click\", () => {\n  listMode = true;\n  document.getElementById(\"listView\").classList.add(\"active\");\n  document.getElementById(\"gridView\").classList.remove(\"active\");\n  render();\n});\n\nfunction closePreview() {\n  modal.classList.remove(\"open\");\n  document.body.style.overflow = \"\";\n}\ndocument.getElementById(\"closePreview\").addEventListener(\"click\", closePreview);\nmodal.addEventListener(\"click\", event => { if (event.target === modal) closePreview(); });\ndocument.addEventListener(\"keydown\", event => { if (event.key === \"Escape\") closePreview(); });\n\nupdateFormats();\nrender();\nloadFiles();\n})();";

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
  return path.split(".").pop().toUpperCase();
}

function mimeType(path) {
  const ext = path.split(".").pop().toLowerCase();
  const types = {
    pdf:"application/pdf", doc:"application/msword",
    docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ppt:"application/vnd.ms-powerpoint",
    pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",
    xls:"application/vnd.ms-excel",
    xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    csv:"text/csv", txt:"text/plain", md:"text/markdown",
    jpg:"image/jpeg", jpeg:"image/jpeg", png:"image/png", gif:"image/gif",
    webp:"image/webp", svg:"image/svg+xml", mp3:"audio/mpeg", wav:"audio/wav",
    ogg:"audio/ogg", mp4:"video/mp4", webm:"video/webm",
    m3u:"audio/x-mpegurl", m3u8:"application/vnd.apple.mpegurl", js:"text/javascript"
  };
  return types[ext] || "application/octet-stream";
}

function isPublicLibraryFile(item) {
  if (item.type !== "blob" || !item.path || item.path.startsWith(".") || item.path.includes("/.")) return false;
  if (!Number.isInteger(item.size) || item.size < 0 || item.size > MAX_FILE_BYTES) return false;
  if (ROOT_ALLOWLIST.has(item.path)) return true;
  if (!item.path.startsWith("library/")) return false;
  return ALLOWED_LIBRARY_FORMATS.has(item.path.split(".").pop().toLowerCase());
}

async function listGitHubFiles(env) {
  const cacheKey = new Request("https://fileit-internal-cache.local/api/files");
  const cache = caches.default;
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const response = await fetch(
    "https://api.github.com/repos/" + REPOSITORY + "/git/trees/" + BRANCH + "?recursive=1",
    { headers: {
      "Accept":"application/vnd.github+json",
      "User-Agent":"Fileit-Resource-Library",
      "X-GitHub-Api-Version":"2022-11-28"
    }}
  );
  if (!response.ok) {
    console.error("GitHub resource index request failed:", response.status);
    throw new Error("GitHub resource index unavailable");
  }

  const tree = await response.json();
  if (tree.truncated) throw new Error("GitHub resource index is too large");
  const files = (tree.tree || []).filter(isPublicLibraryFile).map(item => ({
    id:"github:" + item.path,
    name:item.path.split("/").pop(),
    path:item.path,
    format:fileFormat(item.path),
    mimeType:mimeType(item.path),
    size:item.size,
    source:"github",
    downloadUrl:"https://raw.githubusercontent.com/" + REPOSITORY + "/" + BRANCH + "/" +
      item.path.split("/").map(encodeURIComponent).join("/"),
    updatedAt:null
  })).sort((a,b) => a.name.localeCompare(b.name));

  if (files.length) {
    const statements = files.map(file => env.DB.prepare(
      "INSERT INTO resources (id,name,path,format,mime_type,size_bytes,source,status,updated_at) " +
      "VALUES (?1,?2,?3,?4,?5,?6,'github','approved',strftime('%Y-%m-%dT%H:%M:%fZ','now')) " +
      "ON CONFLICT(path) DO UPDATE SET name=excluded.name,format=excluded.format," +
      "mime_type=excluded.mime_type,size_bytes=excluded.size_bytes,status='approved'," +
      "updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')"
    ).bind(file.id,file.name,file.path,file.format,file.mimeType,file.size));
    await env.DB.batch(statements);
  }

  const result = json({ok:true,count:files.length,files,source:"github"});
  result.headers.set("cache-control","public, max-age=60");
  await cache.put(cacheKey,result.clone());
  return result;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/assets/fileit.js") {
      return new Response(FILE_MANAGER_JS, {
        headers: {
          "content-type":"application/javascript; charset=utf-8",
          "cache-control":"public, max-age=300",
          "x-content-type-options":"nosniff"
        }
      });
    }


    // Google Drive OAuth: state + PKCE protect the authorization flow.
    if (url.pathname === "/api/auth/google/callback") {
      if (request.method !== "GET") return json({ok:false,error:"Method not allowed"},405);
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const oauthError = url.searchParams.get("error");
      if (oauthError) return new Response("Google authorization was not completed. You may close this page.",{status:400,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store"}});
      if (!code || !state || state.length > 256) return new Response("Invalid authorization response.",{status:400});
      try {
        const pending = await env.DB.prepare(
          "SELECT state,verifier,expires_at FROM google_oauth_states WHERE state=?1"
        ).bind(state).first();
        if (!pending || Date.parse(pending.expires_at) <= Date.now()) {
          if (pending) await env.DB.prepare("DELETE FROM google_oauth_states WHERE state=?1").bind(state).run();
          return new Response("Authorization session expired or invalid. Restart from Fileit.",{status:400});
        }
        await env.DB.prepare("DELETE FROM google_oauth_states WHERE state=?1").bind(state).run();
        if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_TOKEN_ENCRYPTION_KEY) {
          return new Response("Fileit Google Drive setup is not finished. No credentials were stored.",{status:503});
        }
        const redirectUri = url.origin + "/api/auth/google/callback";
        const tokenResponse = await fetch("https://oauth2.googleapis.com/token",{
          method:"POST",
          headers:{"content-type":"application/x-www-form-urlencoded"},
          body:new URLSearchParams({
            code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,
            redirect_uri:redirectUri,grant_type:"authorization_code",code_verifier:pending.verifier
          })
        });
        const tokenData = await tokenResponse.json();
        if (!tokenResponse.ok || !tokenData.refresh_token) {
          console.error("Google OAuth token exchange failed:",tokenResponse.status,tokenData.error || "refresh token unavailable");
          return new Response("Google authorization could not be completed. Return to Fileit and retry consent.",{status:502});
        }
        const keyBytes = Uint8Array.from(atob(env.GOOGLE_TOKEN_ENCRYPTION_KEY),c=>c.charCodeAt(0));
        if (keyBytes.length !== 32) return new Response("Fileit token encryption configuration is invalid.",{status:503});
        const cryptoKey = await crypto.subtle.importKey("raw",keyBytes,{name:"AES-GCM"},false,["encrypt"]);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const encrypted = await crypto.subtle.encrypt({name:"AES-GCM",iv},cryptoKey,new TextEncoder().encode(tokenData.refresh_token));
        const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
        await env.DB.prepare(
          "INSERT INTO google_drive_credentials (id,encrypted_refresh_token,iv,created_at,updated_at) " +
          "VALUES ('primary',?1,?2,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')) " +
          "ON CONFLICT(id) DO UPDATE SET encrypted_refresh_token=excluded.encrypted_refresh_token,iv=excluded.iv,updated_at=excluded.updated_at"
        ).bind(b64(encrypted),b64(iv)).run();
        return new Response("Google Drive authorization completed. You may return to Fileit.",{
          headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}
        });
      } catch (error) {
        console.error("Google OAuth callback failed:",error);
        return new Response("Fileit could not complete Google authorization. Please retry later.",{status:500});
      }
    }

    if (url.pathname === "/api/auth/google/start") {
      if (request.method !== "POST") return json({ok:false,error:"Method not allowed"},405);
      if (!env.GOOGLE_SETUP_SECRET || request.headers.get("authorization") !== "Bearer " + env.GOOGLE_SETUP_SECRET) {
        return json({ok:false,error:"Unauthorized"},401);
      }
      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_TOKEN_ENCRYPTION_KEY) {
        return json({ok:false,error:"Google OAuth configuration is not ready."},503);
      }
      try {
        const stateBytes = crypto.getRandomValues(new Uint8Array(32));
        const verifierBytes = crypto.getRandomValues(new Uint8Array(32));
        const toB64Url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
        const state = toB64Url(stateBytes);
        const verifier = toB64Url(verifierBytes);
        const challengeDigest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier));
        const challenge = toB64Url(new Uint8Array(challengeDigest));
        await env.DB.prepare("DELETE FROM google_oauth_states WHERE expires_at < ?1").bind(new Date().toISOString()).run();
        await env.DB.prepare(
          "INSERT INTO google_oauth_states (state,verifier,expires_at) VALUES (?1,?2,?3)"
        ).bind(state,verifier,new Date(Date.now()+10*60*1000).toISOString()).run();
        const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        auth.search = new URLSearchParams({
          client_id:env.GOOGLE_CLIENT_ID,redirect_uri:url.origin+"/api/auth/google/callback",
          response_type:"code",scope:"https://www.googleapis.com/auth/drive.file",
          access_type:"offline",prompt:"consent",state,code_challenge:challenge,code_challenge_method:"S256"
        }).toString();
        return json({ok:true,authorizationUrl:auth.toString()});
      } catch (error) {
        console.error("Google OAuth start failed:",error);
        return json({ok:false,error:"Could not start Google authorization."},500);
      }
    }

    if (url.pathname === "/api/health") {
      if (request.method !== "GET") return json({ok:false,error:"Method not allowed"},405);
      try {
        const row = await env.DB.prepare("SELECT 1 AS connected").first();
        const ok = row?.connected === 1;
        return json({ok,service:"Fileit",database:ok?"connected":"unavailable",checkedAt:new Date().toISOString()},ok?200:503);
      } catch (error) {
        console.error("Fileit database health check failed:",error);
        return json({ok:false,service:"Fileit",database:"unavailable"},503);
      }
    }

    if (url.pathname === "/api/files") {
      if (request.method !== "GET") return json({ok:false,error:"Method not allowed"},405);
      try { return await listGitHubFiles(env); }
      catch (error) {
        console.error("Fileit file index failed:",error);
        return json({ok:false,error:"Unable to load the file library right now."},502);
      }
    }

    if (url.pathname.startsWith("/api/")) return json({ok:false,error:"API route not found"},404);
    return env.ASSETS.fetch(request);
  }
};
