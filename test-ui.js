/* UI通しテスト（jsdom）: トップ→無入力ガチャ→調整→ロック→部分引き直し→採用→編集→コピー→出力 */
const fs = require("fs");
const { JSDOM } = require("jsdom");

const html = fs.readFileSync(__dirname + "/index.html", "utf8");
const errors = [];
const dom = new JSDOM(html, {
  runScripts: "dangerously",
  url: "https://example.github.io/doutoku-tane/",
  beforeParse(window) {
    window.addEventListener("error", e => errors.push(e.message));
  }
});
const { window } = dom;
const d = window.document;

let pass = 0, fail = 0;
const t = (name, cond) => { cond ? (pass++, console.log("OK  " + name)) : (fail++, console.error("NG  " + name)); };
const click = el => el.dispatchEvent(new window.Event("click", { bubbles: true }));
const q = sel => d.querySelector(sel);
const qa = sel => [...d.querySelectorAll(sel)];
const btnByText = txt => qa("button").find(b => b.textContent.trim().startsWith(txt));

/* ---- トップ ---- */
t("入口: ガチャを引く／くわしく決めて引く", !!q("#easy-start") && !!btnByText("くわしく決めて引く"));
click(btnByText("くわしく決めて引く"));
t("初期描画: トップ画面", d.body.textContent.includes("道徳授業のタネガチャ"));
t("初期表示: 副題（答えではなく、考える角度を引く。）", d.body.textContent.includes("答えではなく、考える角度を引く。"));
t("初期表示: 短い説明", d.body.textContent.includes("教科書を開いた。でも授業が浮かばない。"));
t("初期表示: 完成指導案ではない旨", d.body.textContent.includes("完成指導案ではありません"));
t("初期表示: 個人情報注意", d.body.textContent.includes("個人を特定できる情報は入力しないでください"));
t("困りごとの初期値は「何も決まっていない」", q("[data-concern='none']").getAttribute("aria-pressed") === "true");
t("教材タイプの初期値は「おまかせ」", q("[data-mtype='auto']").getAttribute("aria-pressed") === "true");
t("詳細条件は初期状態で閉じている", q("#detail-acc").open !== true);
t("メインボタン: 授業のタネを3つ引く", !!q("#btn-roll") && q("#btn-roll").textContent.includes("授業のタネを3つ引く"));
t("トップが一画面構成（STEP遷移なし）", !d.body.textContent.includes("STEP1"));

/* ---- 何も入力せずガチャ ---- */
click(q("#btn-roll"));
t("無入力で3案が描画される", qa(".plan-card").length === 3);
t("3案のルート系統が異なる", new Set(qa(".plan-card").map(c => c.dataset.family)).size === 3);
t("各案に中心発問（授業の真ん中に置く問い）", qa(".q-main").length === 3 && d.body.textContent.includes("授業の真ん中に置く問い"));
t("各案に活動（生徒にやってもらうこと）", d.body.textContent.includes("生徒にやってもらうこと"));
t("各案に振り返り（最後に考えさせたいこと）", d.body.textContent.includes("最後に考えさせたいこと"));
t("折りたたみ: 詳しい発問・教師の返し・見取り", qa("details.more").length === 3);
t("説教化防止チェックが全案に付く", q("#app").textContent.split("説教化防止チェック").length - 1 === 3);
t("内容項目は候補として表示（答え扱いしない）", d.body.textContent.includes("関係しそうな内容項目候補") && d.body.textContent.includes("年間指導計画"));
t("内部タグ・IDが画面に出ない", (a => !a.includes("moveId") && !a.includes("adj-simpler") && !a.includes("conflictId"))(q("#app").textContent));
t("結果画面に教材確認の注意", d.body.textContent.includes("教材本文を解析したものではありません"));

/* ---- 調整: 建前を崩す（案0のみ） ---- */
const q1before = qa(".plan-card")[1].querySelector(".q-main").textContent;
click(qa("[data-adjust]")[0]);
t("調整シートが開く", d.body.textContent.includes("この案を、もう少し調整する"));
click(qa("[data-apply-adjust]").find(b => b.textContent.includes("建前を崩す")));
t("調整後も3案のまま", qa(".plan-card").length === 3);
t("調整は選択した案だけ（他案の発問は不変）", qa(".plan-card")[1].querySelector(".q-main").textContent === q1before);
t("建前を崩す: 揺さぶりが3件以上", window.APP_STATE.plans[0].shakes.length >= 3);

/* ---- ロック＆部分引き直し ---- */
const q0 = qa(".plan-card")[0].querySelector(".q-main").textContent;
click(qa("[data-lock='0:question']")[0]);
t("ロックボタンがロック中表示になる", qa("[data-lock='0:question']")[0].classList.contains("locked"));
click(qa("[data-redraw='0:activity']")[0]);
const q0after = qa(".plan-card")[0].querySelector(".q-main").textContent;
t("発問ロック中に活動を引き直しても発問不変", q0 === q0after);
const act1 = window.APP_STATE.plans[1].activity.id;
const ref1 = window.APP_STATE.plans[1].reflection.id;
click(qa("[data-redraw='1:question']")[0]);
t("発問だけ引き直すと活動・振り返りは不変", window.APP_STATE.plans[1].activity.id === act1 && window.APP_STATE.plans[1].reflection.id === ref1);

/* ---- 採用→編集 ---- */
click(qa("[data-adopt='0']")[0]);
t("編集画面表示", d.body.textContent.includes("授業のタネの編集"));
t("編集画面にUI向け見出し（授業の真ん中に置く問い等）", d.body.textContent.includes("授業の真ん中に置く問い") && d.body.textContent.includes("気をつけたいこと"));
t("編集画面に内部タグが出ない", (a => !a.includes("moveId") && !a.includes("familyShort"))(q("#app").textContent));
const memo = q("[data-edit='memo']");
memo.value = "板書計画は別途"; memo.dispatchEvent(new window.Event("input", { bubbles: true }));
t("編集内容がstateに反映", window.APP_STATE.edited.memo === "板書計画は別途");

/* ---- 出力 ---- */
click(btnByText("コピー・印刷へ"));
t("出力画面表示", d.body.textContent.includes("A4印刷"));
let copied = "";
window.navigator.clipboard || Object.defineProperty(window.navigator, "clipboard", { value: {}, configurable: true });
window.navigator.clipboard.writeText = txt => { copied = txt; return Promise.resolve(); };
click(q("[data-copy='all']"));
t("全文コピーに正式見出し", copied.includes("【中心発問】") && copied.includes("【学習活動】") && copied.includes("【振り返り】"));
t("全文コピーに叩き台の但し書き", copied.includes("叩き台"));
t("全文コピーに内部タグなし", !/moveId|adj-|conflictId/.test(copied));
click(q("[data-copy='question']"));
t("中心発問だけコピーできる", copied.length > 5 && !copied.includes("【学習活動】"));

click(q("[data-print='1']"));
t("出力前チェック表示", d.body.textContent.includes("出力前の確認"));
t("チェック前は印刷ボタン無効", q("#mok").disabled === true);
qa(".check-item").forEach(c => { c.checked = true; c.dispatchEvent(new window.Event("change", { bubbles: true })); });
t("全チェックで印刷ボタン有効", q("#mok").disabled === false);
window.print = () => { window.__printed = true; };
click(q("#mok"));
t("window.print呼び出し", window.__printed === true);
const pr = q("#print-root").textContent;
t("印刷シート生成（A4 1枚版）", pr.includes("道徳授業のタネ") && pr.includes("板書計画は別途"));
t("A4に正式な教育用語（中心発問・学習活動・見取り）", pr.includes("中心発問") && pr.includes("学習活動") && pr.includes("見取り"));
t("A4に完成指導案ではない旨", pr.includes("完成指導案ではありません"));
t("A4に内部タグが出ない", !/moveId|adj-|conflictId|familyShort/.test(pr));

/* ---- 全く違う3案・保存 ---- */
click(btnByText("編集へ戻る"));
click(btnByText("結果へ戻る"));
t("結果画面へ戻れる", qa(".plan-card").length === 3);
click(q("#btn-reroll-all"));
t("全く違う3案を引ける", qa(".plan-card").length === 3);
click(q("#btn-save-draft"));
t("下書きが端末内に保存される", window.localStorage.getItem("doutoku-tane-gacha-draft-v1") !== null);

/* ---- 条件を足してから引く（詳細条件） ---- */
click(btnByText("トップへ"));
if (!q("#detail-acc")) click(btnByText("くわしく決めて引く"));
q("#detail-acc").open = true;
click(qa("[data-key='classTendencies']").find(b => b.dataset.chip === "建前の回答が多い"));
click(qa("[data-key='avoidedActivities']").find(b => b.dataset.chip === "ペア活動"));
click(qa("[data-key='avoidedActivities']").find(b => b.dataset.chip === "特に指定しない"));
t("「特に指定しない」で他の選択が解除される", JSON.stringify(window.APP_STATE.input.avoidedActivities) === JSON.stringify(["特に指定しない"]));
click(qa("[data-key='avoidedActivities']").find(b => b.dataset.chip === "端末利用"));
t("他を選ぶと「特に指定しない」が解除", window.APP_STATE.input.avoidedActivities.includes("端末利用") && !window.APP_STATE.input.avoidedActivities.includes("特に指定しない"));
const mt = q("#material-title");
mt.value = "いじめを見た日"; mt.dispatchEvent(new window.Event("input", { bubbles: true }));
click(q("#btn-roll"));
t("条件付きでも3案生成", qa(".plan-card").length === 3);
t("リスク語を含む教材名で告白防止文が表示される", d.body.textContent.includes("実体験を話す必要はありません"));
t("端末回避が結果にも効く", window.APP_STATE.plans.every(p => p.activity.id !== "a-device-board"));

t("実行時エラーなし", errors.length === 0);
if (errors.length) console.error(errors);
console.log(`\nUIテスト結果: ${pass} passed / ${fail} failed`);
process.exit(fail ? 1 : 0);
