
{
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LV = {1:["Meet it","Name it, using real things first"],2:["Know it","Tell things apart and sort them"],3:["Use it","Connect ideas, book-style questions"],4:["Exam ready","Like her test paper, fewer hints"]};
let LIB = {subjects:[], chapters:[], packs:[]}, drafts = [], shelf = [], canEdit = false, unlocked = false, SERVER = false, PUTER = false, PASSV = "", db = null, sample = null, downloads = null;
let route = {v:"home"};
const subj = id => LIB.subjects.find(s => s.id === id) || {id, name:id, icon:"📘", col:"#6b7280"};

/* ---------- views ---------- */
function go(r){ route = r; paint(); window.scrollTo(0, 0); }
function crumbs(){
  const c = [`<button data-go="home">Home</button>`];
  if (route.s) c.push(`<span>›</span><button data-go="subject" data-s="${esc(route.s)}">${esc(subj(route.s).name)}</button>`);
  if (route.v === "chapter") { const ch = allChapters().find(x => x.id === route.c); if (ch) c.push(`<span>›</span><span>${esc(ch.name)}</span>`); }
  if (route.v === "add") c.push(`<span>›</span><span>Add a chapter</span>`);
  if (route.v === "draft") c.push(`<span>›</span><span>Review draft</span>`);
  $("crumbs").innerHTML = route.v === "home" ? "" : c.join("");
}
function allChapters(){ const extra = [...shelf]; for (const d of drafts) if (d.status === "approved" && !extra.some(x => x.id === d.id)) extra.push(d); return [...LIB.chapters, ...extra.map(packToChapter)]; }
const PASS = "8f254719ebb3", LKEY = "pip-local-drafts";
function lsGet(k){ try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v){ try { localStorage.setItem(k, v); } catch (e) {} }
function canAdd(){ return !!sample && (canEdit || unlocked); }
async function sha(t){ const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
function saveLocal(){ lsSet(LKEY, JSON.stringify(drafts)); }
function cleanPack(x){ if (!x || typeof x !== "object" || !x.levels) throw new Error("bad");
  const out = {id: "f" + Date.now().toString(36), subject: LIB.subjects.some(s => s.id === x.subject) ? x.subject : LIB.subjects[0].id, chapter: String(x.chapter || "New chapter").slice(0, 80), lang: x.lang === "hi" ? "hi" : "en",
    facts: Array.isArray(x.facts) ? x.facts.map(String).slice(0, 30) : [], testTypes: Array.isArray(x.testTypes) ? x.testTypes.map(String).slice(0, 20) : [], levels: {}, created: Date.now(), status: "draft"};
  for (const n of ["1", "2", "3", "4"]) if (x.levels[n]) out.levels[n] = Gen.clean(JSON.parse(JSON.stringify(x.levels[n])));
  if (!Object.keys(out.levels).length) throw new Error("bad"); return out; }
/* ---------- website mode A: Puter (no keys; the signed-in Puter user runs the AI) ---------- */
const PKEY = "pip-local-drafts", PDIR = "pip-chapters";
let puterReady = null;
function loadPuter(){ return puterReady || (puterReady = loadScript("https://js.puter.com/v2/").then(() => { if (!window.puter) throw new Error("no puter"); return window.puter; })); }
const puterSigned = () => { try { return !!(window.puter && puter.auth.isSignedIn()); } catch (e) { return false; } };
function blockText(c){ return typeof c === "string" ? c : Array.isArray(c) ? c.map(x => typeof x === "string" ? x : x && (x.text || "")).join("") : c && c.text ? c.text : String(c || ""); }
function parseJSON(t){ try { return JSON.parse(t); } catch (e) {} const m = String(t).replace(/```json|```/g, "").match(/[\[{][\s\S]*[\]}]/); if (m) try { return JSON.parse(m[0]); } catch (e) {} return undefined; }
function puterErr(e){ const msg = String(e && (e.message || e.error && e.error.message || e.error) || e || ""); console.error("puter", e);
  if (/fund|credit|quota|limit|balance|usage/i.test(msg)) return Object.assign(new Error("The free Puter AI allowance is used up for now. Please try again later."), {code:"rate_limited"});
  if (/auth|sign|login|token/i.test(msg)) return Object.assign(new Error("Please sign in to Puter and try again."), {code:"auth"});
  return Object.assign(new Error("The AI didn't answer. Please try again."), {code:"server"}); }
async function puterAsk(input, opts = {}, json){
  const P = await loadPuter(); let prompt = typeof input === "string" ? input : (input || []).map(m => m.content).join("\n\n");
  if (opts.images && opts.images.length) { const txt = []; for (const im of opts.images.slice(0, 8)) { if (opts.signal && opts.signal.aborted) throw new Error("aborted");
      try { const f = im instanceof File ? im : new File([im], "page.jpg", {type: im.type || "image/jpeg"}); const t = await P.ai.img2txt(f); if (t) txt.push(String(t)); } catch (e) { console.warn("ocr", e); } }
    if (txt.length) prompt += "\n\nTEXT READ FROM THE PAGE PHOTOS:\n" + txt.join("\n---\n"); }
  for (let a = 0; a < 3; a++) { if (opts.signal && opts.signal.aborted) throw new Error("aborted");
    let r; try { r = await P.ai.chat(a ? prompt + "\n\nIMPORTANT: reply with valid JSON only, nothing else." : prompt, {temperature: 0.5}); } catch (e) { throw puterErr(e); }
    const t = blockText(r && r.message ? r.message.content : r); if (!json) return {text: t}; const v = parseJSON(t); if (v !== undefined) return {value: v}; }
  throw Object.assign(new Error("The AI's answer couldn't be read. Please try again."), {code:"server"}); }
const puterSample = Object.assign(async (input, opts) => ({text: (await puterAsk(input, opts, false)).text, truncated:false}), {json: async (input, opts) => (await puterAsk(input, opts, true)).value, limits: async () => ({images:true})});
function localAll(){ try { const a = JSON.parse(lsGet(PKEY) || "[]"); return Array.isArray(a) ? a.filter(x => x && x.id && x.levels) : []; } catch (e) { return []; } }
const puterDb = {doc: p => ({ set: async data => { const [col, id] = p.split("/"); if (col !== "drafts") return; const all = localAll().filter(x => x.id !== id); all.unshift(data); lsSet(PKEY, JSON.stringify(all));
      if (puterSigned()) try { await puter.fs.write(`${PDIR}/${id}.json`, JSON.stringify(data), {createMissingParents:true, overwrite:true}); } catch (e) { console.warn("cloud save", e); } },
  delete: async () => { const [col, id] = p.split("/"); if (col !== "drafts") return; lsSet(PKEY, JSON.stringify(localAll().filter(x => x.id !== id)));
      if (puterSigned()) try { await puter.fs.delete(`${PDIR}/${id}.json`); } catch (e) {} } })};
async function puterSync(){ /* bring in chapters saved from her other devices */
  try { await loadPuter(); if (!puterSigned()) return; const items = await puter.fs.readdir(PDIR).catch(() => []); const have = new Set(drafts.map(d => d.id)); let added = 0;
    for (const it of items || []) { const name = it.name || ""; if (!/\.json$/.test(name)) continue; const id = name.replace(/\.json$/, ""); if (have.has(id)) continue;
      try { const blob = await puter.fs.read(`${PDIR}/${name}`); const x = JSON.parse(await blob.text()); if (x && x.id && x.levels) { drafts.push(x); added++; } } catch (e) {} }
    if (added) { lsSet(PKEY, JSON.stringify(drafts)); paint(); } } catch (e) { console.warn("sync", e); } }
function enablePuter(){ canEdit = true; unlocked = true; db = puterDb; sample = puterSample; drafts = localAll(); drafts.sort((a, b) => (b.created || 0) - (a.created || 0)); loadPuter().then(puterSync).then(() => paint()).catch(() => {}); }

/* ---------- website mode B: talk to our own server ---------- */
let srvErr = "";
async function srv(path, opts = {}){ const r = await fetch(path, {...opts, headers:{"Content-Type":"application/json", ...(PASSV ? {"x-pass":PASSV} : {}), ...(opts.headers || {})}}); const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "The server didn't answer. Please try again."), {code: r.status === 429 ? "rate_limited" : r.status === 401 ? "bad_pass" : "server", status: r.status}); return j; }
const b64 = blob => new Promise((ok, bad) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(",")[1]); fr.onerror = bad; fr.readAsDataURL(blob); });
async function srvAsk(input, opts = {}, json){ const prompt = typeof input === "string" ? input : (input || []).map(m => m.content).join("\n\n");
  const images = []; for (const im of (opts.images || [])) images.push({mime: im.type || "image/jpeg", data: await b64(im)});
  const j = await srv("/api/ai", {method:"POST", body: JSON.stringify({pass: PASSV, prompt, images, json}), signal: opts.signal}); return j; }
const srvSample = Object.assign(async (input, opts) => ({text: (await srvAsk(input, opts, false)).text || "", truncated:false}), {json: async (input, opts) => (await srvAsk(input, opts, true)).value, limits: async () => ({images:true})});
const srvDb = {doc: p => ({ set: async data => { const [col, id] = p.split("/"); if (col !== "drafts") return; await srv("/api/chapters/" + id, {method:"PUT", body: JSON.stringify({pass: PASSV, pack: data})}); },
  delete: async () => { const [col, id] = p.split("/"); if (col !== "drafts") return; await srv("/api/chapters/" + id, {method:"DELETE", body: JSON.stringify({pass: PASSV})}); } })};
async function srvLoad(){ try { const j = await srv("/api/chapters"); const all = (j.chapters || []).filter(x => x && x.id && x.levels); shelf = all.filter(x => x.status === "approved"); if (canEdit) drafts = all; } catch (e) { console.error(e); } }
async function serverUnlock(val, fromUser){ srvErr = ""; PASSV = val; try { await srv("/api/check", {method:"POST", body: JSON.stringify({pass: val})}); } catch (e) { PASSV = ""; if (fromUser) srvErr = e.message; if (e.code === "bad_pass") lsSet("pip-pass", ""); return false; }
  lsSet("pip-pass", val); sample = srvSample; db = srvDb; canEdit = true; unlocked = true; await srvLoad(); return true; }
function packToChapter(p){ const lv = {}; for (const [n, L] of Object.entries(p.levels || {})) lv[n] = {goal:L.goal, live:{pack:p.id, n}, files:[], videos:L.video ? [{title:L.video.title, scenes:L.video.scenes, lang:p.lang}] : []}; return {id:p.id, subject:p.subject, name:p.chapter, levels:lv, mine:true}; }
function paint(){
  crumbs(); const v = $("view");
  if (route.v === "home") {
    const tiles = LIB.subjects.map(s => { const n = allChapters().filter(c => c.subject === s.id).length;
      return `<button class="tile" style="--c:${s.col}" data-go="subject" data-s="${s.id}"><span class="ic">${s.icon}</span><b>${esc(s.name)}</b><span class="sub">${n} chapter${n === 1 ? "" : "s"}</span></button>`; }).join("");
    const myd = drafts.filter(d => d.status !== "approved");
    v.innerHTML = `<h2>Pick a subject</h2><div class="grid">${tiles}</div>
    <div class="how"><div><b>1 · Worksheet first</b>Do the level's worksheets with real objects nearby.</div><div><b>2 · Then the video</b>She now recognises what she sees and can answer the "your turn" questions.</div><div><b>3 · Worksheet again</b>A day later, repeat. Move up a level when it's easy.</div></div>
    ${(sample || SERVER || PUTER) && !canAdd() ? `<div class="panel"><h3>Family member?</h3><p class="sub" style="margin:4px 0 10px">Enter the family passcode to add chapters.</p><div class="row"><input id="pass" type="password" autocomplete="off" aria-label="Family passcode" style="width:auto;flex:1"><button class="btn" id="passGo">Unlock</button></div><p class="err hide" id="passErr">That's not the passcode.</p></div>` : ""}${canAdd() ? `<div class="panel"><h3>Add a new chapter</h3><p class="sub" style="margin:4px 0 10px">Upload the chapter (PDF, photos or Word file) and, if you have it, her test paper. Pip writes level 1–4 worksheets and videos for you to check.</p><button class="btn" data-go="add">Add a chapter</button>${PUTER && !puterSigned() ? ` <button class="btn ghost" id="pSign">Sign in to Puter (loads chapters saved on other phones)</button>` : ""}
    ${canAdd() ? `<h3 style="margin-top:18px">Add from a chapter file</h3><p class="sub" style="margin:4px 0 8px">Got a “.pip.json” backup or shared file? Add it here to check it and put it on the shelf.</p><input type="file" id="fImp" accept=".json,application/json"><p class="sub" id="impMsg" aria-live="polite"></p>` : ""}
    ${myd.length ? `<h3 style="margin-top:18px">Drafts to check</h3>${myd.map(d => `<div class="row"><button class="btn ghost" data-go="draft" data-d="${esc(d.id)}">${esc(d.chapter)} · ${esc(subj(d.subject).name)}</button><span class="badge">draft</span></div>`).join("")}` : ""}</div>` : ""}`;
    if ($("passGo")) { const tryPass = async () => { const val = $("pass").value.trim().toLowerCase(); let ok = false;
      if (SERVER) { $("passGo").disabled = true; $("passGo").textContent = "Checking…"; ok = await serverUnlock(val, true); $("passGo").disabled = false; $("passGo").textContent = "Unlock"; if (ok) return paint(); $("passErr").textContent = srvErr || "That's not the passcode."; }
      else { try { ok = (await sha(val)).slice(0, 12) === PASS; } catch (e) {} if (ok) { unlocked = true; lsSet("pip-unlock", "1"); if (PUTER) enablePuter(); return paint(); } }
      $("passErr").classList.remove("hide"); };
      $("passGo").onclick = tryPass; $("pass").onkeydown = e => { if (e.key === "Enter") tryPass(); }; }
    if ($("pSign")) $("pSign").onclick = async () => { try { await loadPuter(); await puter.auth.signIn(); await puterSync(); } catch (e) {} paint(); };
    if ($("fImp")) $("fImp").onchange = async e => { const f = e.target.files[0]; if (!f) return;
      try { const pk = cleanPack(JSON.parse(await f.text())); drafts.unshift(pk); await saveDraft(pk); go({v:"draft", d:pk.id}); } catch (err) { $("impMsg").textContent = "That file couldn't be read. Ask her to send it again."; } };
  }
  if (route.v === "subject") {
    const s = subj(route.s); const chs = allChapters().filter(c => c.subject === route.s);
    v.innerHTML = `<h2>${s.icon} ${esc(s.name)}</h2><p class="sub">Each chapter has up to four levels, from "Meet it" to "Exam ready".</p>
    <div class="grid">${chs.map(c => `<button class="tile" style="--c:${s.col};min-height:120px" data-go="chapter" data-s="${s.id}" data-c="${esc(c.id)}"><b style="font-size:20px">${esc(c.name)}</b><span class="steps">${[1,2,3,4].map(n => `<i class="${c.levels[n] ? "on" : ""}"></i>`).join("")}</span><span class="sub">${Object.keys(c.levels).length} level${Object.keys(c.levels).length === 1 ? "" : "s"}${c.mine ? " · added by you" : ""}</span></button>`).join("") || `<p class="empty">No chapters yet.</p>`}</div>`;
  }
  if (route.v === "chapter") {
    const ch = allChapters().find(x => x.id === route.c); if (!ch) return go({v:"home"}); const s = subj(ch.subject);
    v.innerHTML = `<h2>${esc(ch.name)}</h2><p class="sub">Start at Level 1. Do the worksheets, then watch the video, then the worksheets again.</p>
    ${[1,2,3,4].map(n => levelCard(ch, n, s)).join("")}`;
  }
  if (route.v === "add") paintAdd(v);
  if (route.v === "draft") paintDraft(v);
}
function levelCard(ch, n, s){
  const L = ch.levels[n];
  if (!L) return `<section class="lvl" style="--c:${s.col};opacity:.65"><div class="lvl-h"><span class="lvl-n">${n}</span><div><h3>Level ${n} · ${LV[n][0]}</h3><div class="sub">Not made yet for this chapter.</div></div></div></section>`;
  const files = (L.files || []).map((f, fi) => `<div class="shelf" aria-label="Worksheet pages">${f.thumbs.map((t, i) => f.pack ? `<button data-zoom="${esc(f.pack)}|${n}|${i}" aria-label="Open page ${i + 1}"><img src="${t}" alt="Worksheet page ${i + 1}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'📄 Page '+${i + 1},style:'display:block;padding:40px 8px;text-align:center;color:#6b7280'}))"></button>` : `<button data-open="${esc(f.pdf)}|${esc(ch.name)} level ${n}|${i + 1}" aria-label="Open page ${i + 1}"><img src="${t}" alt="Worksheet page ${i + 1}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{textContent:'📄 Page '+${i + 1},style:'display:block;padding:40px 8px;text-align:center;color:#6b7280'}))"></button>`).join("")}${f.pages > f.thumbs.length ? `<span class="sub" style="align-self:center;padding:0 8px">+${f.pages - f.thumbs.length} more</span>` : ""}</div>
    <div class="row"><button class="btn" data-open="${esc(f.pdf)}|${esc(ch.name)} level ${n}|1">📄 Open worksheets</button><span class="sub">${esc(f.title)}</span></div>`).join("");
  const live = L.live ? `<div class="preview">${livePages(L.live.pack, L.live.n)}</div><div class="row"><button class="btn" data-pdf="${esc(L.live.pack)}|${n}">⬇ Download worksheets PDF</button></div>` : "";
  const vids = (L.videos || []).map((vd, i) => `<button class="btn vid" data-vid="${esc(ch.id)}|${n}|${i}">▶ ${esc(vd.title)}</button>`).join("");
  return `<section class="lvl" style="--c:${s.col}"><div class="lvl-h"><span class="lvl-n">${n}</span><div><h3>Level ${n} · ${LV[n][0]}</h3><div class="sub">${esc(L.goal || LV[n][1])}</div></div></div>${files}${live}${vids ? `<div class="row">${vids}</div>` : ""}</section>`;
}
function findPack(id){ return LIB.packs.find(p => p.id === id) || drafts.find(d => d.id === id) || shelf.find(d => d.id === id); }
function livePages(packId, n){ const p = findPack(packId); if (!p || !p.levels[n]) return ""; return p.levels[n].sheets.map((sh, i) => `<div class="pv" data-zoom="${esc(packId)}|${n}|${i}" role="button" tabindex="0" aria-label="Open sheet ${i + 1}">${Sheets.render(sh, {chapter:p.chapter, level:n})}</div>`).join(""); }

/* ---------- zoom a sheet ---------- */
function zoom(packId, n, i){ const p = findPack(packId); const sh = p && p.levels[n] && p.levels[n].sheets[i]; if (!sh) return;
  const w = Math.min(window.innerWidth - 52, 790); const sc = w / 794;
  $("zoomIn").innerHTML = `<div style="width:${w}px;height:${1123 * sc}px;overflow:hidden;margin-top:46px"><div style="transform:scale(${sc});transform-origin:0 0">${Sheets.render(sh, {chapter:p.chapter, level:n})}</div></div>`;
  $("zoom").classList.remove("hide"); }
$("zoomClose").onclick = () => $("zoom").classList.add("hide");

/* ---------- in-page PDF viewer (the Claude phone app can't open PDF files) ---------- */
let pdfTok = 0;
async function openPdf(path, title, startPage){
  const tok = ++pdfTok; $("pdfv").classList.remove("hide"); $("pdfTitle").textContent = title; $("pdfPages").innerHTML = `<p class="sub">Opening…</p>`;
  $("pdfMsg").textContent = ""; $("pdfHint").classList.toggle("hide", !!downloads);
  $("pdfSave").classList.toggle("hide", !downloads); $("pdfSave").onclick = async () => { try { const blob = await (await fetch(path)).blob(); await downloads.save({filename:(title.replace(/[^\w\u0900-\u097F .-]+/g, "_") || "worksheets") + ".pdf", data:blob}); $("pdfMsg").textContent = "Saved."; } catch (e) { $("pdfMsg").textContent = e && e.code === "declined" ? "Cancelled." : "Couldn't save here. Please try again."; } };
  try {
    await loadScript("https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js"); await loadScript("https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js");
    const data = new Uint8Array(await (await fetch(path)).arrayBuffer()); const doc = await window.pdfjsLib.getDocument({data}).promise;
    if (tok !== pdfTok) return; $("pdfPages").innerHTML = "";
    const w = Math.min(window.innerWidth - 40, 780);
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i); const v1 = pg.getViewport({scale:1}); const sc = w / v1.width * Math.min(2, window.devicePixelRatio || 1); const vp = pg.getViewport({scale:sc});
      const cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height; cv.style.cssText = `width:${w}px;display:block;margin:0 auto 12px;border:1px solid var(--line);border-radius:6px;background:#fff`;
      cv.setAttribute("aria-label", `Page ${i}`); $("pdfPages").appendChild(cv); await pg.render({canvasContext:cv.getContext("2d"), viewport:vp}).promise;
      if (tok !== pdfTok) return; if (i === startPage && i > 1) cv.scrollIntoView({block:"start"});
    }
  } catch (e) { console.error(e); $("pdfPages").innerHTML = `<p class="err">This file couldn’t be shown. Close and try again.</p>`; }
}
$("pdfClose").onclick = () => { pdfTok++; $("pdfv").classList.add("hide"); $("pdfPages").innerHTML = ""; };

/* ---------- PDF of a live pack level ---------- */
async function makePdf(packId, n, btn){
  const p = findPack(packId); if (!p) return; const old = btn.textContent; btn.textContent = "Making PDF…"; btn.disabled = true;
  try {
    await loadScript("https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js"); await loadScript("https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js");
    const host = document.createElement("div"); host.style.cssText = "position:fixed;left:-10000px;top:0;width:794px"; document.body.appendChild(host);
    const pdf = new window.jspdf.jsPDF({unit:"mm", format:"a4"}); const levels = n === "all" ? Object.keys(p.levels) : [n]; let first = true;
    for (const lv of levels) for (const sh of p.levels[lv].sheets) {
      host.innerHTML = Sheets.render(sh, {chapter:p.chapter, level:lv}); await document.fonts.ready;
      const cv = await window.html2canvas(host.firstElementChild, {scale:1.6, backgroundColor:"#ffffff", logging:false});
      if (!first) pdf.addPage(); first = false; pdf.addImage(cv.toDataURL("image/jpeg", .85), "JPEG", 0, 0, 210, 297);
    }
    host.remove(); const blob = pdf.output("blob"); const name = `${p.chapter}-level-${n}.pdf`.replace(/[^\w\u0900-\u097F .-]+/g, "_");
    if (downloads) { await downloads.save({filename:name, data:blob}); btn.textContent = "Saved"; }
    else { btn.textContent = "Download isn't available here"; }
  } catch (e) { btn.textContent = e && e.code === "declined" ? "Cancelled" : "Couldn't make the PDF"; console.error(e); }
  setTimeout(() => { btn.textContent = old; btn.disabled = false; }, 2500);
}
const loaded = {}; function loadScript(src){ return loaded[src] || (loaded[src] = new Promise((r, j) => { const s = document.createElement("script"); s.src = src; s.onload = r; s.onerror = j; document.head.appendChild(s); })); }

/* ---------- video player ---------- */
let vidToken = 0;
function speak(text, lang){ return new Promise(res => { try { if (!window.speechSynthesis || !text) return res(); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); const vs = speechSynthesis.getVoices();
  const v = vs.find(x => /^en/i.test(x.lang) && /female|samantha|zira|veena|google uk english female/i.test(x.name)) || vs.find(x => /^en/i.test(x.lang)); if (v) u.voice = v; u.rate = .85; u.volume = .8;
  const t = setTimeout(res, 1500 + text.length * 120); u.onend = u.onerror = () => { clearTimeout(t); res(); }; speechSynthesis.speak(u); } catch (e) { res(); } }); }
const wait = ms => new Promise(r => setTimeout(r, ms));
function openVideo(vd){
  $("vid").classList.remove("hide"); const tok = ++vidToken;
  if (vd.src) { $("vidIn").innerHTML = `<video src="${vd.src}" controls autoplay playsinline style="margin-top:50px"></video><p class="sub" style="text-align:center">${esc(vd.title)}</p>`; return; }
  playScenes(vd, tok);
}
async function playScenes(vd, tok){
  const sc = vd.scenes || []; const pic = (p, size) => /^(clock|hand):/.test(p || "") ? Sheets.pic(p, size * .8) : `<span class="e">${esc(p || "")}</span>`;
  const dots = k => `<div class="dots">${sc.map((_, i) => `<i class="${i === k ? "on" : ""}"></i>`).join("")}</div>`;
  for (let k = 0; k < sc.length; k++) {
    if (tok !== vidToken) return; const s = sc[k];
    if (s.ask) {
      $("vidIn").innerHTML = `<div class="scene"><div class="cap">${esc(s.ask)}</div><div class="qopts">${(s.opts || []).map((o, i) => `<button data-i="${i}">${/^(clock|hand):/.test(o) ? Sheets.pic(o, 90) : `<span class="e">${esc(o)}</span>`}${s.labels && s.labels[i] ? `<span>${esc(s.labels[i])}</span>` : ""}</button>`).join("")}</div>${dots(k)}</div>`;
      await speak(s.say || s.ask);
      const pick = await new Promise(r => { const t = setTimeout(() => r(-1), 12000); $("vidIn").querySelectorAll(".qopts button").forEach(b => b.onclick = () => { clearTimeout(t); r(+b.dataset.i); }); });
      if (tok !== vidToken) return; const bs = [...$("vidIn").querySelectorAll(".qopts button")];
      bs.forEach((b, i) => i === s.a ? b.classList.add("ok") : b.classList.add("dim"));
      await speak(pick === s.a ? "Yayy! You did it!" : (s.labels && s.labels[s.a] ? `This one: ${s.labels[s.a]}.` : "This one.")); await wait(900);
    } else {
      $("vidIn").innerHTML = `<div class="scene"><div class="big">${/^(clock|hand):/.test(s.pic || "") ? Sheets.pic(s.pic, 150) : esc(s.pic || "")}</div><div class="cap">${esc(s.text)}</div>${dots(k)}</div>`;
      await speak(s.say || s.text); await wait(1300);
    }
  }
  if (tok !== vidToken) return;
  $("vidIn").innerHTML = `<div class="scene"><div class="big">⭐</div><div class="cap">All done!</div><div class="row" style="justify-content:center"><button class="btn" id="again">▶ Watch again</button></div></div>`;
  speak("All done! Well done!"); $("again").onclick = () => openVideo(vd);
}
function closeVideo(){ vidToken++; try { speechSynthesis.cancel(); } catch (e) {} $("vidIn").innerHTML = ""; $("vid").classList.add("hide"); }
$("vidClose").onclick = closeVideo;

/* ---------- add a chapter ---------- */
let job = null;
function paintAdd(v){
  if (!canAdd()) { v.innerHTML = `<p class="empty">Adding chapters is for family members. Sign in to Claude and enter the family passcode on the home page.</p>`; return; }
  v.innerHTML = `<h2>Add a chapter</h2><p class="sub">Pip reads the chapter and writes levels 1–4: worksheets in the same style as the others, plus a short video for each level. You check everything before it goes on the shelf.</p>
  <div class="panel"><label for="fCh">The chapter (PDF, photos of the pages, or a Word file)</label><input type="file" id="fCh" multiple accept=".pdf,.docx,.txt,image/*">
  <label for="fPa">Her test paper or sample questions (optional, but it makes Level 4 match the exam)</label><input type="file" id="fPa" multiple accept=".pdf,.docx,.txt,image/*">
  <label for="fHint">Anything Pip should know? (optional)</label><textarea id="fHint" rows="2" placeholder="e.g. She knows numbers to 10. Keep Hindi words in Hindi."></textarea>
  <div class="row" style="margin-top:14px"><button class="btn" id="goGen">Make the worksheets</button><button class="btn ghost hide" id="stopGen">Stop</button></div>
  <div id="genMsg" class="prog hide" aria-live="polite"><span class="spin"></span><span id="genStep"></span></div><p class="err hide" id="genErr"></p>
  <p class="sub" style="margin-top:12px">${PUTER ? "Takes about 3–6 minutes. Keep this page open until it's done. The first time, it asks you to sign in to a free Puter account (this runs the AI)." : SERVER ? "Takes about 3–6 minutes. Keep this page open until it's done." : "Takes about 2–4 minutes. Uses your Claude plan, so there's no extra cost."}</p></div>`;
  $("goGen").onclick = startGen; if (PUTER) loadPuter().catch(() => {});
}
async function startGen(){
  const cf = [...$("fCh").files], pf = [...$("fPa").files]; $("genErr").classList.add("hide");
  if (!cf.length) { $("genErr").textContent = "Choose the chapter file first."; $("genErr").classList.remove("hide"); return; }
  if (PUTER) { try { if (!window.puter) await loadPuter(); if (!puterSigned()) { $("genStep").textContent = "Signing in to Puter…"; $("genMsg").classList.remove("hide"); await puter.auth.signIn(); puterSync(); } }
    catch (e) { $("genMsg").classList.add("hide"); $("genErr").textContent = "Puter sign-in didn't finish. Tap “Make the worksheets” again and sign in (it's free)."; $("genErr").classList.remove("hide"); return; } }
  $("genMsg").classList.remove("hide"); $("genStep").textContent = "Getting ready…";
  try { await loadScript("https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js"); await loadScript("https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js"); await loadScript("https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js"); } catch (e) {}
  const ac = new AbortController(); job = ac; $("goGen").disabled = true; $("stopGen").classList.remove("hide"); $("genMsg").classList.remove("hide");
  $("stopGen").onclick = () => ac.abort();
  try {
    const pack = await Gen.generate({sample, chapterFiles:cf, paperFiles:pf, hint:$("fHint").value.trim(), signal:ac.signal, onStep:t => $("genStep").textContent = t});
    drafts.unshift(pack); await saveDraft(pack); go({v:"draft", d:pack.id});
  } catch (e) {
    console.error(e); $("genMsg").classList.add("hide"); $("goGen").disabled = false; $("stopGen").classList.add("hide");
    $("genErr").textContent = ac.signal.aborted ? "Stopped." : e && e.code === "rate_limited" ? "The AI is busy right now. Please try again in a few minutes." : e && e.code === "not_granted" ? "AI access was not allowed for this page." : (e && e.message) || "Something went wrong. Please try again.";
    $("genErr").classList.remove("hide");
  }
}
function paintDraft(v){
  const p = drafts.find(d => d.id === route.d); if (!p) return go({v:"home"}); const s = subj(p.subject);
  v.innerHTML = `<h2>${esc(p.chapter)}</h2><p><span class="badge ${p.status === "approved" ? "ok" : ""}">${p.status === "approved" ? "on your shelf" : "draft"}</span> <span class="sub">${esc(s.name)} · tap a page to see it large. Check every answer before she uses it.</span></p>
  <div class="row"><select id="dSubj" aria-label="Subject" style="width:auto">${LIB.subjects.map(x => `<option value="${x.id}" ${x.id === p.subject ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
  <input id="dName" value="${esc(p.chapter)}" aria-label="Chapter name" style="width:auto;flex:1"></div>
  ${[1,2,3,4].map(n => { const L = p.levels[n]; if (!L) return "";
    return `<section class="lvl" style="--c:${s.col}"><div class="lvl-h"><span class="lvl-n">${n}</span><div><h3>Level ${n} · ${LV[n][0]}</h3><div class="sub">${esc(L.goal)}</div></div></div>
    <div class="preview">${livePages(p.id, n) || `<p class="empty">No sheets came out for this level. Try "Write again".</p>`}</div>
    <div class="row"><button class="btn" data-pdf="${esc(p.id)}|${n}">⬇ PDF</button>${L.video ? `<button class="btn vid" data-dvid="${n}">▶ ${esc(L.video.title)}</button>` : ""}<button class="btn ghost" data-regen="${n}">Write again</button></div></section>`; }).join("")}
  <div class="panel"><div class="row"><button class="btn" id="dOk">${p.status === "approved" ? "On the shelf ✓" : "Looks good: put it on the shelf"}</button>${canEdit && !SERVER && !PUTER ? `<button class="btn ghost" id="dCopy">Copy pack data</button>` : canEdit ? `<button class="btn ghost" id="dSend">Save a backup copy</button>` : `<button class="btn ghost" id="dSend">Save a backup copy</button>`}<button class="btn ghost" id="dDel">Delete</button></div>
  <p class="sub">${PUTER ? "Putting it on the shelf adds it to its subject, with its worksheets and videos. It's saved on this phone and in your Puter account. Tap “Save a backup copy” too, to keep a file of it." : SERVER ? "Putting it on the shelf adds it to its subject for everyone who opens this website, with its worksheets and videos." : canEdit ? "On the shelf, it shows up for everyone who opens this page signed in. For the website, copy the pack data and send it to Claude in the chat." : "Putting it on the shelf adds it to its subject on this phone, with its worksheets and videos. Tap “Save a backup copy” too: if the phone or app is reset, you can add the chapter back from that file, or send it on WhatsApp to share it."}</p><p class="sub" id="dMsg" aria-live="polite"></p></div>`;
  $("dSubj").onchange = e => { p.subject = e.target.value; saveDraft(p); paint(); };
  $("dName").onchange = e => { p.chapter = e.target.value.trim() || p.chapter; saveDraft(p); };
  if ($("dOk")) $("dOk").onclick = async () => { p.status = "approved"; await saveDraft(p); paint(); };
  if ($("dSend")) $("dSend").onclick = async () => { const blob = new Blob([JSON.stringify(p)], {type:"application/json"}); const name = (p.chapter.replace(/[^\w\u0900-\u097F .-]+/g, "_") || "chapter") + ".pip.json";
    try { if (!downloads) throw new Error("no"); await downloads.save({filename:name, data:blob}); $("dMsg").textContent = "Saved “" + name + "”. Keep it safe, or send it on WhatsApp to share."; } catch (e) { $("dMsg").textContent = e && e.code === "declined" ? "Cancelled." : "Couldn't save the file here."; } };
  if ($("dCopy")) $("dCopy").onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(p)); $("dMsg").textContent = "Copied. Paste it in the chat with Claude."; } catch (e) { $("dMsg").textContent = "Copy isn't allowed here."; } };
  $("dDel").onclick = () => { $("dMsg").innerHTML = `Delete this draft? <button class="btn ghost" id="dDel2">Yes, delete</button>`; $("dDel2").onclick = async () => { drafts = drafts.filter(d => d.id !== p.id); if (!canEdit) { saveLocal(); return go({v:"home"}); } shelf = shelf.filter(d => d.id !== p.id); try { db && await db.doc("drafts/" + p.id).delete(); } catch (e) {} try { db && await db.doc("shelf/" + p.id).delete(); } catch (e) {} go({v:"home"}); }; };
  v.querySelectorAll("[data-dvid]").forEach(b => b.onclick = () => openVideo(p.levels[b.dataset.dvid].video));
  v.querySelectorAll("[data-regen]").forEach(b => b.onclick = async () => { const n = b.dataset.regen; b.textContent = "Writing…"; b.disabled = true;
    try { const L = await sample.json(`Rewrite level ${n} of this worksheet pack with different, clearer questions. Same JSON shape as the input level. Facts: ${JSON.stringify(p.facts || [])}. Current level: ${JSON.stringify(p.levels[n])}. Formats allowed: ${Sheets.TYPES.join(", ")}. Return JSON only.`, {modelTier:"complex"});
      p.levels[n] = Gen.clean(L || {}); await saveDraft(p); paint(); } catch (e) { b.textContent = "Couldn't rewrite"; } });
}
async function saveDraft(p){ if (!canEdit || !db) { saveLocal(); return; } const data = JSON.parse(JSON.stringify(p)); try { await db.doc("drafts/" + p.id).set(data); } catch (e) { console.error(e); }
  if (p.status === "approved") { try { await db.doc("shelf/" + p.id).set(data); shelf = shelf.filter(d => d.id !== p.id).concat([data]); } catch (e) { console.error(e); } } }

/* ---------- clicks ---------- */
document.addEventListener("click", e => {
  const g = e.target.closest("[data-go]"); if (g) { const r = {v:g.dataset.go}; if (g.dataset.s) r.s = g.dataset.s; if (g.dataset.c) r.c = g.dataset.c; if (g.dataset.d) r.d = g.dataset.d; if (r.v === "chapter" && !r.s) r.s = route.s; return go(r); }
  const op = e.target.closest("[data-open]"); if (op) { const [p, t, i] = op.dataset.open.split("|"); return openPdf(p, t, +i); }
  const z = e.target.closest("[data-zoom]"); if (z) { const [p, n, i] = z.dataset.zoom.split("|"); return zoom(p, n, +i); }
  const pd = e.target.closest("[data-pdf]"); if (pd) { const [p, n] = pd.dataset.pdf.split("|"); return makePdf(p, n, pd); }
  const vb = e.target.closest("[data-vid]"); if (vb) { const [c, n, i] = vb.dataset.vid.split("|"); const ch = allChapters().find(x => x.id === c); return openVideo(ch.levels[n].videos[+i]); }
});
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeVideo(); $("zoom").classList.add("hide"); $("pdfClose").click(); } if (e.key === "Enter" && e.target.matches(".pv")) e.target.click(); });

/* ---------- load ---------- */
$("view").innerHTML = `<p class="sub">Loading the shelf…</p>`;
fetch("library.json").then(r => r.json()).then(d => { LIB = d; paint(); }).catch(() => { $("view").innerHTML = `<p class="err">The shelf couldn't load. Please reload the page.</p>`; });
(async () => {
  if (!window.claude) { try { const h = await Promise.race([fetch("api/health").then(r => r.ok ? r.json() : null), wait(4000).then(() => null)]); SERVER = !!(h && h.ok); } catch (e) { SERVER = false; } PUTER = !SERVER; }
  if (PUTER) { downloads = {save: async ({filename, data}) => { const u = URL.createObjectURL(data); const a = document.createElement("a"); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }};
    if (lsGet("pip-unlock") === "1") enablePuter(); if (LIB.subjects.length) paint(); return; }
  if (SERVER) { downloads = {save: async ({filename, data}) => { const u = URL.createObjectURL(data); const a = document.createElement("a"); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }};
    const saved = lsGet("pip-pass"); if (!(saved && await serverUnlock(saved, false))) await srvLoad(); if (LIB.subjects.length) paint(); return; }
  try { sample = await window.claude?.use?.("sample"); } catch (e) { sample = null; }
  try { downloads = await window.claude?.use?.("downloads"); } catch (e) { downloads = null; }
  if (!window.claude) downloads = {save: async ({filename, data}) => { const u = URL.createObjectURL(data); const a = document.createElement("a"); a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }}; /* plain website: normal browser download */
  try { db = await window.claude?.use?.("db");
    const rows = snap => [...(snap.docs || snap)].map(d => typeof d.data === "function" ? d.data() : d.data || d).filter(x => x && x.id && x.levels);
    if (db) {
      try { const snap = await Promise.race([db.collection("shelf").get(), wait(10000).then(() => null)]); if (snap) shelf = rows(snap); } catch (e) { shelf = []; }
      try { const snap = await Promise.race([db.collection("drafts").get(), wait(10000).then(() => { throw new Error("timeout"); })]);
        drafts = rows(snap); drafts.sort((a, b) => (b.created || 0) - (a.created || 0)); canEdit = true; } catch (e) { canEdit = false; drafts = []; } }
  } catch (e) { db = null; }
  if (!canEdit) { unlocked = lsGet("pip-unlock") === "1"; try { const loc = JSON.parse(lsGet(LKEY) || "[]"); if (Array.isArray(loc)) drafts = loc.filter(x => x && x.id && x.levels); } catch (e) {} }
  if (LIB.subjects.length) paint();
})();
}
