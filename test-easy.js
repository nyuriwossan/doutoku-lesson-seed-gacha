/* かんたんモード：全内容項目 × 全「どんな話」 × 全「気になること」の総当たりと、画面の通し確認 */
const fs = require("fs"), vm = require("vm");
const html = fs.readFileSync(__dirname + "/index.html", "utf8");
const script = html.split("<script>")[1].split("</script>")[0];
const sb = { console, Math, JSON, Object, Array, String, Number, Set };
vm.createContext(sb); vm.runInContext(script.split("/* ===== ENGINE-END ===== */")[0], sb);
const S = new Proxy({}, { get: (_, n) => vm.runInContext(String(n), sb) });
let pass = 0, fail = 0;
const t = (name, bad) => { const l = Array.isArray(bad) ? [...new Set(bad)] : bad ? [] : ["false"]; if (!l.length) { pass++; console.log("OK  " + name); } else { fail++; console.error(`NG  ${name}（${l.length}件）\n    ` + l.slice(0, 6).join("\n    ")); } };
const ids = S.CONTENT_ITEMS.map(c => c.id), fams = ["reason", "position", "condition"];

/* 1) 言葉の表の抜け漏れ */
t("22の内容項目すべてに素材がある", ids.length === 22 && ids.every(i => { const b = S.ITEM_BANK[i]; return b && b.plain && b.text && b.theme && b.T && b.V && b.hook && fams.every(f => b.q[f].length === 2); }));
t("内容項目の文は「〜こと。」で終わる", ids.filter(i => !/こと。$/.test(S.ITEM_BANK[i].text)));
t("ねらいの部品がそのままつながる（〜う＋とする）", ids.filter(i => !/[うよ]$/.test(S.ITEM_BANK[i].V)));
t("すべての発問に、専用の予想される反応が2つある", ids.flatMap(i => fams.flatMap(f => S.ITEM_BANK[i].q[f].map((_, k) => S.REACTIONS[i][f][k] && S.REACTIONS[i][f][k].length === 2 ? null : i + f + k))).concat(fams.flatMap(f => S.EASY_MOVES[f].map(m => S.MOVE_REACTIONS[m] ? null : m))).filter(Boolean));
t("気になることのすべてに支援がある", S.EASY_WORRIES.map(w => w.id).filter(i => !(S.EASY_SUPPORTS[i] || []).length));
t("発問の重複がない", (() => { const q = ids.flatMap(i => fams.flatMap(f => S.ITEM_BANK[i].q[f])); return q.filter((x, i) => q.indexOf(x) !== i); })());
t("気になることの対応先が実在する", S.EASY_WORRIES.flatMap(w => w.tend.filter(x => !S.CLASS_TENDENCIES.includes(x)).concat(w.avoid.filter(x => !S.AVOIDED_ACTIVITIES.includes(x)), S.CONCERNS.some(c => c.id === w.concern) ? [] : [w.concern])));
t("話の種類が実在する", S.EASY_TYPES.map(x => x.id).filter(x => !S.MATERIAL_TYPES.some(m => m.id === x)));
t("すべての活動に、ふだんの言い方がある", S.ACTIVITIES.map(a => a.id).filter(a => !S.EASY_ACTIVITY[a]));
t("配慮が要る内容項目に専用の配慮事項がある", ["C11", "C13", "C14", "C16", "C17", "C18", "D19", "D21", "D22"].filter(i => !S.ITEM_BANK[i].care));

/* 2) 総当たり */
const bad = { q: [], act: [], refl: [], time: [], polite: [], undef: [], own: [], confess: [], grade: [], sermon: [], react: [], quiet: [], avoid: [], leak: [], redraw: [] };
let n = 0;
for (let rep = 0; rep < 3; rep++) for (const item of ids) for (const ty of S.EASY_TYPES) for (const w of S.EASY_WORRIES) {
  const e = { on: true, grade: 1 + (n % 3), type: ty.id, item, worry: w.id, material: "" }, key = `${item}/${ty.id}/${w.id}`;
  const plans = S.generateEasyPlans(e), b = S.ITEM_BANK[item];
  if (new Set(plans.map(p => p.question.text)).size !== 3 || new Set(plans.map(p => p.family)).size !== 3) bad.q.push(key);
  if (new Set(plans.map(p => p.activity.id)).size !== 3) bad.act.push(key + plans.map(p => p.activity.id));
  if (new Set(plans.map(p => p.reflection.id)).size !== 3) bad.refl.push(key);
  const re = S.regenerateEasyPlan(e, plans, rep); if (re.question.text === plans[rep].question.text || re.family !== plans[rep].family || plans.some((p, j) => j !== rep && p.activity.id === re.activity.id)) bad.redraw.push(key);
  for (const p of plans.concat([re])) {
    n++;
    const d = S.proDoc(e, p), x = S.proText(e, p);
    if (d.rows.reduce((s, r) => s + r.min, 0) !== 50) bad.time.push(key);
    const m = x.match(/.{0,12}(です|ます|ません|ください|ですか|ましょう)[。、」]/); if (m) bad.polite.push(m[0]);
    const u = x.match(/.{0,8}(undefined|null|NaN|\{|\}|。。|、。).{0,8}/); if (u) bad.undef.push(key + u[0]);
    if (!x.includes(b.text) || !x.includes(b.theme)) bad.own.push(key);
    if (/あなたの(経験|体験|家族)|自分の(経験|体験)を(書|話)/.test(x)) bad.confess.push(key);
    if (/評価規準|おおむね満足|[ABC]と判断|到達度/.test(x) || !x.includes("個人内評価")) bad.grade.push(key);
    if (S.reactionsFor(e, p).length !== 3) bad.react.push(key + p.question.text);
    if (!p.sermon.ok) bad.sermon.push(p.question.text + p.sermon.messages);
    if (S.QUIET_ITEMS.includes(item) && /判断するために|実行が難しい|負担|判断が変わる/.test(p.question.text + d.rows.map(r => r.act.join("") + r.note.join("") + r.q.join("")).join("") + d.shakes + d.sub)) bad.quiet.push(key + p.activity.id + p.reflection.id);
    const a = S.ACTIVITIES.find(k => k.id === p.activity.id);
    if ((w.avoid.includes("長文記述") && a.writingLoad === "high") || (w.id === "heavy" && a.talkLevel === "high") || a.requires.includes("付箋") || a.requires.includes("生徒用端末")) bad.avoid.push(key + a.id);
    if (!ty.story && /主人公|登場人物/.test(x)) bad.leak.push(key + x.match(/.{10}(主人公|登場人物).{8}/)[0]);
  }
}
console.log(`    検査した案：${n}件`);
t("3案の問いと切り口がすべて違う", bad.q);
t("3案の活動がすべて違う", bad.act);
t("3案の振り返りがすべて違う", bad.refl);
t("1案だけ引き直すと、同じ切り口の別の問いになる", bad.redraw);
t("時間の合計が50分と一致する", bad.time);
t("指導案の文体が常体でそろう", bad.polite);
t("置き換え漏れ・空欄・二重句点がない", bad.undef);
t("選んだ内容項目の文と主題名が必ず入る", bad.own);
t("個人的な体験の告白を求めない", bad.confess);
t("数値・段階による評価の言葉が出ず、個人内評価と明記する", bad.grade);
t("どの案にも、発問に合った反応が付く", bad.react);
t("説教化防止チェックに掛かる問いがない", bad.sermon);
t("感じ方を扱う内容項目に、判断や負担を問う言葉が出ない", bad.quiet);
t("気になることに合わない活動、特別な道具が要る活動が出ない", bad.avoid);
t("物語でない教材に「主人公」が出ない", bad.leak);
t("AIへの依頼文が全種類作れる", S.AI_TASKS.filter(a => { const r = S.buildAiRequest(a.id, "骨子"); return !r.includes(a.title) || !r.endsWith("骨子") || /undefined/.test(r) || !r.includes("個人内評価"); }).map(a => a.id));
t("おまかせは、実在する内容項目を返す", S.EASY_TYPES.filter(x => !ids.includes(S.omakaseItem(x.id))).map(x => x.id));

/* 3) 画面の通し（jsdom） */
const { JSDOM } = require("jsdom");
const errors = [];
const open = seed => new JSDOM(html, { runScripts: "dangerously", url: "https://example.github.io/gacha/", beforeParse(w) { w.scrollTo = () => {}; w.print = () => { w.printed = true; }; w.addEventListener("error", e => errors.push(e.message)); if (seed) w.localStorage.setItem("doutoku-tane-gacha-draft-v1", seed); } });
const dom = open(), w = dom.window, doc = w.document;
const qa = (s, r = doc) => [...r.querySelectorAll(s)], click = e => e.dispatchEvent(new (e.ownerDocument.defaultView).Event("click", { bubbles: true }));
const by = (s, x) => qa(s).find(b => b.textContent.trim() === x);
const jargon = [], look = () => { if (/内容項目(?!の番号)|ねらい|発問|道徳的|多面的|葛藤|見取り|終末/.test(doc.getElementById("app").textContent)) jargon.push(w.APP_STATE.screen); };
let taps = 0; const tap = e => { taps++; click(e); look(); };
click(doc.getElementById("easy-start"));
tap(by(".easy-btn", "2年")); tap(by(".easy-btn", "迷って選ぶ話")); tap(doc.querySelector("[data-easy-item='B8']")); tap(by(".easy-btn", "きれいごとで終わる"));
t("4回押すと3案が出る", taps === 4 && qa(".easy-card").length === 3);
t("選ぶ画面に専門用語を出さない", jargon);
const others = w.APP_STATE.plans.slice(1).map(p => p.question.text).join();
click(qa("[data-easy-redraw='0']")[0]);
t("1案だけ引き直しても、ほかの案は変わらない", w.APP_STATE.plans.slice(1).map(p => p.question.text).join() === others);
click(qa("[data-easy-adopt='1']")[0]);
t("できあがり画面に指導案の言葉が出る", ["主題設定の理由", "本時のねらい", "中心発問", "学習指導過程", "評価の視点", "Ｂ".normalize("NFKC") + "(8)"].filter(x => !doc.querySelector(".pro-doc").textContent.includes(x)));
const mat = doc.getElementById("easy-material"); mat.value = "<b>試し</b>"; mat.dispatchEvent(new w.Event("input", { bubbles: true }));
t("教材名を入れると、メモと依頼文の両方に入る", doc.getElementById("pro-view").textContent.includes("「<b>試し</b>」") && doc.getElementById("ai-pre").textContent.includes("「<b>試し</b>」"));
const before = doc.getElementById("ai-pre").textContent;
click(by("[data-ai-task]", "ワークシートを作る"));
t("頼む内容を変えると依頼文も変わる", doc.getElementById("ai-pre").textContent !== before && doc.getElementById("ai-pre").textContent.includes("ワークシート"));
click(doc.getElementById("btn-save-draft"));
const saved = w.localStorage.getItem("doutoku-tane-gacha-draft-v1");
const d2 = open(saved).window.document; click(d2.getElementById("easy-resume"));
t("保存した続きを開ける", !!d2.querySelector(".pro-doc") && d2.querySelector(".pro-doc").textContent.includes("試し"));
const old = JSON.parse(saved); delete old.easy; old.selectedPlanIndex = null; old.edited = null;
const d3 = open(JSON.stringify(old)).window.document; click(d3.getElementById("easy-resume"));
t("前の版で保存した下書きも開ける", qa(".plan-card", d3).length === 3);
click(doc.getElementById("easy-edit"));
t("細かく直す画面へ移れる", doc.body.textContent.includes("授業のタネの編集"));
click(qa("[data-nav='output']")[0]);
t("くわしいモードの出力にもAI欄が出る", !!doc.getElementById("btn-copy-ai") && doc.getElementById("ai-pre").textContent.includes(w.APP_STATE.edited.question));
t("画面のエラーがない", errors);
console.log(`\nかんたんモード: ${pass} passed / ${fail} failed`);
process.exit(fail ? 1 : 0);
