(() => {
"use strict";

const RAW = "https://raw.githubusercontent.com/pranavjovan1/yt-playback-enhancer/main/";
const initialFiles = [
  { id:"github:YT-enhancer-v2.3.js", name:"YT-enhancer-v2.3.js", format:"JS", size:18417, downloadUrl:RAW+"YT-enhancer-v2.3.js" },
  { id:"github:english_video_playlist_updated.m3u", name:"english_video_playlist_updated.m3u", format:"M3U", size:5842, downloadUrl:RAW+"english_video_playlist_updated.m3u" }
];
let files = initialFiles;
let listMode = false;

const grid = document.getElementById("fileGrid");
if (!grid) return;

const search = document.getElementById("searchInput");
const filter = document.getElementById("typeFilter");
const sort = document.getElementById("sortSelect");
const count = document.getElementById("resultCount");
const modal = document.getElementById("previewModal");
const modalTitle = document.getElementById("modalTitle");
const modalBody = document.getElementById("modalBody");

const bytes = n => {
  const size = Number(n) || 0;
  if (size < 1024) return size + " B";
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + " KB";
  if (size < 1024 * 1024 * 1024) return (size / 1024 / 1024).toFixed(1) + " MB";
  return (size / 1024 / 1024 / 1024).toFixed(2) + " GB";
};
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
}[char]));

function updateFormats() {
  const selected = filter.value;
  const formats = [...new Set(files.map(file => file.format).filter(Boolean))].sort();
  filter.innerHTML = '<option value="all">All file types</option>' +
    formats.map(format => '<option value="' + esc(format) + '">' + esc(format) + '</option>').join("");
  filter.value = formats.includes(selected) ? selected : "all";
}

function render() {
  const term = search.value.trim().toLowerCase();
  let rows = files.filter(file => {
    const matchesSearch = (file.name + " " + file.path + " " + file.format).toLowerCase().includes(term);
    const matchesFormat = filter.value === "all" || file.format === filter.value;
    return matchesSearch && matchesFormat;
  });

  if (sort.value === "name") rows.sort((a,b) => a.name.localeCompare(b.name));
  else if (sort.value === "oldest") rows.sort((a,b) => String(a.updatedAt || "").localeCompare(String(b.updatedAt || "")));
  else rows.sort((a,b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")) || a.name.localeCompare(b.name));

  count.textContent = rows.length + " " + (rows.length === 1 ? "file" : "files");
  grid.classList.toggle("list", listMode);

  grid.innerHTML = rows.length ? rows.map(file => {
    const previewable = ["JS","M3U","M3U8","TXT","MD","CSV","PDF","PNG","JPG","JPEG","GIF","WEBP","SVG"].includes(file.format);
    return '<article class="filecard">' +
      '<div class="fileicon">' + esc(file.format || "FILE") + '</div>' +
      '<div class="fileinfo"><div class="filename">' + esc(file.name) + '</div>' +
      '<div class="filemeta"><span>' + esc(file.format || "File") + '</span><span>·</span><span>' + bytes(file.size) + '</span></div></div>' +
      '<div class="fileactions">' +
      (previewable ? '<button class="btn smallbtn primary" type="button" data-preview="' + esc(file.id) + '">Preview</button>' : '') +
      '<a class="btn smallbtn" href="' + esc(file.downloadUrl) + '" download="' + esc(file.name) + '" rel="noopener">Download</a>' +
      '</div></article>';
  }).join("") : '<div class="empty">No files match your search. Try another name or file type.</div>';
}

async function loadFiles() {
  try {
    const response = await fetch("/api/files", { headers: { "Accept": "application/json" } });
    if (!response.ok) throw new Error("File index unavailable");
    const data = await response.json();
    if (!data.ok || !Array.isArray(data.files)) throw new Error("Invalid file index");
    files = data.files;
    updateFormats();
    render();
  } catch (error) {
    console.warn("Fileit is using its built-in file list:", error);
    count.textContent = files.length + " files · offline list";
  }
}

async function preview(id) {
  const file = files.find(item => item.id === id);
  if (!file) return;

  modalTitle.textContent = file.name;
  modalBody.textContent = "Loading preview…";
  modal.classList.add("open");
  document.body.style.overflow = "hidden";

  try {
    const response = await fetch(file.downloadUrl);
    if (!response.ok) throw new Error("Could not load preview (" + response.status + ").");
    const format = file.format;
    const contentType = response.headers.get("content-type") || "";

    if (format === "JS" || format === "TXT" || format === "MD" || format === "CSV") {
      const pre = document.createElement("pre");
      pre.className = "previewcode";
      pre.textContent = await response.text();
      modalBody.replaceChildren(pre);
      return;
    }

    if (format === "M3U" || format === "M3U8") {
      const text = await response.text();
      let title = "Untitled entry";
      const entries = [];
      text.split(/\r?\n/).forEach(line => {
        const value = line.trim();
        if (!value) return;
        if (value.startsWith("#EXTINF:")) title = value.slice(value.indexOf(",") + 1).trim() || "Untitled entry";
        else if (!value.startsWith("#")) {
          try {
            const url = new URL(value);
            if (url.protocol === "https:" || url.protocol === "http:") entries.push({ title, url: url.href });
          } catch {}
          title = "Untitled entry";
        }
      });
      modalBody.innerHTML = entries.length
        ? entries.map((entry,index) => '<div class="playlistitem"><strong>' + (index+1) + '. ' + esc(entry.title) + '</strong><a href="' + esc(entry.url) + '" target="_blank" rel="noopener noreferrer">' + esc(entry.url) + '</a></div>').join("")
        : '<p class="notice">No valid web stream entries were found.</p>';
      const note = document.createElement("p");
      note.className = "notice";
      note.textContent = entries.length + " entries. The preview does not automatically play streams.";
      modalBody.append(note);
      return;
    }

    if (format === "PDF") {
      const frame = document.createElement("iframe");
      frame.title = "PDF preview";
      frame.src = file.downloadUrl;
      frame.style.cssText = "width:100%;height:70vh;border:0;background:white";
      modalBody.replaceChildren(frame);
      return;
    }

    if (["PNG","JPG","JPEG","GIF","WEBP","SVG"].includes(format)) {
      const image = document.createElement("img");
      image.src = file.downloadUrl;
      image.alt = file.name;
      image.style.cssText = "display:block;max-width:100%;max-height:70vh;margin:auto";
      modalBody.replaceChildren(image);
      return;
    }

    if (contentType.startsWith("text/")) {
      const pre = document.createElement("pre");
      pre.className = "previewcode";
      pre.textContent = await response.text();
      modalBody.replaceChildren(pre);
      return;
    }

    modalBody.textContent = "A browser preview is not available for this format. Download the original file instead.";
  } catch (error) {
    modalBody.textContent = error.message + " You can still download the original file.";
  }
}

grid.addEventListener("click", event => {
  const button = event.target.closest("[data-preview]");
  if (button) preview(button.dataset.preview);
});

search.addEventListener("input", render);
filter.addEventListener("change", render);
sort.addEventListener("change", render);

document.getElementById("gridView").addEventListener("click", () => {
  listMode = false;
  document.getElementById("gridView").classList.add("active");
  document.getElementById("listView").classList.remove("active");
  render();
});
document.getElementById("listView").addEventListener("click", () => {
  listMode = true;
  document.getElementById("listView").classList.add("active");
  document.getElementById("gridView").classList.remove("active");
  render();
});

function closePreview() {
  modal.classList.remove("open");
  document.body.style.overflow = "";
}
document.getElementById("closePreview").addEventListener("click", closePreview);
modal.addEventListener("click", event => { if (event.target === modal) closePreview(); });
document.addEventListener("keydown", event => { if (event.key === "Escape") closePreview(); });

updateFormats();
render();
loadFiles();
})();