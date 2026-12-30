/* Lesson-pack generator: reads an uploaded chapter (+ optional test paper) and asks Claude for a level 1-4 pack. */
(function (root) {
  const RULES = `You make worksheets for a Standard 2 girl in India who is borderline autistic and is just learning to read.
An adult reads everything aloud to her. She answers by pointing, circling, ticking or drawing a line, not by writing sentences.
Rules for every sheet:
- One idea per sheet. Exactly 3 or 4 items. The FIRST item is the worked "Look!" example (it is shown already answered).
- Level 1 "Meet it": name the thing, the most concrete ideas only, 2 options.
- Level 2 "Know it": tell things apart and sort them, 2 options.
- Level 3 "Use it": connect ideas, the book's own question types (order, match, fill the gap), 2-3 options.
- Level 4 "Exam ready": the exact formats of the school test paper (if one is given), always 3 options, fewer hints.
- Short sentences (under 9 words). Kind, calm tone. Never trick questions. Vary where the right answer sits.
- Pictures are a SINGLE emoji that clearly shows the thing (or "clock:H:MM" for a clock face, "hand:short"/"hand:long" for clock hands). Put the word in "label".
- Every sheet has a "note" for the grown-up: how to teach it with real objects first, and the answers.
- Use the chapter's own language: Hindi chapters keep the Hindi words in Devanagari; instructions ("instr") are always in simple English.
Sheet formats (field "t"):
1. circle: {"t":"circle","items":[{"q":"question (optional)","opts":[{"pic":"🌞","label":"summer"},...],"a":0}]}   a = index of the right option.
2. truefalse: {"t":"truefalse","labels":["True","False"],"items":[{"pic":"🐦","text":"statement","a":true}]}
3. match: {"t":"match","pairs":[{"l":{"pic":"🐱","label":"cat"},"r":{"pic":"","label":"meow"}}],"right":[2,0,1]}   right = order the right column is shown in (a shuffle of the pair indexes; pair 0 is the Look example).
4. order: {"t":"order","steps":[{"pic":"🌱","text":"first step"},...],"show":[1,2,0]}   steps in the true order; show = the shuffled order on the page.
5. wordbank: {"t":"wordbank","bank":[{"w":"word","pic":"🌳"}],"items":[{"s":"sentence with ___ gap","a":"word","pic":"🌳"}]}
6. tick: {"t":"tick","cols":[{"label":"Morning","pic":"🌞"},{"label":"Night","pic":"🌙"}],"rows":[{"label":"Wake up","pic":"🌅","a":0}]}
7. clockdraw (time chapters only): {"t":"clockdraw","items":[{"label":"3 o'clock","h":3,"m":0}]}
Every sheet also has: "code" (short like "A1"), "title", "banner":{"pic":"emoji","text":"one simple sentence that teaches the idea"}, "instr":"one short instruction", "note".`;

  const PLAN_SCHEMA = `Return JSON only:
{"subject":"english|maths|evs|hindi|computer","chapter":"chapter name","lang":"en|hi",
 "facts":["10-25 short true facts from the chapter, in the chapter's language, simplest first"],
 "testTypes":["question formats found in the test paper, e.g. circle with 3 pictures, match, true/false; empty if no paper"],
 "levels":{"1":{"goal":"one line","sheets":["what sheet 1 teaches (format)","sheet 2","sheet 3"]},"2":{...},"3":{...},"4":{...}}}`;

  const LEVEL_SCHEMA = n => `Write level ${n} now. Return JSON only:
{"goal":"one line","sheets":[ 3 or 4 sheet objects in the formats above ],
 "video":{"title":"short title","scenes":[ 4-6 scenes: {"pic":"emoji","text":"caption under 7 words","say":"what the voice says"} then 1-2 quiz scenes {"ask":"question","opts":["emoji","emoji"],"labels":["word","word"],"a":0,"say":"question spoken"} ]}}
Use only facts that are in the chapter. Sheet codes for this level: start with "${n}-".`;

  async function readFiles(files, onStep) {
    const out = {text: "", images: []};
    for (const f of files) {
      const name = f.name.toLowerCase();
      if (name.endsWith(".pdf")) {
        onStep && onStep(`Reading ${f.name}…`);
        const pdf = await root.pdfjsLib.getDocument({data: new Uint8Array(await f.arrayBuffer())}).promise;
        for (let i = 1; i <= pdf.numPages; i++) {
          const pg = await pdf.getPage(i); const tc = await pg.getTextContent();
          out.text += `\n[${f.name} p${i}] ` + tc.items.map(t => t.str).join(" ");
          if (out.images.length < 12) {
            const vp = pg.getViewport({scale: 1.3}); const cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
            await pg.render({canvasContext: cv.getContext("2d"), viewport: vp}).promise;
            out.images.push(await new Promise(r => cv.toBlob(r, "image/jpeg", .72)));
          }
        }
      } else if (name.endsWith(".docx")) {
        onStep && onStep(`Reading ${f.name}…`);
        const r = await root.mammoth.extractRawText({arrayBuffer: await f.arrayBuffer()}); out.text += `\n[${f.name}] ` + r.value;
      } else if (/\.(jpe?g|png|webp|heic)$/.test(name) || (f.type || "").startsWith("image/")) {
        if (out.images.length < 12) out.images.push(await shrink(f));
      } else if (/\.(txt|md)$/.test(name)) out.text += `\n[${f.name}] ` + await f.text();
    }
    out.text = out.text.slice(0, 30000); return out;
  }
  async function shrink(f) {
    try { const bmp = await createImageBitmap(f); const s = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement("canvas"); cv.width = bmp.width * s; cv.height = bmp.height * s; cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
      return await new Promise(r => cv.toBlob(r, "image/jpeg", .75)); } catch (e) { return f; }
  }
  /* keep only well-formed sheets */
  function clean(level) {
    const ok = Root => Root && typeof Root === "object";
    const T = root.Sheets.TYPES; const sheets = (level.sheets || []).filter(s => ok(s) && T.includes(s.t)).filter(s => {
      if (s.t === "circle" || s.t === "truefalse" || s.t === "clockdraw") return Array.isArray(s.items) && s.items.length >= 2;
      if (s.t === "match") { if (!Array.isArray(s.pairs) || s.pairs.length < 2) return false; const r = s.right; if (!Array.isArray(r) || r.length !== s.pairs.length || new Set(r).size !== r.length) s.right = s.pairs.map((_, i) => (i + 1) % s.pairs.length); return true; }
      if (s.t === "order") { if (!Array.isArray(s.steps) || s.steps.length < 2) return false; const r = s.show; if (!Array.isArray(r) || r.length !== s.steps.length) s.show = s.steps.map((_, i) => i).reverse(); return true; }
      if (s.t === "wordbank") return Array.isArray(s.bank) && Array.isArray(s.items) && s.items.length >= 2;
      if (s.t === "tick") return Array.isArray(s.cols) && Array.isArray(s.rows) && s.rows.length >= 2;
      return false;
    }).map(s => { if (s.items) s.items = s.items.slice(0, 5); if (s.t === "circle") s.items.forEach(it => { it.opts = (it.opts || []).slice(0, 3); if (!(it.a >= 0 && it.a < it.opts.length)) it.a = 0; }); return s; });
    const v = level.video && Array.isArray(level.video.scenes) ? {title: String(level.video.title || "Video"), scenes: level.video.scenes.filter(ok).slice(0, 8)} : null;
    return {goal: String(level.goal || ""), sheets, video: v};
  }
  async function generate({sample, chapterFiles, paperFiles, hint, onStep, signal}) {
    const lim = await sample.limits().catch(() => ({}));
    onStep("Reading the chapter…"); const ch = await readFiles(chapterFiles, onStep);
    const pp = paperFiles.length ? (onStep("Reading the test paper…"), await readFiles(paperFiles, onStep)) : {text: "", images: []};
    let imgs = lim && lim.images ? [...ch.images.slice(0, 8), ...pp.images.slice(0, 4)] : [];
    if (!ch.text.trim() && !imgs.length) throw new Error("I couldn't read any text from these files. Try a PDF, or clear photos of the pages.");
    const src = `CHAPTER TEXT:\n${ch.text || "(see the page photos)"}\n\nTEST PAPER TEXT:\n${pp.text || "(none)"}\n${hint ? "\nNOTE FROM THE PARENT: " + hint : ""}`;
    onStep("Planning the four levels…");
    const opt = {modelTier: "complex", signal}; if (imgs.length) opt.images = imgs;
    const plan = await sample.json(`${RULES}\n\n${src}\n\nFirst, plan the chapter. ${PLAN_SCHEMA}`, opt);
    const pack = {id: "u" + Date.now().toString(36), subject: plan.subject || "evs", chapter: plan.chapter || "New chapter", lang: plan.lang || "en", facts: plan.facts || [], testTypes: plan.testTypes || [], levels: {}, created: Date.now(), status: "draft"};
    for (const n of ["1", "2", "3", "4"]) {
      onStep(`Writing level ${n} of 4…`);
      const L = await sample.json(`${RULES}\n\nCHAPTER: ${pack.chapter}\nFACTS:\n- ${pack.facts.join("\n- ")}\nTEST PAPER FORMATS: ${pack.testTypes.join("; ") || "none given"}\nPLAN FOR THIS LEVEL: ${JSON.stringify((plan.levels || {})[n] || {})}\n${hint ? "NOTE FROM THE PARENT: " + hint + "\n" : ""}\n${LEVEL_SCHEMA(n)}`, {modelTier: "complex", signal});
      pack.levels[n] = clean(L || {});
    }
    return pack;
  }
  root.Gen = {generate, clean};
})(window);
