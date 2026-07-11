/* 道徳授業のタネガチャ エンジンスモークテスト */
const fs = require("fs");
const vm = require("vm");

const html = fs.readFileSync(__dirname + "/index.html", "utf8");
const scriptAll = html.split("<script>")[1].split("</script>")[0];

/* 1) 全スクリプトの構文チェック（DOM部含む） */
new vm.Script(scriptAll);
console.log("OK  構文チェック（全スクリプト）");

/* 2) エンジン部のみ実行 */
const engine = scriptAll.split("/* ===== ENGINE-END ===== */")[0];
const sandbox = { console, Math, JSON, Object, Array, String, Number, Set };
vm.createContext(sandbox);
vm.runInContext(engine, sandbox);
const S = new Proxy({}, { get: (_, name) => vm.runInContext(String(name), sandbox) });

let pass = 0, fail = 0;
function t(name, cond) {
  if (cond) { pass++; console.log("OK  " + name); }
  else { fail++; console.error("NG  " + name); }
}

/* ---- 27-1 基本データ ---- */
t("内容項目が22件", S.CONTENT_ITEMS.length === 22);
t("内容項目: A=5, B=4, C=9, D=4", ["A", "B", "C", "D"].map(a => S.CONTENT_ITEMS.filter(c => c.area === a).length).join(",") === "5,4,9,4");
t("教材タイプが仕様の12種", S.MATERIAL_TYPES.length === 12);
t("発問系統が3系統", S.ROUTE_FAMILIES.length === 3);
t("各系統に発問ムーブが3つ以上", S.ROUTE_FAMILIES.every(f => S.QUESTION_MOVES.filter(m => m.family === f.id).length >= 3));
t("各系統に対応可能な活動が存在", S.ROUTE_FAMILIES.every(f => S.ACTIVITIES.some(a => a.families.includes(f.id))));
t("振り返りに3つ以上の型", new Set(S.REFLECTIONS.map(r => r.type)).size >= 3);
t("葛藤パターンが全教材タイプ（実体タイプ）を網羅", ["choice", "clash", "regret", "rule", "group", "effort", "life", "society", "infomoral"].every(ty => S.CONFLICT_PATTERNS.some(c => c.types.includes(ty))));

/* ---- 27-2 最小入力 ---- */
const empty = S.defaultInput();
const plans0 = S.generatePlans(empty);
t("何も入力せず3案を生成できる", plans0.length === 3);
t("教材名だけで3案", S.generatePlans(Object.assign(S.defaultInput(), { materialTitle: "手品師" })).length === 3);
t("教材タイプだけで3案", S.generatePlans(Object.assign(S.defaultInput(), { materialType: "rule" })).length === 3);
t("学年未指定でも破綻しない", S.generatePlans(Object.assign(S.defaultInput(), { grade: null })).every(p => p.question.text));
t("内容項目未指定でも破綻しない", plans0.every(p => p.contentCandidates.length >= 1));

/* ---- 27-3 三案生成 ---- */
t("3案: 発問系統がすべて異なる", new Set(plans0.map(p => p.family)).size === 3);
t("3案: 全案に中心発問", plans0.every(p => p.question && p.question.text.length > 5));
t("3案: 全案に活動", plans0.every(p => p.activity && p.activity.title));
t("3案: 全案に振り返り", plans0.every(p => p.reflection && p.reflection.text));
t("3案: 発問ムーブが重複しない", new Set(plans0.map(p => p.question.moveId)).size === 3);
t("3案: 活動が三つとも同じでない", new Set(plans0.map(p => p.activity.id)).size >= 2);
t("3案: 振り返りの型が異なる", new Set(plans0.map(p => p.reflection.type)).size === 3);
t("3案: 全案に教材確認の注意", plans0.every(p => p.notes.some(n => n.includes("教材本文を解析したものではありません"))));
t("3案: 全案に説教化防止チェック", plans0.every(p => p.sermon && p.sermon.messages.length));
t("3案: 全案にルート説明（このルートで見るところ）", plans0.every(p => p.view && p.view.includes("ルート")));
t("3案: 全案に内容項目候補（補助情報）", plans0.every(p => p.contentCandidates.length >= 1 && p.contentCandidates[0].includes("－")));

/* ---- 27-4 条件適用 ---- */
function gen(over) { return S.generatePlans(Object.assign(S.defaultInput(), over)); }
const noPair = gen({ avoidedActivities: ["ペア活動"] });
t("ペア活動回避時にペア専用活動が出ない", noPair.every(p => !p.activity.groupTypes.every(g => g === "pair")));
const noGroup = gen({ avoidedActivities: ["グループ活動"] });
t("グループ活動回避時にグループ専用活動が出ない", noGroup.every(p => !p.activity.groupTypes.every(g => g === "group")));
const noDevice = gen({ avoidedActivities: ["端末利用"] });
t("端末利用不可時に端末必須活動が出ない", noDevice.every(p => p.activity.id !== "a-device-board"));
const noLong = gen({ avoidedActivities: ["長文記述"] });
t("長文記述回避時に長文活動が出ない", (() => {
  const acts = vm.runInContext("ACTIVITIES", sandbox);
  return noLong.every(p => acts.find(a => a.id === p.activity.id).writingLoad !== "high");
})());
const resist = gen({ classTendencies: ["対話への心理的抵抗がある"] });
t("対話抵抗がある場合に高発話活動を強制しない", resist.every(p => p.activity.talkLevel !== "high"));
const tatemae = gen({ classTendencies: ["建前の回答が多い"], concern: "tatemae" });
t("建前回答が多い場合に揺さぶり発問が付く", tatemae.every(p => p.shakes.length >= 3));
const quiet = gen({ classTendencies: ["全体での発言が少ない"] });
t("発言が少ない場合に個人思考等の足場が付く", quiet.every(p => p.supports.some(s => s.includes("一人で考える時間") || s.includes("代読"))));
const short = gen({ duration: "short" });
t("短時間指定時に活動時間が上限を超えない", short.every(p => p.activity.duration <= 10));
const tools = gen({ availableTools: ["教科書とノート"] });
t("道具限定時に付箋・端末必須活動が出ない", tools.every(p => !["a-device-board", "a-group-value-sort", "a-group-cards"].includes(p.activity.id)));

/* ---- 27-5 安全 ---- */
const NGWORDS = ["自分の家庭について", "いじめられた経験", "病気になった経験", "思いやりが大切です", "主人公を見習", "多数決", "どんな気持ちでしたか", "同じ経験はありますか", "自分だったらどうしますか"];
function allText(p) {
  return [p.question.text, p.activity.title, p.activity.detail, p.reflection.text,
    ...p.subQuestions, ...p.shakes, p.biasQuestion, ...p.supports, ...p.responses, ...p.mitori, ...p.notes].join("／");
}
let ngHit = 0;
for (let i = 0; i < 60; i++) {
  const ps = gen({ materialType: ["choice", "clash", "rule", "life", "infomoral", "society"][i % 6] });
  ps.forEach(p => NGWORDS.forEach(w => { if (allText(p).includes(w)) ngHit++; }));
}
t("安全: 禁止表現（経験告白・説教・多数決等）が0件", ngHit === 0);
t("安全: 内容項目名を答えさせる中心発問がない", plans0.every(p => !S.CONTENT_ITEMS.some(ci => p.question.text.includes(ci.label))));
const lifePlans = gen({ materialType: "life" });
t("安全: 生命riskTagで告白防止文が付く", lifePlans.every(p => p.riskTags.includes("生命") && p.notes.some(n => n.includes("実体験を話す必要はありません"))));
const riskTitle = gen({ materialTitle: "いじめを見た日" });
t("安全: 教材名のリスク語で告白防止文が付く", riskTitle.every(p => p.notes.some(n => n.includes("実体験を話す必要はありません"))));
t("安全: 教師の返しに少数意見否定がない", plans0.every(p => p.responses.every(r => !r.includes("多い") && !r.includes("べき") && !r.includes("見習"))));
t("安全: 説教化チェックは「安全」と断定しない", plans0.every(p => p.sermon.messages.join("").includes("印象は変わります") || !p.sermon.ok));
t("安全: 主語は汎用語のみ（教材の人物名を生成しない）", (() => {
  const ps = gen({ materialTitle: "手品師" });
  return ps.every(p => ["主人公", "この人物", "登場人物"].includes(p.subject) && !p.question.text.includes("手品師"));
})());

/* ---- 27-6 ロック・部分ガチャ ---- */
const base = S.generatePlans(S.defaultInput());
const q0 = base[0].question.text;
const rq = S.redrawPlan(S.defaultInput(), base, 0, "activity", { question: true });
t("ロック: 発問ロック中は活動引き直しで発問不変", rq.question.text === q0);
const a0 = base[1].activity.id;
const ra = S.redrawPlan(S.defaultInput(), base, 1, "question", { activity: true });
t("ロック: 活動ロック中は発問引き直しで活動不変", ra.activity.id === a0);
const r0 = base[2].reflection.id;
const rr = S.redrawPlan(S.defaultInput(), base, 2, "question", { reflection: true });
t("ロック: 振り返りロック中は不変", rr.reflection.id === r0);
const onlyQ = S.redrawPlan(S.defaultInput(), base, 0, "question", {});
t("部分ガチャ: 発問だけ引き直すと活動・振り返りは不変", onlyQ.activity.id === base[0].activity.id && onlyQ.reflection.id === base[0].reflection.id);
t("部分ガチャ: 引き直し後も内部データが破損しない", onlyQ.question.text && onlyQ.notes.length && onlyQ.sermon.messages.length && onlyQ.contentCandidates.length >= 1);

/* ---- 調整チップ ---- */
const adjPos = S.applyAdjustment(S.defaultInput(), base, 0, "adj-position", {});
t("調整: 「別の立場から」で立場系統に変わる", adjPos.family === "position");
const adjTatemae = S.applyAdjustment(S.defaultInput(), base, 0, "adj-tatemae", {});
t("調整: 「建前を崩す」で揺さぶりが増える", adjTatemae.shakes.length >= 3);
const lockAdj = S.applyAdjustment(S.defaultInput(), base, 1, "adj-shorter", { question: true });
t("調整: ロック中の発問は調整でも不変", lockAdj.question.text === base[1].question.text);
const adjQuiet = S.applyAdjustment(S.defaultInput(), base, 2, "adj-quiet", {});
t("調整: 「発言しない生徒も参加」で匿名系の足場が付く", adjQuiet.supports.some(s => s.includes("匿名") || s.includes("代読") || s.includes("集計")));

/* ---- テキスト出力 ---- */
const text = S.planToText(S.defaultInput(), base[0]);
t("出力: 正式見出しを含む", ["【学年】", "【教材】", "【授業の焦点】", "【中心発問】", "【学習活動】", "【振り返り】", "【見取り】", "【留意点】"].every(k => text.includes(k)));
t("出力: 内部IDやタグが出ない", !/moveId|adj-|a-two|r-new|s-think|conflictId|riskTags/.test(text));
t("出力: 叩き台の但し書きを含む", text.includes("叩き台"));
t("出力: 内容項目は候補として表示", text.includes("内容項目候補"));

/* ---- 27-8 統計的テスト（120回） ---- */
let broken = 0, sameFamily = 0, banned = 0, internalTag = 0, missing = 0;
const typeIds = S.MATERIAL_TYPES.map(m => m.id);
const concernIds = S.CONCERNS.map(c => c.id);
for (let i = 0; i < 120; i++) {
  const inp = Object.assign(S.defaultInput(), {
    materialType: typeIds[i % typeIds.length],
    concern: concernIds[i % concernIds.length],
    grade: [null, 1, 2, 3][i % 4],
    duration: [null, 45, 50, "short"][i % 4],
    classTendencies: i % 3 === 0 ? ["建前の回答が多い", "全体での発言が少ない"] : [],
    avoidedActivities: i % 5 === 0 ? ["ペア活動", "グループ活動", "端末利用", "長文記述"] : [],
    contentItemIds: i % 7 === 0 ? ["C11", "B9"] : []
  });
  const ps = S.generatePlans(inp);
  if (ps.length !== 3) { broken++; continue; }
  if (new Set(ps.map(p => p.family)).size !== 3) sameFamily++;
  ps.forEach(p => {
    if (!p.question.text || !p.activity.title || !p.reflection.text) missing++;
    const txt = allText(p) + S.planToText(inp, p);
    NGWORDS.forEach(w => { if (txt.includes(w)) banned++; });
    if (/moveId|adj-simpler|conflictId/.test(S.planToText(inp, p))) internalTag++;
  });
}
t("統計: 120回生成で3案未満0件", broken === 0);
t("統計: 発問欠落・活動欠落・振り返り欠落0件", missing === 0);
t("統計: 同一系統3案0件", sameFamily === 0);
t("統計: 禁止表現0件", banned === 0);
t("統計: 内部タグの出力混入0件", internalTag === 0);

console.log(`\n結果: ${pass} passed / ${fail} failed`);
process.exit(fail ? 1 : 0);
