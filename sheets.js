/* Worksheet engine: turns a lesson-pack sheet (data) into one A4 page (794x1123 px).
   Used by the app (preview, draft PDFs) and by the build script (baked PDFs). */
(function (root) {
  const INK = "#1f2937", ORANGE = "#ea580c";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  const STAR = f => `<svg width="64" height="64" viewBox="0 0 72 72" aria-hidden="true"><path d="M36 4 L45 26 L68 27 L50 42 L56 66 L36 53 L16 66 L22 42 L4 27 L27 26 Z" fill="${f}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>${f === "none" ? "" : `<circle cx="30" cy="36" r="3" fill="${INK}"/><circle cx="42" cy="36" r="3" fill="${INK}"/><path d="M30 44 Q36 49 42 44" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`}</svg>`;

  function clock(h, m, size, opts) {
    opts = opts || {};
    const c = 50, nums = [];
    for (let i = 1; i <= 12; i++) { const a = (i * 30 - 90) * Math.PI / 180; nums.push(`<text x="${(c + Math.cos(a) * 36).toFixed(1)}" y="${(c + Math.sin(a) * 36 + 4.5).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" font-family="Andika, sans-serif" fill="${INK}">${i}</text>`); }
    let hands = "";
    if (!opts.empty) {
      const ha = ((h % 12) * 30 + m * 0.5 - 90) * Math.PI / 180, ma = (m * 6 - 90) * Math.PI / 180;
      hands = `<line x1="50" y1="50" x2="${(c + Math.cos(ha) * 22).toFixed(1)}" y2="${(c + Math.sin(ha) * 22).toFixed(1)}" stroke="#dc2626" stroke-width="6" stroke-linecap="round"/>`
            + `<line x1="50" y1="50" x2="${(c + Math.cos(ma) * 32).toFixed(1)}" y2="${(c + Math.sin(ma) * 32).toFixed(1)}" stroke="#2563eb" stroke-width="4" stroke-linecap="round"/>`;
    }
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="clock"><circle cx="50" cy="50" r="46" fill="#fff" stroke="${INK}" stroke-width="4"/>${nums.join("")}${hands}<circle cx="50" cy="50" r="3.5" fill="${INK}"/></svg>`;
  }
  function hand(kind, size) {
    const long = kind === "long";
    return `<svg width="${size}" height="${size * 0.6}" viewBox="0 0 100 60" role="img" aria-label="${long ? "long hand" : "short hand"}"><line x1="10" y1="30" x2="${long ? 90 : 50}" y2="30" stroke="${long ? "#2563eb" : "#dc2626"}" stroke-width="${long ? 7 : 10}" stroke-linecap="round"/><circle cx="10" cy="30" r="7" fill="${INK}"/></svg>`;
  }
  /* pic: emoji text | "clock:H:MM" | "clock:empty" | "hand:short" | "hand:long" */
  function pic(p, size) {
    if (!p) return "";
    if (p.startsWith("clock:")) { if (p === "clock:empty") return clock(0, 0, size * 1.25, {empty: true}); const [, h, m] = p.split(":"); return clock(+h, +m, size * 1.25); }
    if (p.startsWith("hand:")) return hand(p.slice(5), size * 1.4);
    return `<span style="font-size:${size}px;line-height:1.05;font-family:'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif">${esc(p)}</span>`;
  }
  const num = (n, s = 48) => `<div style="width:${s}px;height:${s}px;border-radius:50%;border:3px solid ${INK};display:flex;align-items:center;justify-content:center;font-size:${s * .55}px;font-weight:700;flex-shrink:0">${n}</div>`;
  const BADGE = `<div style="position:absolute;top:-15px;left:14px;background:${ORANGE};color:#fff;font-size:17px;font-weight:700;padding:1px 11px;border-radius:999px">Look!</div>`;
  const ICON = {
    circle: `<ellipse cx="22" cy="17" rx="19" ry="13" fill="none" stroke="${ORANGE}" stroke-width="4"/>`,
    tick: `<rect x="6" y="3" width="30" height="28" rx="5" fill="none" stroke="${ORANGE}" stroke-width="4"/><path d="M12 17 L19 24 L32 9" fill="none" stroke="${ORANGE}" stroke-width="4" stroke-linecap="round"/>`,
    line: `<circle cx="6" cy="17" r="5" fill="${ORANGE}"/><circle cx="38" cy="17" r="5" fill="${ORANGE}"/><line x1="6" y1="17" x2="38" y2="17" stroke="${ORANGE}" stroke-width="4"/>`,
    write: `<path d="M8 30 L12 18 L32 2 L40 10 L20 26 Z" fill="none" stroke="${ORANGE}" stroke-width="4" stroke-linejoin="round"/>`,
  };
  const TICON = {circle: "circle", truefalse: "circle", match: "line", order: "write", wordbank: "write", tick: "tick", clockdraw: "write"};

  function frame(sheet, ctx, body) {
    const b = sheet.banner || {};
    return `<div class="ws-page" style="width:794px;height:1123px;box-sizing:border-box;padding:44px 48px;background:#fff;font-family:Andika,'Noto Sans Devanagari',sans-serif;color:#111827;display:flex;flex-direction:column;gap:16px;overflow:hidden">
<div style="display:flex;justify-content:space-between;align-items:center;height:64px;flex-shrink:0"><div style="font-size:18px;font-weight:700;color:#374151;border:2px solid #9ca3af;border-radius:999px;padding:7px 18px">${esc(ctx.chapter)} · Level ${esc(ctx.level)} · ${esc(sheet.code || "")}</div><div style="display:flex;align-items:center;gap:8px"><span style="font-size:16px;color:#374151">Pip</span>${STAR("#fde68a")}</div></div>
<div style="height:128px;flex-shrink:0;box-sizing:border-box;background:#f3f4f6;border-radius:22px;padding:12px 26px;display:flex;align-items:center;gap:24px">${b.pic ? `<div style="flex-shrink:0">${pic(b.pic, 84)}</div>` : ""}<div style="font-size:${(b.text || "").length > 46 ? 30 : 36}px;font-weight:700;line-height:1.2">${esc(b.text || sheet.title || "")}</div></div>
<div style="display:flex;align-items:center;gap:12px;flex-shrink:0"><svg width="44" height="34" viewBox="0 0 44 34" aria-hidden="true">${ICON[TICON[sheet.t] || "circle"]}</svg><div style="font-size:27px;font-weight:700;line-height:1.2">${esc(sheet.instr || "")}</div></div>
<div style="flex:1;min-height:0;display:flex;flex-direction:column;justify-content:flex-start">${body}</div>
<div style="height:76px;flex-shrink:0;box-sizing:border-box;border:3px dashed ${INK};border-radius:22px;display:flex;align-items:center;justify-content:center;gap:20px">${STAR("none")}<div style="font-size:36px;font-weight:700">All done!</div>${STAR("none")}</div>
<div style="font-size:14.5px;line-height:1.4;color:#4b5563;flex-shrink:0"><b>For the grown-up:</b> ${esc(sheet.note || "Read every question aloud. She answers by pointing or circling.")}</div></div>`;
  }
  const box = (inner, w, h, look, extra) => `<div style="position:relative;width:${w}px;height:${h}px;flex-shrink:0;box-sizing:border-box;border:${look ? `6px solid ${ORANGE}` : "3px solid #9ca3af"};border-radius:18px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;${extra || ""}">${look ? BADGE : ""}${inner}</div>`;
  const optInner = (o, ps, big) => `${o.pic && /^(clock|hand):/.test(o.pic) ? pic(o.pic, big || ps) : pic(o.pic, ps)}${o.label ? `<div style="font-size:${!o.pic ? 30 : o.label.length > 14 ? 18 : 22}px;font-weight:700;line-height:1.1;text-align:center;padding:0 4px">${esc(o.label)}</div>` : ""}`;

  /* ---- templates ---- */
  function tCircle(s) {
    const items = s.items, n = items.length, avail = 600, gap = 12;
    const hasQ = items.some(it => it.q);
    const rowH = Math.min(hasQ ? 190 : 160, Math.floor((avail - gap * (n - 1)) / n));
    const qh = hasQ ? Math.min(40, Math.round(rowH * .24)) : 0;
    const rows = items.map((it, i) => {
      const qp = it.qpic ? 170 : 0, k = it.opts.length, W = 698 - 48 - 14 - (qp ? qp + 12 : 0), bw = Math.floor((W - 12 * (k - 1)) / k), bh = rowH - qh - (hasQ ? 4 : 0);
      const ps = Math.max(30, Math.min(64, bh * .42));
      const opts = it.opts.map((o, j) => {
        const right = i === 0 && j === it.a;
        const big = Math.min((bh - (o.label ? 30 : 10)) / (o.pic && o.pic.startsWith('hand') ? 0.9 : 1.25), (bw - 16) / (o.pic && o.pic.startsWith('hand') ? 1.4 : 1.25));
        return box(optInner(o, ps, big), bw, bh, false, right ? `border:6px solid ${ORANGE};border-radius:999px;` : "");
      }).join("");
      return `<div style="position:relative;display:flex;gap:14px;align-items:flex-start;height:${rowH}px">${num(i + 1, 44)}<div style="display:flex;flex-direction:column;gap:4px;flex:1">${it.q ? `<div style="font-size:${Math.min(24, qh * .7)}px;font-weight:700;height:${qh}px;line-height:${qh}px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(it.q)}${i === 0 ? ` <span style="background:${ORANGE};color:#fff;font-size:15px;padding:1px 9px;border-radius:999px;vertical-align:middle">Look!</span>` : ""}</div>` : ""}<div style="display:flex;gap:12px">${qp ? `<div style="width:${qp}px;height:${bh}px;flex-shrink:0;background:#f3f4f6;border-radius:18px;display:flex;align-items:center;justify-content:center">${pic(it.qpic, (bh - 12) / 1.25)}</div>` : ""}${opts}</div></div></div>`;
    });
    return `<div style="display:flex;flex-direction:column;gap:${gap}px">${rows.join("")}</div>`;
  }
  function tTrueFalse(s) {
    const L = s.labels || ["True", "False"], items = s.items, n = items.length, rowH = Math.min(140, Math.floor((560 - 12 * (n - 1)) / n));
    return `<div style="display:flex;flex-direction:column;gap:12px">${items.map((it, i) => {
      const yes = `<div style="width:96px;height:62px;box-sizing:border-box;border:${i === 0 && it.a ? `6px solid ${ORANGE}` : "3px solid #9ca3af"};border-radius:999px;display:flex;align-items:center;justify-content:center;gap:4px;font-size:21px;font-weight:700"><span style="color:#16a34a">✓</span>${esc(L[0])}</div>`;
      const no = `<div style="width:96px;height:62px;box-sizing:border-box;border:${i === 0 && !it.a ? `6px solid ${ORANGE}` : "3px solid #9ca3af"};border-radius:999px;display:flex;align-items:center;justify-content:center;gap:4px;font-size:21px;font-weight:700"><span style="color:#dc2626">✗</span>${esc(L[1])}</div>`;
      return `<div style="display:flex;gap:14px;align-items:center;height:${rowH}px">${num(i + 1, 44)}${box(pic(it.pic, Math.min(60, rowH * .5)), 120, rowH, i === 0)}<div style="flex:1;font-size:24px;font-weight:700;line-height:1.25">${esc(it.text)}</div><div style="display:flex;flex-direction:column;gap:8px">${yes}${no}</div></div>`;
    }).join("")}</div>`;
  }
  function tMatch(s) {
    const pairs = s.pairs, n = pairs.length, order = s.right || pairs.map((_, i) => (i + 1) % n);
    const rowH = Math.min(170, Math.floor((560 - 16 * (n - 1)) / n)), bw = 230;
    const big = (rowH - 40) / 1.25;
    const L = pairs.map((p, i) => box(optInner(p.l, Math.min(56, rowH * .42), p.l.label ? big : (rowH - 16) / 1.25), bw, rowH, i === 0)).join("");
    const R = order.map(k => box(optInner(pairs[k].r, Math.min(56, rowH * .42), big), bw, rowH, false)).join("");
    const H = n * rowH + (n - 1) * 16, xL = 0, xR = 698 - 2 * bw;
    const dots = pairs.map((_, i) => `<circle cx="10" cy="${i * (rowH + 16) + rowH / 2}" r="8" fill="${INK}"/>`).join("") + order.map((_, j) => `<circle cx="${xR - 10}" cy="${j * (rowH + 16) + rowH / 2}" r="8" fill="${INK}"/>`).join("");
    const j0 = order.indexOf(0);
    const look = `<line x1="10" y1="${rowH / 2}" x2="${xR - 10}" y2="${j0 * (rowH + 16) + rowH / 2}" stroke="${ORANGE}" stroke-width="6" stroke-linecap="round"/>`;
    return `<div style="display:flex;align-items:flex-start;height:${H}px"><div style="display:flex;flex-direction:column;gap:16px">${L}</div><svg width="${xR}" height="${H}" style="flex-shrink:0">${look}${dots}</svg><div style="display:flex;flex-direction:column;gap:16px">${R}</div></div>`;
  }
  function tOrder(s) {
    const steps = s.steps, show = s.show || steps.map((_, i) => i).reverse(), n = steps.length, rowH = Math.min(150, Math.floor((560 - 14 * (n - 1)) / n));
    return `<div style="display:flex;flex-direction:column;gap:14px">${show.map((k, i) => {
      const filled = k === 0;
      const nb = `<div style="width:84px;height:84px;flex-shrink:0;box-sizing:border-box;border:${filled ? `6px solid ${ORANGE}` : "3px dashed #6b7280"};border-radius:16px;display:flex;align-items:center;justify-content:center;font-size:46px;font-weight:700">${filled ? 1 : ""}</div>`;
      return `<div style="display:flex;gap:16px;align-items:center;height:${rowH}px">${nb}${box(pic(steps[k].pic, Math.min(64, rowH * .5)), 150, rowH, false)}<div style="flex:1;font-size:25px;font-weight:700;line-height:1.25">${esc(steps[k].text)}</div></div>`;
    }).join("")}</div>`;
  }
  function tWordbank(s) {
    const bank = `<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;border:3px solid #9ca3af;border-radius:16px;padding:10px;margin-bottom:14px">${s.bank.map(b => `<div style="display:flex;align-items:center;gap:6px;border:2px solid #d1d5db;border-radius:12px;padding:4px 12px">${pic(b.pic, 30)}<span style="font-size:24px;font-weight:700">${esc(b.w)}</span></div>`).join("")}</div>`;
    const n = s.items.length, rowH = Math.min(120, Math.floor((440 - 12 * (n - 1)) / n));
    const rows = s.items.map((it, i) => {
      const parts = it.s.split("___");
      const blank = i === 0 ? `<span style="display:inline-block;min-width:120px;border-bottom:4px solid ${ORANGE};color:${ORANGE};text-align:center">${esc(it.a)}</span>` : `<span style="display:inline-block;width:150px;border-bottom:3px solid ${INK}"></span>`;
      return `<div style="display:flex;gap:14px;align-items:center;height:${rowH}px">${num(i + 1, 44)}${box(pic(it.pic, Math.min(52, rowH * .5)), 110, rowH, i === 0)}<div style="flex:1;font-size:26px;font-weight:700;line-height:1.5">${esc(parts[0])}${blank}${esc(parts[1] || "")}</div></div>`;
    }).join("");
    return bank + `<div style="display:flex;flex-direction:column;gap:12px">${rows}</div>`;
  }
  function tTick(s) {
    const cols = s.cols, n = s.rows.length, rowH = Math.min(110, Math.floor((470) / (n + 1)));
    const cw = 150, lw = 698 - cw * cols.length;
    const head = `<div style="display:flex;height:${rowH}px;border-bottom:3px solid ${INK}"><div style="width:${lw}px"></div>${cols.map(c => `<div style="width:${cw}px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:22px;font-weight:700">${pic(c.pic, 36)}${esc(c.label)}</div>`).join("")}</div>`;
    const rows = s.rows.map((r, i) => `<div style="display:flex;height:${rowH}px;align-items:center;border-bottom:2px solid #d1d5db"><div style="width:${lw}px;display:flex;align-items:center;gap:12px">${pic(r.pic, 40)}<span style="font-size:25px;font-weight:700">${esc(r.label)}</span>${i === 0 ? ` <span style="background:${ORANGE};color:#fff;font-size:15px;padding:1px 9px;border-radius:999px">Look!</span>` : ""}</div>${cols.map((_, j) => `<div style="width:${cw}px;display:flex;justify-content:center"><div style="width:54px;height:54px;box-sizing:border-box;border:4px solid ${INK};border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:40px;color:${ORANGE};font-weight:700">${i === 0 && j === r.a ? "✓" : ""}</div></div>`).join("")}</div>`).join("");
    return `<div style="display:flex;flex-direction:column">${head}${rows}</div>`;
  }
  function tClockDraw(s) {
    const n = s.items.length, cw = Math.floor((698 - 20 * (n - 1)) / n), sz = Math.min(250, cw - 20);
    return `<div style="display:flex;gap:20px;justify-content:center;margin-top:20px">${s.items.map((it, i) => `<div style="position:relative;width:${cw}px;box-sizing:border-box;border:${i === 0 ? `6px solid ${ORANGE}` : "3px solid #9ca3af"};border-radius:20px;padding:16px 6px;display:flex;flex-direction:column;align-items:center;gap:12px">${i === 0 ? BADGE : ""}<div style="font-size:30px;font-weight:700">${esc(it.label)}</div>${i === 0 ? clock(it.h, it.m, sz) : clock(0, 0, sz, {empty: true})}</div>`).join("")}</div>
<div style="display:flex;gap:30px;justify-content:center;margin-top:26px;font-size:20px;font-weight:700">${hand("short", 60)}<span style="align-self:center">short = hour (red)</span>${hand("long", 60)}<span style="align-self:center">long = minute (blue)</span></div>`;
  }
  const T = {circle: tCircle, truefalse: tTrueFalse, match: tMatch, order: tOrder, wordbank: tWordbank, tick: tTick, clockdraw: tClockDraw};
  function render(sheet, ctx) {
    const f = T[sheet.t]; if (!f) return frame(sheet, ctx, `<p style="font-size:24px">Unknown sheet type: ${esc(sheet.t)}</p>`);
    try { return frame(sheet, ctx, f(sheet)); } catch (e) { return frame(sheet, ctx, `<p style="font-size:22px;color:#b91c1c">This sheet could not be drawn (${esc(e.message)}).</p>`); }
  }
  root.Sheets = {render, pic, clock, esc, TYPES: Object.keys(T)};
})(typeof window !== "undefined" ? window : globalThis);
