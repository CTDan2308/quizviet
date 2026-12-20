/* Chạy: node test/helpers.test.js */
var assert = require("assert");
var QV = require("../helpers.js");

// đoán ngôn ngữ: tiếng Pháp có dấu không bị nhận nhầm là tiếng Việt
assert.strictEqual(QV.guessLang("étudiant"), "fr");
assert.strictEqual(QV.guessLang("à bientôt, ça va"), "fr");
assert.strictEqual(QV.guessLang("quả dâu tây"), "vi");
assert.strictEqual(QV.guessLang("Hiđro"), "vi");
assert.strictEqual(QV.guessLang("938 1010 1945"), "vi");
assert.strictEqual(QV.guessLang("bonjour merci"), "fr");

// bỏ dấu
assert.strictEqual(QV.fold("Étudiant"), "etudiant");
assert.strictEqual(QV.fold("le cœur"), "le coeur");
assert.strictEqual(QV.fold("học"), "hoc");

// tách mạo từ và giống
assert.deepStrictEqual(QV.splitArticle("la fraise"), { word: "fraise", gender: "f" });
assert.deepStrictEqual(QV.splitArticle("Le livre"), { word: "livre", gender: "m" });
assert.deepStrictEqual(QV.splitArticle("l'eau (f)"), { word: "eau", gender: "f" });
assert.deepStrictEqual(QV.splitArticle("l’école"), { word: "école", gender: "" });
assert.deepStrictEqual(QV.splitArticle("apprendre"), { word: "apprendre", gender: "" });
assert.deepStrictEqual(QV.splitArticle("les enfants"), { word: "enfants", gender: "" });

// link YouTube
var ID = "jNQXAC9IVRw", PL = "PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG";
assert.deepStrictEqual(QV.parseYouTube("https://www.youtube.com/watch?v=" + ID), { id: ID, list: null });
assert.deepStrictEqual(QV.parseYouTube("youtu.be/" + ID + "?t=30"), { id: ID, list: null });
assert.deepStrictEqual(QV.parseYouTube("https://m.youtube.com/shorts/" + ID), { id: ID, list: null });
assert.deepStrictEqual(QV.parseYouTube("https://music.youtube.com/watch?v=" + ID + "&list=" + PL), { id: ID, list: PL });
assert.deepStrictEqual(QV.parseYouTube("https://www.youtube.com/playlist?list=" + PL), { id: null, list: PL });
assert.deepStrictEqual(QV.parseYouTube("https://www.youtube.com/embed/videoseries?list=" + PL), { id: null, list: PL });
assert.deepStrictEqual(QV.parseYouTube(ID), { id: ID, list: null });
assert.strictEqual(QV.parseYouTube("https://vimeo.com/123"), null);
assert.strictEqual(QV.parseYouTube("chanson française"), null);
assert.strictEqual(QV.embedURL({ id: null, list: PL }, true),
  "https://www.youtube-nocookie.com/embed/videoseries?autoplay=1&rel=0&playsinline=1&list=" + PL + "&cc_load_policy=1&cc_lang_pref=fr");

console.log("helpers.test.js: tất cả đều đạt");
