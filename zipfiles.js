/* Lets the site use worksheets and videos that were uploaded as zip files.
   If files/pdf/X.pdf is missing, it is read from files/pdf/pip-worksheets.zip;
   if files/video/X.mp4 is missing, from files/video/pip-videos.zip. */
(function () {
  const ZIPS = {"files/pdf/": "pip-worksheets.zip", "files/video/": "pip-videos.zip"};
  const TYPES = {pdf: "application/pdf", mp4: "video/mp4", jpg: "image/jpeg"};
  const zips = {}; let lib = null;
  const origFetch = window.fetch.bind(window);
  function jszip() {
    return lib || (lib = new Promise((ok, bad) => { const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"; s.onload = () => ok(window.JSZip); s.onerror = bad; document.head.appendChild(s); }));
  }
  function split(url) {
    const clean = decodeURIComponent(String(url).replace(location.origin + location.pathname.replace(/[^/]*$/, ""), "").split("?")[0]);
    for (const dir in ZIPS) if (clean.startsWith(dir)) return {dir, name: clean.slice(dir.length)};
    return null;
  }
  async function fromZip(url) {
    const p = split(url); if (!p) throw new Error("not a shelf file");
    if (!zips[p.dir]) zips[p.dir] = (async () => { const J = await jszip(); const r = await origFetch(p.dir + ZIPS[p.dir]); if (!r.ok) throw new Error("zip missing"); return J.loadAsync(await r.arrayBuffer()); })();
    const z = await zips[p.dir]; const f = z.file(p.name) || z.file(Object.keys(z.files).find(k => k.split("/").pop() === p.name) || "");
    if (!f) throw new Error("not in zip: " + p.name);
    const ext = p.name.split(".").pop().toLowerCase();
    return new Blob([await f.async("arraybuffer")], {type: TYPES[ext] || "application/octet-stream"});
  }
  window.fetch = async function (input, init) {
    const url = typeof input === "string" ? input : input && input.url;
    if (url && split(url)) { const r = await origFetch(input, init).catch(() => null); if (r && r.ok) return r;
      const b = await fromZip(url); return new Response(b, {status: 200, headers: {"Content-Type": b.type}}); }
    return origFetch(input, init);
  };
  /* videos: if the mp4 itself is missing, swap in the copy from the zip */
  document.addEventListener("error", e => {
    const v = e.target; if (!v || v.tagName !== "VIDEO" || v.dataset.zip) return; const src = v.getAttribute("src"); if (!src || !split(src)) return;
    v.dataset.zip = "1"; const note = document.createElement("p"); note.className = "sub"; note.style.textAlign = "center"; note.textContent = "Loading the video…"; v.after(note);
    fromZip(src).then(b => { v.src = URL.createObjectURL(b); note.textContent = "Tap ▶ to play."; v.play().then(() => note.remove()).catch(() => {}); })
      .catch(() => { note.textContent = "This video couldn't be loaded."; });
  }, true);
})();
