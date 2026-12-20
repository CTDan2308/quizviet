/* QuizViet — hàm thuần cho học ngôn ngữ: đoán ngôn ngữ, bỏ dấu, tách mạo từ,
   đọc link YouTube. Dùng được cả trong trình duyệt (window.QV) lẫn Node (cho test). */
(function (root) {
  "use strict";

  /* chữ chỉ tiếng Việt mới có (à, é, ô… dùng chung với tiếng Pháp nên không tính) */
  var VI_ONLY = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịĩìíọỏốồổỗộớờởỡợụủũứừửữựỳỵỷỹýõãòóá]/i;
  /* dùng cho học phần cũ chưa chọn ngôn ngữ: có chữ riêng tiếng Việt hoặc không có chữ cái (năm, số) → vi */
  function guessLang(text) { return VI_ONLY.test(text) || !/[a-z\u00c0-\u024f]/i.test(text) ? "vi" : "fr"; }

  /* bỏ dấu để nhận ra lỗi chỉ sai dấu: "etudiant" ≈ "étudiant" */
  function fold(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/œ/g, "oe").replace(/æ/g, "ae");
  }

  /* "la fraise" → { word: "fraise", gender: "f" }; "l'eau (f)" → { word: "eau", gender: "f" } */
  function splitArticle(term) {
    var s = String(term || "").trim(), gender = "", m;
    if ((m = s.match(/\((m|f)\.?\)/i))) gender = m[1].toLowerCase();
    s = s.replace(/\(.*?\)/g, "").trim();
    if ((m = s.match(/^(le|un|la|une|les|des)\s+(.+)$/i))) {
      var a = m[1].toLowerCase();
      if (!gender) gender = a === "le" || a === "un" ? "m" : a === "la" || a === "une" ? "f" : "";
      s = m[2];
    } else if ((m = s.match(/^l['’]\s*(.+)$/i))) s = m[1];
    return { word: s.trim(), gender: gender };
  }

  /* link YouTube (video, playlist, youtu.be, shorts, live, embed) → { id, list } hoặc null */
  function parseYouTube(input) {
    var s = String(input || "").trim(), u;
    if (/^[\w-]{11}$/.test(s)) return { id: s, list: null };
    try { u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s); } catch (e) { return null; }
    var host = u.hostname.replace(/^(www|m|music)\./, ""), id = null, m;
    if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      id = u.searchParams.get("v");
      if ((m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})/))) id = m[1];
    } else return null;
    var list = u.searchParams.get("list");
    if (!/^[\w-]{11}$/.test(id || "") || id === "videoseries") id = null;
    if (!/^[\w-]+$/.test(list || "")) list = null;
    return id || list ? { id: id, list: list } : null;
  }

  function embedURL(yt, captions) {
    return "https://www.youtube-nocookie.com/embed/" + (yt.id || "videoseries") +
      "?autoplay=1&rel=0&playsinline=1" + (yt.list ? "&list=" + yt.list : "") +
      (captions ? "&cc_load_policy=1&cc_lang_pref=fr" : "");
  }

  root.QV = { guessLang: guessLang, fold: fold, splitArticle: splitArticle, parseYouTube: parseYouTube, embedURL: embedURL };
  if (typeof module !== "undefined" && module.exports) module.exports = root.QV;
})(typeof window !== "undefined" ? window : globalThis);
