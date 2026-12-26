// Shared helpers & chrome for /tools/* — zero build step, 100% client-side.
(function () {
  // Apply persisted theme ASAP to avoid flash
  try {
    const th = localStorage.getItem("theme");
    if (th === "dark" || th === "light") document.documentElement.dataset.theme = th;
  } catch {}
})();

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function fmtBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 o";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, "0");
  return `${m}:${s}`;
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

let toastTimer;
export function toast(msg) {
  let el = document.getElementById("tool-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "tool-toast";
    el.className = "toast";
    el.setAttribute("role", "status");
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("is-show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-show"), 2200);
}

export async function copyText(text, label = "Copié !") {
  try {
    await navigator.clipboard.writeText(text);
    toast(label);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    toast(label);
  }
}

export function bindDropzone(zoneEl, inputEl, onFiles) {
  const handle = (files) => {
    const list = [...(files || [])];
    if (list.length) onFiles(list);
  };
  zoneEl.addEventListener("click", (e) => {
    if (e.target !== inputEl) inputEl.click();
  });
  zoneEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      inputEl.click();
    }
  });
  inputEl.addEventListener("change", () => {
    handle(inputEl.files);
    inputEl.value = "";
  });
  ["dragenter", "dragover"].forEach((ev) =>
    zoneEl.addEventListener(ev, (e) => {
      e.preventDefault();
      zoneEl.classList.add("is-over");
    })
  );
  ["dragleave", "drop"].forEach((ev) =>
    zoneEl.addEventListener(ev, (e) => {
      e.preventDefault();
      zoneEl.classList.remove("is-over");
    })
  );
  zoneEl.addEventListener("drop", (e) => handle(e.dataTransfer.files));
}

const scriptCache = new Map();
export function loadScript(src) {
  if (scriptCache.has(src)) return scriptCache.get(src);
  const p = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Impossible de charger ${src}`));
    document.head.appendChild(s);
  });
  scriptCache.set(src, p);
  return p;
}

let pdfjsPromise;
export function loadPdfJs() {
  if (pdfjsPromise) return pdfjsPromise;
  pdfjsPromise = (async () => {
    const ver = "4.10.38";
    const mod = await import(`https://cdn.jsdelivr.net/npm/pdfjs-dist@${ver}/build/pdf.min.mjs`);
    const workerUrl = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${ver}/build/pdf.worker.min.mjs`;
    // Convert CDN worker to same-origin Blob URL to prevent cross-origin Worker SecurityError
    try {
      const resp = await fetch(workerUrl);
      const blob = new Blob([await resp.text()], { type: "text/javascript" });
      mod.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
    } catch {
      mod.GlobalWorkerOptions.workerSrc = workerUrl;
    }
    return mod;
  })();
  return pdfjsPromise;
}

export function initToolPage({ title = "", isHub = false } = {}) {
  const rootPrefix = isHub ? ".." : "../..";
  const hubHref = isHub ? "./" : "../";

  const header = document.createElement("header");
  header.className = "topbar";
  header.innerHTML = `
    <div class="topbar-inner">
      <nav class="crumb" aria-label="Fil d'Ariane">
        <a href="${rootPrefix}/" class="brand-mark" title="Retour au portfolio">H</a>
        <a href="${rootPrefix}/">Portfolio</a>
        <span class="crumb-sep">/</span>
        ${isHub ? `<span class="crumb-cur">Daily Tools</span>` : `<a href="${hubHref}">Daily Tools</a><span class="crumb-sep">/</span><span class="crumb-cur">${esc(title)}</span>`}
      </nav>
      <div class="topbar-right">
        <span class="pill-local" title="Tout tourne dans votre navigateur : aucun fichier n'est envoyé sur un serveur">100 % local</span>
        <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Changer de thème">
          <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
          <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
        </button>
      </div>
    </div>`;
  document.body.prepend(header);

  const footer = document.createElement("footer");
  footer.className = "tool-footer";
  footer.innerHTML = `
    <span>Traitement 100 % côté client — aucun upload, aucun tracker.</span>
    <span><a href="${hubHref}">Daily Tools</a> · <a href="${rootPrefix}/">Hakim Redjem</a></span>`;
  document.body.append(footer);

  const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;
  const currentTheme = () => document.documentElement.dataset.theme || (systemDark() ? "dark" : "light");
  $("#theme-toggle").addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
  });
}

export function bindTabs(container = document) {
  const buttons = $$(".tabs .tab", container);
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      buttons.forEach((b) => b.classList.toggle("is-active", b === btn));
      $$(".tab-pane", container).forEach((p) => p.classList.toggle("is-active", p.dataset.pane === target));
    });
  });
}
