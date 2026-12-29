/* ===========================================================
   QuizViet — ứng dụng học bằng thẻ ghi nhớ (vanilla JS, SPA)
   Router dạng hash, dữ liệu lưu trong localStorage.
   =========================================================== */
(function () {
  "use strict";

  /* ---------------- tiện ích ---------------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  /* so sánh đáp án tự luận: bỏ dấu câu và khoảng trắng thừa, không phân biệt hoa thường */
  function normAnswer(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[.,;:!?"'’‘«»()\[\]{}\/\\-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  function plural(n, word) { return n + " " + word; }
  function fmtTime(ms) { return (ms / 1000).toFixed(1) + "s"; }
  function mmss(ms) {
    var s = Math.max(0, Math.round(ms / 1000));
    return Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2);
  }
  /* điểm thang 10, dấu phẩy thập phân kiểu Việt Nam: 8,25 */
  function fmtScore(right, total) { return String(Math.round(right / total * 1000) / 100).replace(".", ","); }

  var LETTERS = window.MCQ.LETTERS;
  function isMCQ(set) { return set.terms.some(function (t) { return t.options; }); }
  function unit(set) { return isMCQ(set) ? "câu hỏi" : "thẻ"; }
  function letterOf(t) { return LETTERS[t.options.indexOf(t.def)]; }
  /* 4 lựa chọn cho một thẻ: dùng đáp án có sẵn nếu là câu hỏi A–D,
     không thì lấy định nghĩa của 3 thẻ khác làm đáp án nhiễu */
  function choicesFor(set, t, keepOrder) {
    if (t.options) return keepOrder ? t.options.slice() : shuffle(t.options);
    var pool = set.terms.filter(function (x) { return x.id !== t.id && x.def !== t.def; });
    return shuffle([t.def].concat(shuffle(pool).slice(0, 3).map(function (x) { return x.def; })));
  }

  /* ngôn ngữ của thuật ngữ trong học phần; nghĩa luôn là tiếng Việt */
  var LANGS = { fr: ["fr-FR", "tiếng Pháp"], en: ["en-US", "tiếng Anh"], vi: ["vi-VN", "tiếng Việt"] };
  function termLang(set) { return set.lang || window.QV.guessLang(set.terms.map(function (t) { return t.term; }).join(" ")); }
  /* học phần mẫu lưu từ bản cũ, khi chưa có trường lang */
  var OLD_SAMPLE_LANG = { "sample-toeic-600": "en", "sample-dia-ly-tn": "vi", "sample-lichsu-vn": "vi", "sample-hoa-hoc": "vi", "sample-tin-hoc": "vi" };

  /* bỏ ghi chú giống "(f)", "(m)" khi đọc, dịch, chấm: "l'eau (f)" → "l'eau" */
  function noGender(s) { return String(s || "").replace(/\((?:m|f)\.?\)/gi, "").trim(); }

  /* đọc to như nút loa của Quizlet, đúng giọng của ngôn ngữ */
  var warnedVoice = {};
  function speak(text, lang, rate) {
    if (!("speechSynthesis" in window)) return toast("Trình duyệt không hỗ trợ đọc thành tiếng.");
    lang = LANGS[lang] ? lang : "vi";
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(noGender(text)), voices = speechSynthesis.getVoices();
    u.lang = LANGS[lang][0];
    var cands = voices.filter(function (v) { return v.lang.toLowerCase().replace("_", "-").indexOf(lang) === 0; });
    u.voice = cands.filter(function (v) { return v.lang.replace("_", "-") === u.lang; })[0] || cands[0] || null;
    if (rate) u.rate = rate;
    if (!u.voice && voices.length && !warnedVoice[lang]) {
      warnedVoice[lang] = true;
      toast("Máy chưa có giọng đọc " + LANGS[lang][1] + ". Hãy mở bằng Chrome hoặc Edge, hoặc cài thêm giọng nói trong Cài đặt Windows.");
    }
    speechSynthesis.speak(u);
  }
  if ("speechSynthesis" in window) speechSynthesis.getVoices();   // nạp sẵn danh sách giọng (Chrome nạp trễ)

  /* HTML từ dịch vụ ngoài → chữ thuần; DOMParser không chạy script, không tải ảnh */
  function plain(html) { return new DOMParser().parseFromString(String(html || ""), "text/html").body.textContent || ""; }

  /* ---------- Dịch: Chrome Translator (trên máy, không giới hạn) → dự phòng MyMemory ---------- */
  var engines = {}, trCache = {};
  function engine(from, to) {
    var k = from + "-" + to;
    if (!engines[k]) {
      engines[k] = (!("Translator" in self) ? Promise.resolve(null)
        : Translator.availability({ sourceLanguage: from, targetLanguage: to }).then(function (a) {
            return a === "unavailable" ? null : Translator.create({ sourceLanguage: from, targetLanguage: to });
          })).catch(function () { delete engines[k]; return null; });   // lỗi (vd. cần thao tác người dùng) thì lần sau thử lại
    }
    return engines[k];
  }
  function myMemory(text, from, to) {
    // shortcut: MyMemory miễn phí ~5.000 ký tự/ngày/IP, 500 ký tự/lần; dùng nhiều thì chuyển dịch vụ có khoá riêng
    return fetch("https://api.mymemory.translated.net/get?q=" + encodeURIComponent(text.slice(0, 500)) + "&langpair=" + from + "|" + to)
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j.responseStatus != 200) throw new Error(j.responseDetails || "Dịch online đang lỗi");
        return plain(j.responseData.translatedText) + (text.length > 500 ? " …" : "");   // báo là bản dịch bị cắt
      });
  }
  var trWait = {};   // câu đang dịch dở thì dùng chung một lượt, không gửi lại
  function translate(text, from, to) {
    text = String(text || "").trim();
    var key = from + ">" + to + "|" + text;
    if (trCache[key]) return Promise.resolve(trCache[key]);
    if (trWait[key]) return trWait[key];
    // gói dịch đang tải hoặc API treo thì không chờ quá 2,5 giây, dịch online luôn
    trWait[key] = Promise.race([engine(from, to), new Promise(function (r) { setTimeout(r, 2500, null); })])
      .then(function (t) {
        return t ? t.translate(text).catch(function () { return myMemory(text, from, to); }) : myMemory(text, from, to);
      })
      .then(function (r) { trCache[key] = r; delete trWait[key]; return r; },
        function (e) { delete trWait[key]; throw e; });
    return trWait[key];
  }

  /* ---------- Nút FR⇄VI trên topbar: hiện bản dịch ngay dưới câu hỏi và đáp án ----------
     Màn học bọc chữ cần dịch bằng termHTML / defHTML; phần còn lại tự chạy mỗi khi #view đổi. */
  function pairAttr(set, from) {
    if (from !== "vi" && from !== "en") from = "fr";
    return from + "-" + (from !== "vi" ? "vi" : termLang(set) === "en" ? "en" : "fr");
  }
  /* câu hỏi A–D có thể lẫn hai thứ tiếng nên đoán theo từng câu */
  function mcqLang(set, text) {
    return window.QV.guessLang(text) === "vi" ? "vi" : termLang(set) === "en" ? "en" : "fr";
  }
  function trSpan(set, from, text) { return '<span data-tr="' + pairAttr(set, from) + '">' + esc(text) + '</span>'; }
  function termHTML(set, t) { return trSpan(set, t.options ? mcqLang(set, t.term) : termLang(set), t.term); }
  /* đoán theo cả nhóm đáp án: riêng "thuê nhà" không có chữ nào chỉ tiếng Việt mới có */
  function defHTML(set, t, text) {
    var group = t.options || set.terms.map(function (x) { return x.def; });
    return trSpan(set, mcqLang(set, group.join(" ")), text);
  }

  var TR_KEY = "quizviet.tr", trOn = false, trFailed = false, trSeen = null;
  function trShow(el) {
    var p = el.getAttribute("data-tr").split("-"), text = noGender(el.textContent);
    var key = p[0] + ">" + p[1] + "|" + text, line = document.createElement("small");
    line.className = "tr-line";
    line.lang = p[1];
    line.textContent = trCache[key] || "đang dịch…";
    el.insertAdjacentElement("afterend", line);
    if (trCache[key]) return;
    translate(text, p[0], p[1]).then(function (r) { line.textContent = r; }, function (e) {
      line.textContent = "chưa dịch được";
      if (trOn && !trFailed) { trFailed = true; toast("Chưa dịch được: " + e.message); }
    });
  }
  function trRefresh() {
    var els = $$("#view [data-tr]");
    $("#trToggle").hidden = !els.length;
    if (!trOn) return;
    els.forEach(function (el) {
      if (el.trDone || !/[a-z\u00c0-\u024f\u1e00-\u1eff]/i.test(el.textContent)) return;   // số, ký hiệu thì khỏi dịch
      el.trDone = true;
      var p = el.getAttribute("data-tr").replace("-", ">");
      // đã dịch rồi thì hiện ngay; chưa thì chờ cuộn tới mới dịch, đỡ tốn lượt dịch online
      if (trCache[p + "|" + noGender(el.textContent)] || !trSeen) trShow(el); else trSeen.observe(el);
    });
  }
  function setTr(on) {
    trOn = on;
    trFailed = false;
    var b = $("#trToggle");
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
    b.title = on ? "Đang hiện bản dịch Pháp ⇄ Việt — bấm để tắt" : "Dịch Pháp ⇄ Việt — bấm để bật";
    if (!on) {
      if (trSeen) trSeen.disconnect();
      $$("#view .tr-line").forEach(function (x) { x.remove(); });
      $$("#view [data-tr]").forEach(function (x) { x.trDone = false; });
    }
    trRefresh();
  }
  function initTr() {
    if ("IntersectionObserver" in window) trSeen = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        trSeen.unobserve(e.target);
        if (trOn) trShow(e.target);
      });
    }, { rootMargin: "200px" });
    $("#trToggle").addEventListener("click", function (e) {
      if (e.detail) this.blur();   // bấm chuột xong thì Enter / Space vẫn là phím tắt của màn học
      setTr(!trOn);
      try { localStorage.setItem(TR_KEY, trOn ? "1" : "0"); } catch (err) {}
    });
    new MutationObserver(trRefresh).observe($("#view"), { childList: true, subtree: true });
    var saved = null;
    try { saved = localStorage.getItem(TR_KEY); } catch (err) {}
    setTr(saved === "1");
  }

  /* ---------- Tra từ: Wiktionary (nghĩa tiếng Anh, loại từ) + dịch sang tiếng Việt + link từ điển ---------- */
  var POS_VI = { Noun: "Danh từ", Verb: "Động từ", Adjective: "Tính từ", Adverb: "Trạng từ", Pronoun: "Đại từ",
    Preposition: "Giới từ", Conjunction: "Liên từ", Interjection: "Thán từ", Article: "Mạo từ", Determiner: "Hạn định từ",
    Phrase: "Cụm từ", "Prepositional phrase": "Cụm giới từ", "Proper noun": "Danh từ riêng", Numeral: "Số từ", Participle: "Phân từ" };
  var DICT_LINKS = {
    fr: [["Larousse", "https://www.larousse.fr/dictionnaires/francais/"], ["Le Robert", "https://dictionnaire.lerobert.com/definition/"],
         ["Wiktionnaire", "https://fr.wiktionary.org/wiki/"], ["WordReference (ví dụ)", "https://www.wordreference.com/fren/"]],
    en: [["Cambridge Anh–Việt", "https://dictionary.cambridge.org/dictionary/english-vietnamese/"], ["Wiktionary", "https://en.wiktionary.org/wiki/"]]
  };
  function wiktionary(word, lang, nounOnly) {
    function get(w) {
      return fetch("https://en.wiktionary.org/api/rest_v1/page/definition/" + encodeURIComponent(w.replace(/ /g, "_")))
        .then(function (r) { return r.ok ? r.json() : null; });
    }
    return get(word).then(function (j) {
      return j || word === word.toLowerCase() ? j : get(word.toLowerCase());
    }).then(function (j) {
      var entries = ((j && j[lang]) || []).map(function (e) {
        var defs = (e.definitions || []).map(function (d) { return plain(d.definition).trim(); }).filter(Boolean);
        return {
          pos: POS_VI[e.partOfSpeech] || e.partOfSpeech,
          noun: /noun/i.test(e.partOfSpeech),
          // động từ nguyên mẫu, không phải dạng chia ("inflection of fraiser…")
          verb: e.partOfSpeech === "Verb" && defs.length > 0 && !/inflection of|person (singular|plural)|participle of/i.test(defs[0]),
          defs: defs.slice(0, 3)
        };
      }).filter(function (e) { return e.defs.length; });
      // "la fraise" có mạo từ thì chỉ giữ nghĩa danh từ
      if (nounOnly && entries.some(function (e) { return e.noun; })) entries = entries.filter(function (e) { return e.noun; });
      return entries.slice(0, 4);
    });
  }

  var lookupSeq = 0;
  function openLookup(term, lang, def) {
    lang = lang === "en" ? "en" : "fr";
    var dlg = $("#lookupDlg"), seq = ++lookupSeq;
    var sp = window.QV.splitArticle(term), word = sp.word;
    var links = DICT_LINKS[lang].map(function (l) {
      return '<a href="' + esc(l[1] + encodeURIComponent(word)) + '" target="_blank" rel="noopener">' + esc(l[0]) + ' ↗</a>';
    }).join("") +
      '<a href="https://translate.google.com/?sl=' + lang + '&tl=vi&op=translate&text=' + esc(encodeURIComponent(noGender(term))) + '" target="_blank" rel="noopener">Google Dịch ↗</a>';
    dlg.innerHTML = '<div class="lk">' +
      '<div class="row-between"><div class="lk-word">' + esc(term) +
        (sp.gender ? ' <span class="chip">' + (sp.gender === "f" ? "giống cái" : "giống đực") + '</span>' : '') + '</div>' +
        '<div class="row"><button class="icon-btn" id="lkSay" title="Nghe phát âm" aria-label="Nghe phát âm">🔊</button>' +
        '<button class="icon-btn" id="lkClose" title="Đóng (Esc)" aria-label="Đóng">✕</button></div></div>' +
      (def ? '<p class="lk-card">Trong thẻ: <b>' + esc(def) + '</b></p>' : '') +
      '<p class="lk-vi">Nghĩa tiếng Việt: <b id="lkVi">đang dịch…</b></p>' +
      '<div id="lkDefs" class="lk-defs muted">Đang tra Wiktionary…</div>' +
      '<div class="lk-links" id="lkLinks">' + links + '</div>' +
      '<p class="muted lk-note">Từ bạn tra được gửi tới Wiktionary và dịch vụ dịch. Nghĩa tiếng Anh lấy từ Wiktionary (CC BY-SA).</p>' +
    '</div>';
    if (!dlg.open) dlg.showModal();
    $("#lkClose").addEventListener("click", function () { dlg.close(); });
    $("#lkSay").addEventListener("click", function () { speak(term, lang); });
    speak(term, lang);

    translate(noGender(term), lang, "vi").then(function (vi) {
      if (seq === lookupSeq) $("#lkVi").textContent = vi;
    }, function (e) {
      if (seq === lookupSeq) $("#lkVi").textContent = "chưa dịch được (" + e.message + ")";
    });
    var hasArticle = lang === "fr" && /^(?:(?:le|la|les|un|une|des)\s|l['’])/i.test(term.trim());
    wiktionary(word, lang, hasArticle).then(function (entries) {
      if (seq !== lookupSeq) return;
      $("#lkDefs").classList.remove("muted");
      $("#lkDefs").innerHTML = entries.length ? '<p class="muted lk-src">Giải nghĩa tiếng Anh (Wiktionary):</p>' + entries.map(function (e) {
        return '<div class="lk-pos"><b>' + esc(e.pos) + '</b><ol>' + e.defs.map(function (d) { return '<li>' + esc(d) + '</li>'; }).join("") + '</ol></div>';
      }).join("") : '<p class="muted">Wiktionary chưa có mục cho "' + esc(word) + '". Thử các từ điển bên dưới.</p>';
      if (lang === "fr" && !hasArticle && entries.some(function (e) { return e.verb; })) {
        $("#lkLinks").insertAdjacentHTML("afterbegin", '<a href="https://leconjugueur.lefigaro.fr/conjugaison/verbe/' +
          esc(encodeURIComponent(word.toLowerCase())) + '.html" target="_blank" rel="noopener"><b>Chia động từ ↗</b></a>');
      }
    }, function () {
      if (seq === lookupSeq) $("#lkDefs").textContent = "Không kết nối được Wiktionary. Thử các từ điển bên dưới.";
    });
  }

  /* ---------- Hàng phím chữ có dấu tiếng Pháp, chèn vào ô đang gõ ---------- */
  var ACCENTS = ["é", "è", "ê", "ë", "à", "â", "ç", "î", "ï", "ô", "û", "ù", "ü", "œ", "æ"];
  function accentBar() {
    return '<div class="accents" title="Giữ Shift khi bấm để ra chữ hoa">' + ACCENTS.map(function (c) {
      return '<button type="button" class="acc" data-ch="' + c + '">' + c + '</button>';
    }).join("") + '</div>';
  }
  var lastField = null;
  document.addEventListener("focusin", function (e) {
    if (e.target.matches("input[type=text], input[type=search], textarea")) lastField = e.target;
  });
  document.addEventListener("mousedown", function (e) { if (e.target.closest(".acc")) e.preventDefault(); });   // giữ con trỏ trong ô
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-ch]");
    if (!b || !lastField || !document.contains(lastField) || lastField.disabled) return;
    var ch = e.shiftKey ? b.getAttribute("data-ch").toUpperCase() : b.getAttribute("data-ch");
    lastField.focus();
    var ok = false;
    try { ok = document.execCommand("insertText", false, ch); } catch (err) { ok = false; }
    if (!ok) {
      var s = lastField.selectionStart, en = lastField.selectionEnd;
      lastField.value = lastField.value.slice(0, s) + ch + lastField.value.slice(en);
      lastField.selectionStart = lastField.selectionEnd = s + ch.length;
      lastField.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });

  /* câu động viên, hiện ngẫu nhiên ở thư viện và các màn kết quả */
  var QUOTES = [
    "Mỗi thẻ học hôm nay là một quả dâu ngọt cho ngày mai 🍓",
    "Chậm mà chắc, dâu chín mới ngọt 🍓",
    "Sai một câu chẳng sao, mình đang lớn lên từng chút 🌱",
    "Học một chút mỗi ngày, giỏi lên mỗi ngày một chút ✨",
    "Bạn làm tốt lắm! Thưởng cho mình một quả dâu nào 🍓",
    "Não bộ như vườn dâu, chăm đều tay là ra quả 🌿",
    "Không cần hơn ai, chỉ cần hơn hôm qua một xíu 💪",
    "5 phút ôn bài còn hơn 50 phút lo lắng 📚",
    "Câu sai là bạn tốt, nó chỉ cho mình chỗ cần ôn 💡",
    "Hít thở sâu, uống ngụm nước, rồi học tiếp nhé 🍵",
    "Kiến thức nhỏ góp lại thành giỏ dâu to 🧺",
    "Kỳ thi chỉ là lúc mình khoe thành quả thôi mà 🌸",
    "Mỗi lần lật thẻ là một lần tưới nước cho trí nhớ 💧",
    "Hôm nay bạn đã chăm chỉ hơn bạn nghĩ đó 🍓",
    "Không cần hoàn hảo, chỉ cần không bỏ cuộc 🌷",
    "Từng bước nhỏ xíu cũng đi được xa lắm ✨",
    "Ôn đều tay thì thi chắc tay 🍓",
    "Xong phần này thì nghỉ năm phút ăn dâu nha 🍓",
    "Bạn đang làm điều mà tương lai của bạn sẽ cảm ơn 💌",
    "Nhớ chưa ra thì cứ thong thả, dâu đâu chín trong một ngày 🍓"
  ];
  function quoteHTML() { return '<p class="quote">' + esc(QUOTES[Math.floor(Math.random() * QUOTES.length)]) + '</p>'; }

  var toastTimer = null;
  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }

  /* ---------------- lưu trữ ---------------- */
  var Store = {
    KEY: "quizviet.sets.v1",
    all: function () {
      var raw = localStorage.getItem(this.KEY);
      if (!raw) {
        var seeded = (window.SAMPLE_SETS || []).map(function (s) { return Store.normalizeSet(s); });
        localStorage.setItem(Store.KEY, JSON.stringify(seeded));
        return seeded;
      }
      try {
        var parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.map(Store.normalizeSet) : [];
      } catch (e) { return []; }
    },
    normalizeSet: function (s) {
      return {
        id: s.id || uid(),
        title: s.title || "Học phần chưa đặt tên",
        desc: s.desc || "",
        created: s.created || Date.now(),
        updated: s.updated || Date.now(),
        lastScore: typeof s.lastScore === "number" ? s.lastScore : null,
        lang: LANGS[s.lang] ? s.lang : OLD_SAMPLE_LANG[s.id] || "",   // rỗng = học phần cũ, đoán từ các thuật ngữ
        examWrong: Array.isArray(s.examWrong) ? s.examWrong : [],   // id các câu đang làm sai ở chế độ Ôn thi
        exams: Array.isArray(s.exams) ? s.exams.slice(0, 10) : [],  // 10 lần ôn thi gần nhất
        terms: (s.terms || []).map(function (t) {
          return {
            id: t.id || uid(),
            term: t.term || "",
            def: t.def || "",
            starred: !!t.starred,
            box: typeof t.box === "number" ? t.box : 0,
            // câu hỏi A–D: options là 4 đáp án theo thứ tự, def là đáp án đúng
            options: Array.isArray(t.options) && t.options.length === 4 && t.options.indexOf(t.def) >= 0
              ? t.options.map(String) : undefined
          };
        })
      };
    },
    saveAll: function (sets) { localStorage.setItem(this.KEY, JSON.stringify(sets)); },
    get: function (id) {
      var found = null;
      this.all().forEach(function (s) { if (s.id === id) found = s; });
      return found;
    },
    upsert: function (set) {
      var sets = this.all(), i = -1;
      sets.forEach(function (s, k) { if (s.id === set.id) i = k; });
      set.updated = Date.now();
      if (i >= 0) sets[i] = set; else sets.unshift(set);
      this.saveAll(sets);
      return set;
    },
    remove: function (id) {
      this.saveAll(this.all().filter(function (s) { return s.id !== id; }));
    }
  };

  function mastered(set) {
    return set.terms.filter(function (t) { return t.box >= 3; }).length;
  }

  /* ---------------- giao diện sáng / tối ---------------- */
  function initTheme() {
    // khoá v2: ai cũng được thấy theme dâu tây mới một lần, kể cả người đã chọn sáng/tối trước đây
    var saved = localStorage.getItem("quizviet.theme.v2");
    setTheme(saved || "strawberry");
    $("#themeToggle").addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme"), i = 0;
      THEMES.forEach(function (t, k) { if (t[0] === cur) i = k; });
      var next = THEMES[(i + 1) % THEMES.length][0];
      setTheme(next);
      localStorage.setItem("quizviet.theme.v2", next);
    });
  }
  var THEMES = [["strawberry", "🍓", "Trắng dâu tây"], ["light", "☀️", "Sáng"], ["dark", "🌙", "Tối"]];
  function setTheme(name) {
    var th = THEMES.filter(function (t) { return t[0] === name; })[0] || THEMES[0];
    document.documentElement.setAttribute("data-theme", th[0]);
    $("#themeToggle").textContent = th[1];
    $("#themeToggle").title = "Giao diện: " + th[2] + " — bấm để đổi";
  }

  /* ---------------- router ---------------- */
  var keyHandler = null;
  function onKeys(fn) {
    if (keyHandler) document.removeEventListener("keydown", keyHandler);
    // phím gõ trong trình phát hay hộp tra từ không được kích hoạt phím tắt của màn học
    keyHandler = fn && function (e) {
      if ($("#lookupDlg").open || (e.target.closest && e.target.closest("#dock"))) return;
      fn(e);
    };
    if (fn) document.addEventListener("keydown", keyHandler);
  }

  var routes = [
    [/^\/$/, function () { viewLibrary(); }],
    [/^\/new$/, function () { viewEditor(null); }],
    [/^\/set\/([^\/]+)$/, function (id) { viewSet(id); }],
    [/^\/set\/([^\/]+)\/edit$/, function (id) { viewEditor(id); }],
    [/^\/set\/([^\/]+)\/flashcards$/, function (id) { viewFlashcards(id); }],
    [/^\/set\/([^\/]+)\/learn$/, function (id) { viewLearn(id); }],
    [/^\/set\/([^\/]+)\/test$/, function (id) { viewTest(id); }],
    [/^\/set\/([^\/]+)\/match$/, function (id) { viewMatch(id); }],
    [/^\/set\/([^\/]+)\/exam$/, function (id) { viewExam(id); }],
    [/^\/set\/([^\/]+)\/dictation$/, function (id) { viewDictation(id); }],
    [/^\/tra-tu$/, function () { viewTools(); }]
  ];

  function route() {
    var path = (location.hash || "#/").slice(1) || "/";
    onKeys(null);
    window.scrollTo(0, 0);
    for (var i = 0; i < routes.length; i++) {
      var m = path.match(routes[i][0]);
      if (m) { routes[i][1].apply(null, m.slice(1).map(decodeURIComponent)); return; }
    }
    render('<div class="card panel empty"><h2>Không tìm thấy trang</h2><p><a href="#/" data-link>Về thư viện</a></p></div>');
  }
  function go(path) { location.hash = "#" + path; }
  function render(html) { $("#view").innerHTML = html; }

  function crumbs(set, label) {
    return '<p class="muted" style="font-size:.9rem;margin-bottom:14px">' +
      '<a href="#/" data-link>Thư viện</a> &rsaquo; ' +
      '<a href="#/set/' + encodeURIComponent(set.id) + '" data-link>' + esc(set.title) + '</a> &rsaquo; ' +
      esc(label) + '</p>';
  }

  /* =========================================================
     1. THƯ VIỆN
     ========================================================= */
  function viewLibrary() {
    var sets = Store.all();
    render('' +
      '<section class="hero">' +
        '<h1>Thư viện học phần</h1>' +
        '<p class="muted">' + plural(sets.length, "học phần") + ' · Chọn một học phần để bắt đầu học, hoặc tạo học phần mới của riêng bạn.</p>' +
        '<div>' + quoteHTML() + '</div>' +
      '</section>' +
      '<div class="toolbar">' +
        '<div class="search"><input type="search" id="q" placeholder="Tìm theo tên học phần hoặc nội dung thẻ…"></div>' +
        '<a class="btn" href="#/tra-tu" data-link>🔍 Tra &amp; dịch</a>' +
        '<a class="btn btn-primary" href="#/new" data-link>+ Tạo học phần</a>' +
      '</div>' +
      '<div class="grid" id="grid"></div>');

    function draw(filter) {
      var f = normAnswer(filter || "");
      var list = sets.filter(function (s) {
        if (!f) return true;
        if (normAnswer(s.title).indexOf(f) >= 0 || normAnswer(s.desc).indexOf(f) >= 0) return true;
        return s.terms.some(function (t) {
          return normAnswer(t.term).indexOf(f) >= 0 || normAnswer(t.def).indexOf(f) >= 0;
        });
      });
      if (!list.length) {
        $("#grid").innerHTML = '<div class="card panel empty" style="grid-column:1/-1">' +
          (f ? "Không có học phần nào khớp với từ khoá." : 'Chưa có học phần nào. <a href="#/new" data-link>Tạo học phần đầu tiên</a>.') +
          '</div>';
        return;
      }
      $("#grid").innerHTML = list.map(function (s) {
        var done = mastered(s), pct = s.terms.length ? Math.round(done / s.terms.length * 100) : 0;
        return '<article class="card set-card" data-open="' + esc(s.id) + '" tabindex="0">' +
          '<span class="chip">' + plural(s.terms.length, unit(s)) + '</span>' +
          '<h3>' + esc(s.title) + '</h3>' +
          (s.desc ? '<p class="muted" style="font-size:.88rem;margin:0">' + esc(s.desc) + '</p>' : '') +
          '<div class="bar" style="margin-top:8px"><i style="width:' + pct + '%"></i></div>' +
          '<div class="meta">Đã thuộc ' + done + '/' + s.terms.length + ' · ' + pct + '%</div>' +
          '</article>';
      }).join("");
    }
    draw("");

    $("#q").addEventListener("input", function (e) { draw(e.target.value); });
    $("#grid").addEventListener("click", function (e) {
      var card = e.target.closest("[data-open]");
      if (card) go("/set/" + encodeURIComponent(card.getAttribute("data-open")));
    });
    $("#grid").addEventListener("keydown", function (e) {
      var card = e.target.closest("[data-open]");
      if (card && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        go("/set/" + encodeURIComponent(card.getAttribute("data-open")));
      }
    });
  }

  /* =========================================================
     2. CHI TIẾT HỌC PHẦN
     ========================================================= */
  function viewSet(id) {
    var set = Store.get(id);
    if (!set) return render('<div class="card panel empty">Học phần không tồn tại. <a href="#/" data-link>Về thư viện</a></div>');
    var done = mastered(set), pct = set.terms.length ? Math.round(done / set.terms.length * 100) : 0;
    var lang = termLang(set), mcq = isMCQ(set), canLook = !mcq && lang !== "vi";

    var modes = [
      ["flashcards", "🗂️", "Thẻ ghi nhớ"],
      ["learn", "🎯", "Học"],
      ["dictation", "🎧", "Nghe – viết"],
      ["test", "📝", "Kiểm tra"],
      ["match", "🧩", "Ghép thẻ"],
      ["exam", "⏱️", "Ôn thi"]
    ].filter(function (m) { return !(mcq && m[0] === "dictation"); }).map(function (m) {
      return '<button class="mode" data-mode="' + m[0] + '"><span class="ic">' + m[1] + '</span>' + m[2] + '</button>';
    }).join("");

    render('' +
      '<p class="muted" style="font-size:.9rem;margin-bottom:14px"><a href="#/" data-link>&larr; Thư viện</a></p>' +
      '<section class="hero">' +
        '<h1>' + esc(set.title) + '</h1>' +
        (set.desc ? '<p class="muted">' + esc(set.desc) + '</p>' : '') +
        '<p class="muted">' + plural(set.terms.length, unit(set)) + ' · ' + LANGS[lang][1] +
          ' · đã thuộc ' + done + '/' + set.terms.length + ' (' + pct + '%)</p>' +
        '<div class="bar" style="max-width:360px"><i style="width:' + pct + '%"></i></div>' +
      '</section>' +
      '<div class="modes">' + modes + '</div>' +
      '<div class="row-between" style="margin-bottom:14px">' +
        '<h2>Danh sách thẻ</h2>' +
        '<div class="row">' +
          '<a class="btn btn-sm" href="#/set/' + encodeURIComponent(set.id) + '/edit" data-link>Sửa</a>' +
          '<button class="btn btn-sm" id="exportBtn">Xuất CSV</button>' +
          '<button class="btn btn-sm" id="resetBtn">Xoá tiến độ</button>' +
          '<button class="btn btn-sm btn-danger" id="delBtn">Xoá học phần</button>' +
        '</div>' +
      '</div>' +
      '<div class="card" id="termList">' +
        (set.terms.length ? set.terms.map(function (t) {
          return '<div class="term">' +
            '<div class="t">' + esc(t.term) + '</div>' +
            '<div class="d">' + (t.options
              ? t.options.map(function (o, k) {
                  return o === t.def ? '<b class="ans-ok">' + LETTERS[k] + '. ' + esc(o) + ' ✔</b>' : LETTERS[k] + '. ' + esc(o);
                }).join("<br>")
              : esc(t.def)) + '</div>' +
            '<div class="st">' +
              '<button class="say" data-say="' + esc(t.id) + '" title="Đọc to" aria-label="Đọc to">🔊</button>' +
              (canLook ? '<button class="say" data-look="' + esc(t.id) + '" title="Tra từ" aria-label="Tra từ">🔍</button>' : '') +
              '<button class="star' + (t.starred ? " on" : "") + '" data-star="' + esc(t.id) + '" title="Đánh dấu thẻ khó">★</button>' +
            '</div>' +
            '</div>';
        }).join("") : '<div class="empty">Học phần này chưa có thẻ nào.</div>') +
      '</div>');

    $$("[data-mode]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!set.terms.length) return toast("Hãy thêm thẻ trước khi học.");
        go("/set/" + encodeURIComponent(set.id) + "/" + b.getAttribute("data-mode"));
      });
    });
    $("#termList").addEventListener("click", function (e) {
      var s = e.target.closest("[data-say]"), l = e.target.closest("[data-look]");
      set.terms.forEach(function (t) {
        if (s && t.id === s.getAttribute("data-say")) speak(t.term, lang);
        if (l && t.id === l.getAttribute("data-look")) openLookup(t.term, lang, t.def);
      });
      var b = e.target.closest("[data-star]");
      if (!b) return;
      var tid = b.getAttribute("data-star");
      set.terms.forEach(function (t) { if (t.id === tid) t.starred = !t.starred; });
      Store.upsert(set);
      b.classList.toggle("on");
    });
    $("#resetBtn").addEventListener("click", function () {
      set.terms.forEach(function (t) { t.box = 0; });
      set.lastScore = null;
      set.examWrong = [];
      set.exams = [];
      Store.upsert(set);
      toast("Đã xoá tiến độ học phần.");
      viewSet(id);
    });
    $("#delBtn").addEventListener("click", function () {
      if (!confirm('Xoá học phần "' + set.title + '"? Hành động này không thể hoàn tác.')) return;
      Store.remove(set.id);
      toast("Đã xoá học phần.");
      go("/");
    });
    $("#exportBtn").addEventListener("click", function () {
      var q = function (s) { return '"' + String(s).replace(/"/g, '""') + '"'; };
      var csv = isMCQ(set)
        ? "question,A,B,C,D,answer\n" + set.terms.map(function (t) {
            return [t.term].concat(t.options || [t.def, "", "", ""]).map(q).join(",") + "," + (t.options ? letterOf(t) : "A");
          }).join("\n")
        : "term,definition\n" + set.terms.map(function (t) { return q(t.term) + "," + q(t.def); }).join("\n");
      var blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (set.title.replace(/[^0-9A-Za-zÀ-ỹ _-]/g, "").trim() || "hoc-phan") + ".csv";
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }

  /* =========================================================
     3. TẠO / SỬA HỌC PHẦN
     ========================================================= */
  function viewEditor(id) {
    var set = id ? Store.get(id) : null;
    if (id && !set) return render('<div class="card panel empty">Học phần không tồn tại.</div>');
    var isNew = !set;
    var mcqSet = set && isMCQ(set);
    // thẻ có nội dung nhiều dòng thì ngăn các thẻ bằng dòng trống để không bị cắt đôi
    var multiline = !!set && !mcqSet && set.terms.some(function (t) { return (t.term + t.def).indexOf("\n") >= 0; });
    var body = !set ? "" : mcqSet ? window.MCQ.stringify(set.terms)
      : set.terms.map(function (t) { return t.term + "\t" + t.def; }).join(multiline ? "\n\n" : "\n");

    render('' +
      '<p class="muted" style="font-size:.9rem;margin-bottom:14px"><a href="#/" data-link>&larr; Thư viện</a></p>' +
      '<h1>' + (isNew ? "Tạo học phần mới" : "Sửa học phần") + '</h1>' +
      '<div class="card panel">' +
        '<div class="field"><label for="title">Tiêu đề</label>' +
          '<input type="text" id="title" placeholder="VD: Từ vựng Unit 5 — Lớp 9" value="' + esc(set ? set.title : "") + '"></div>' +
        '<div class="field"><label for="desc">Mô tả (không bắt buộc)</label>' +
          '<input type="text" id="desc" placeholder="Ghi chú ngắn về học phần" value="' + esc(set ? set.desc : "") + '"></div>' +
        '<div class="field"><label for="lang">Ngôn ngữ của thuật ngữ <span class="muted" style="font-weight:400">(để đọc đúng giọng; nghĩa đọc giọng Việt)</span></label>' +
          '<select id="lang" style="max-width:260px">' +
            '<option value="fr">Tiếng Pháp</option><option value="en">Tiếng Anh</option><option value="vi">Tiếng Việt</option>' +
          '</select></div>' +
        '<div class="field"><label for="fmt">Kiểu học phần</label>' +
          '<select id="fmt" style="max-width:440px">' +
            '<option value="pair">Thuật ngữ – định nghĩa (thẻ ghi nhớ)</option>' +
            '<option value="mcq">Câu hỏi trắc nghiệm 4 đáp án (A, B, C, D)</option>' +
          '</select></div>' +
        '<div class="field" id="sepField"><label>Cách tách dữ liệu</label>' +
          '<div class="sep-grid">' +
            '<div>' +
              '<span class="sep-lbl">Giữa thuật ngữ và định nghĩa</span>' +
              '<select id="sepTerm">' +
                '<option value="auto">Tự nhận diện</option>' +
                '<option value="tab">Tab</option>' +
                '<option value="comma">Dấu phẩy ,</option>' +
                '<option value="semicolon">Dấu chấm phẩy ;</option>' +
                '<option value="equals">Dấu bằng =</option>' +
                '<option value="dash">Gạch ngang -</option>' +
                '<option value="pipe">Gạch đứng |</option>' +
                '<option value="custom">Ký tự tuỳ chỉnh…</option>' +
              '</select>' +
              '<input type="text" id="sepTermCustom" placeholder="VD: :: hoặc →" hidden>' +
            '</div>' +
            '<div>' +
              '<span class="sep-lbl">Giữa các thẻ</span>' +
              '<select id="sepCard">' +
                '<option value="newline">Xuống dòng</option>' +
                '<option value="blank">Dòng trống</option>' +
                '<option value="semicolon">Dấu chấm phẩy ;</option>' +
                '<option value="custom">Ký tự tuỳ chỉnh…</option>' +
              '</select>' +
              '<input type="text" id="sepCardCustom" placeholder="VD: ## hoặc ---" hidden>' +
            '</div>' +
          '</div></div>' +
        '<div class="field"><label for="bulk">Danh sách thẻ</label>' +
          '<div class="muted mcq-hint" id="mcqHint" hidden>' +
            '<p>Mỗi câu: dòng câu hỏi, 4 dòng đáp án <b>A. B. C. D.</b> rồi dòng <b>Đáp án: …</b>. ' +
            'Có thể thay dòng "Đáp án" bằng dấu <b>*</b> trước đáp án đúng, để đáp án ngắn chung một dòng, ' +
            'hoặc dán bảng Excel 6 cột: <b>câu hỏi | A | B | C | D | đáp án</b>.</p>' +
            '<pre>Câu 1: Thủ đô của Việt Nam là?\nA. Hà Nội\nB. Huế\nC. Đà Nẵng\nD. TP. Hồ Chí Minh\nĐáp án: A</pre>' +
          '</div>' +
          '<p class="muted" style="font-size:.85rem;margin:-2px 0 8px">Gõ <b>Tab</b> ngay trong ô để chèn ký tự tab. Muốn rời ô bằng bàn phím thì nhấn <b>Esc</b> rồi <b>Tab</b>. Dán trực tiếp từ Excel / Google Sheets đều được.</p>' +
          '<textarea id="bulk" rows="14" placeholder="la fraise&#9;quả dâu tây&#10;apprendre&#9;học, học hỏi&#10;&#10;Hoặc mỗi dòng một từ tiếng Pháp rồi bấm &quot;Tự điền nghĩa&quot;">' + esc(body) + '</textarea>' +
          '<div class="row fill-row" id="fillRow">' +
            '<button class="btn btn-sm" id="fillBtn" type="button">✨ Tự điền nghĩa tiếng Việt</button>' +
            '<span class="muted">Dòng nào mới có từ, chưa có nghĩa thì app dịch giúp. Nên đọc lại trước khi lưu.</span>' +
          '</div>' + accentBar() + '</div>' +
        '<div id="preview" class="preview"></div>' +
        '<div class="row">' +
          '<button class="btn btn-primary btn-lg" id="saveBtn">Lưu học phần</button>' +
          '<button class="btn btn-ghost" id="cancelBtn">Huỷ</button>' +
          '<span class="muted" id="count"></span>' +
        '</div>' +
      '</div>');

    /* --- tách dữ liệu theo tuỳ chọn người dùng --- */
    var SEP_CHARS = { tab: "\t", comma: ",", semicolon: ";", equals: "=", dash: "-", pipe: "|" };

    function termSep() {
      var v = $("#sepTerm").value;
      if (v === "auto") return null;                       // null = tự nhận diện
      if (v === "custom") return $("#sepTermCustom").value;
      return SEP_CHARS[v];
    }
    function splitCards(text) {
      var v = $("#sepCard").value;
      if (v === "newline") return text.split(/\r?\n/);
      if (v === "blank") return text.split(/\r?\n\s*\r?\n/);
      var s = v === "custom" ? $("#sepCardCustom").value : ";";
      return s ? text.split(s) : text.split(/\r?\n/);
    }
    function splitPair(raw, sep) {
      if (sep) {
        var i = raw.indexOf(sep);
        if (i < 0) return null;
        return { term: raw.slice(0, i).trim(), def: raw.slice(i + sep.length).trim() };
      }
      var parts;                                            // tự nhận diện
      if (raw.indexOf("\t") >= 0) parts = raw.split("\t");
      else if (raw.indexOf(" = ") >= 0) parts = raw.split(" = ");
      else if (raw.indexOf("=") >= 0) parts = raw.split("=");
      else if (raw.indexOf(";") >= 0) parts = raw.split(";");
      else {
        var k = raw.indexOf(",");
        parts = k > 0 ? [raw.slice(0, k), raw.slice(k + 1)] : [raw];
      }
      return { term: (parts.shift() || "").trim(), def: parts.join(" ").trim() };
    }
    function parseBulk(text) {
      var sep = termSep();
      return splitCards(text).map(function (chunk) {
        var raw = chunk.trim();
        if (!raw) return null;
        var p = splitPair(raw, sep);
        return p && p.term && p.def ? p : null;
      }).filter(Boolean);
    }

    function mcqMode() { return $("#fmt").value === "mcq"; }
    function parse(text) {
      if (mcqMode()) return window.MCQ.parse(text);
      var pairs = parseBulk(text);
      return { pairs: pairs, bad: splitCards(text).filter(function (c) { return c.trim(); }).length - pairs.length };
    }

    function updateCount() {
      var r = parse($("#bulk").value), pairs = r.pairs, bad = r.bad;
      $("#count").textContent = pairs.length + (mcqMode() ? " câu hợp lệ" : " thẻ hợp lệ") +
        (bad > 0 ? " · " + bad + (mcqMode() ? " câu chưa đủ 4 đáp án hoặc thiếu đáp án đúng" : " dòng chưa tách được") : "");
      var pv = $("#preview");
      if (!pairs.length) { pv.innerHTML = ""; return; }
      pv.innerHTML = '<div class="preview-head">Xem trước cách tách</div>' +
        pairs.slice(0, 3).map(function (p) {
          return '<div class="preview-row"><span>' + esc(p.term) + '</span><span>' +
            (p.options ? "✔ " + letterOf(p) + ". " : "") + esc(p.def) + '</span></div>';
        }).join("") +
        (pairs.length > 3 ? '<div class="preview-more">… và ' + (pairs.length - 3) + ' thẻ nữa</div>' : "");
    }

    /* --- ghi nhớ lựa chọn phân tách, hiện/ẩn ô tuỳ chỉnh --- */
    function syncSepUI() {
      $("#sepTermCustom").hidden = $("#sepTerm").value !== "custom";
      $("#sepCardCustom").hidden = $("#sepCard").value !== "custom";
      $("#sepField").hidden = mcqMode();
      $("#mcqHint").hidden = !mcqMode();
      $("#fillRow").hidden = mcqMode() || $("#lang").value === "vi";
      try {
        // đang sửa thì không ghi đè lựa chọn đã nhớ cho học phần mới
        if (!set) localStorage.setItem("quizviet.sep", JSON.stringify({
          f: $("#fmt").value, l: $("#lang").value,
          t: $("#sepTerm").value, tc: $("#sepTermCustom").value,
          c: $("#sepCard").value, cc: $("#sepCardCustom").value
        }));
      } catch (e) {}
      updateCount();
    }
    try {
      var pref = JSON.parse(localStorage.getItem("quizviet.sep") || "{}");
      if (pref.f) $("#fmt").value = pref.f;
      $("#lang").value = LANGS[pref.l] ? pref.l : "fr";
      if (pref.t) $("#sepTerm").value = pref.t;
      if (pref.tc) $("#sepTermCustom").value = pref.tc;
      if (pref.c) $("#sepCard").value = pref.c;
      if (pref.cc) $("#sepCardCustom").value = pref.cc;
    } catch (e) {}
    if (set) {   // sửa học phần cũ thì theo đúng kiểu và ngôn ngữ của nó
      $("#fmt").value = mcqSet ? "mcq" : "pair";
      $("#lang").value = termLang(set);
      // ô nhập được dựng bằng Tab giữa hai mặt, nên không dùng cách tách đã nhớ (vd. dấu phẩy sẽ cắt nát thẻ)
      $("#sepTerm").value = "auto";
      $("#sepCard").value = multiline ? "blank" : "newline";
    }
    ["#fmt", "#lang", "#sepTerm", "#sepCard", "#sepTermCustom", "#sepCardCustom"].forEach(function (s) {
      $(s).addEventListener("change", syncSepUI);
      $(s).addEventListener("input", syncSepUI);
    });
    syncSepUI();

    /* --- Tab chèn ký tự tab thay vì nhảy focus; Esc rồi Tab để rời ô --- */
    var bulk = $("#bulk"), tabOut = false;
    bulk.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        tabOut = true;
        toast("Nhấn Tab để rời ô nhập.");
        return;
      }
      if (e.key !== "Tab") { tabOut = false; return; }
      if (tabOut || e.shiftKey) { tabOut = false; return; }   // để trình duyệt chuyển focus
      e.preventDefault();
      var inserted = false;
      try { inserted = document.execCommand("insertText", false, "\t"); } catch (err) { inserted = false; }
      if (!inserted) {
        var s = bulk.selectionStart, en = bulk.selectionEnd;
        bulk.value = bulk.value.slice(0, s) + "\t" + bulk.value.slice(en);
        bulk.selectionStart = bulk.selectionEnd = s + 1;
      }
      updateCount();
    });
    bulk.addEventListener("input", updateCount);
    $("#cancelBtn").addEventListener("click", function () { history.back(); });

    /* --- tự điền nghĩa: dịch từng dòng mới có thuật ngữ --- */
    $("#fillBtn").addEventListener("click", function () {
      var btn = this, label = btn.textContent, lang = $("#lang").value, sep = termSep();
      var lines = bulk.value.split(/\r?\n/), todo = [];
      lines.forEach(function (ln, k) {
        var raw = ln.trim(), p = raw && splitPair(raw, sep);
        if (raw && !(p && p.def)) todo.push(k);
      });
      if (!todo.length) return toast("Dòng nào cũng đã có nghĩa. Dán mỗi dòng một từ rồi bấm lại nhé.");
      var total = todo.length, fail = 0;
      btn.disabled = true;
      bulk.readOnly = true;
      (function nextLine() {
        if (!todo.length) {
          btn.disabled = false;
          bulk.readOnly = false;
          btn.textContent = label;
          return toast(fail ? "Đã điền " + (total - fail) + "/" + total + " dòng. Dòng chưa dịch được thì bạn gõ tay nhé."
            : "Đã điền nghĩa cho " + total + " dòng. Đọc lại trước khi lưu nhé.");
        }
        var k = todo.shift(), term = lines[k].trim();
        btn.textContent = "Đang dịch " + (total - todo.length) + "/" + total + "…";
        translate(noGender(term), lang, "vi").then(function (vi) {
          vi = vi.trim();
          // giữ chữ thường như thuật ngữ gốc: "apprendre" → "học" chứ không phải "Học"
          if (term.charAt(0) === term.charAt(0).toLowerCase()) vi = vi.charAt(0).toLowerCase() + vi.slice(1);
          lines[k] = term + (sep || "\t") + vi;
          bulk.value = lines.join("\n");
          updateCount();
        }, function () { fail++; }).then(nextLine);
      })();
    });

    $("#saveBtn").addEventListener("click", function () {
      var title = $("#title").value.trim();
      var pairs = parse($("#bulk").value).pairs;
      if (!title) return toast("Vui lòng nhập tiêu đề học phần.");
      if (!pairs.length) return toast(mcqMode() ? "Cần ít nhất một câu hỏi đủ 4 đáp án và có đáp án đúng." : "Cần ít nhất một thẻ hợp lệ.");

      var old = {};
      if (set) set.terms.forEach(function (t) { old[t.term + "|" + t.def] = t; });

      var target = set || { id: uid(), created: Date.now(), lastScore: null };
      target.title = title;
      target.desc = $("#desc").value.trim();
      target.lang = $("#lang").value;
      target.terms = pairs.map(function (p) {
        var prev = old[p.term + "|" + p.def];
        return {
          id: prev ? prev.id : uid(),
          term: p.term,
          def: p.def,
          starred: prev ? prev.starred : false,
          box: prev ? prev.box : 0,
          options: p.options
        };
      });
      Store.upsert(Store.normalizeSet(target));
      toast("Đã lưu " + plural(pairs.length, mcqMode() ? "câu hỏi" : "thẻ") + ".");
      go("/set/" + encodeURIComponent(target.id));
    });
  }

  /* =========================================================
     4. THẺ GHI NHỚ
     ========================================================= */
  function viewFlashcards(id, onlyIds) {
    var set = Store.get(id);
    if (!set || !set.terms.length) return go("/set/" + encodeURIComponent(id));
    var order = onlyIds ? set.terms.filter(function (t) { return onlyIds.indexOf(t.id) >= 0; }) : set.terms.slice();
    var i = 0, flipped = false, defFirst = false, lang = termLang(set);
    var sorted = {};   // id → true (đã biết) / false (đang học), như chế độ theo dõi tiến độ của Quizlet

    function question(t) {
      return termHTML(set, t) + (t.options ? '<div class="fc-opts">' + t.options.map(function (o, k) {
        return "<div>" + LETTERS[k] + ". " + defHTML(set, t, o) + "</div>";
      }).join("") + '</div>' : "");
    }
    function answer(t) { return (t.options ? letterOf(t) + ". " : "") + defHTML(set, t, t.def); }

    render(crumbs(set, "Thẻ ghi nhớ") + '<div id="fcMain">' +
      '<div class="row-between" style="margin-bottom:10px">' +
        '<h1>Thẻ ghi nhớ</h1>' +
        '<div class="row">' +
          '<button class="btn btn-sm" id="shuffleBtn">Trộn thẻ</button>' +
          '<button class="btn btn-sm" id="sideBtn">Mặt trước: thuật ngữ</button>' +
          '<button class="btn btn-sm" id="starOnly">★ Chỉ thẻ khó</button>' +
        '</div>' +
      '</div>' +
      '<div class="progress-head"><span id="pos"></span><span>Space: lật · ←/→: chuyển thẻ · 1: đang học · 2: đã biết</span></div>' +
      '<div class="bar" style="margin-bottom:14px"><i id="fcBar" style="width:0"></i></div>' +
      '<div class="fc-stage">' +
        '<button class="icon-btn fc-say" id="sayBtn" title="Đọc to mặt đang xem" aria-label="Đọc to">🔊</button>' +
        (isMCQ(set) || lang === "vi" ? '' : '<button class="icon-btn fc-look" id="lookBtn" title="Tra từ" aria-label="Tra từ">🔍</button>') +
        '<div class="fc" id="fc">' +
          '<div class="fc-face front"><div class="txt" id="front"></div><div class="hint">Nhấn để lật thẻ</div></div>' +
          '<div class="fc-face back"><div class="txt" id="back"></div><div class="hint">Nhấn để lật lại</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="fc-nav">' +
        '<button class="btn" id="prev">← Trước</button>' +
        '<span class="fc-count" id="count"></span>' +
        '<button class="btn" id="next">Sau →</button>' +
      '</div>' +
      '<div class="row" style="justify-content:center;margin-top:16px">' +
        '<button class="btn track-still" id="stillBtn">✘ Đang học <span class="chip" id="nStill">0</span></button>' +
        '<button class="btn track-know" id="knowBtn">✔ Đã biết <span class="chip" id="nKnow">0</span></button>' +
      '</div>' +
      '<div class="row" style="justify-content:center;margin-top:12px">' +
        '<button class="btn btn-sm" id="markStar">☆ Đánh dấu thẻ này</button>' +
        '<a class="btn btn-sm btn-ghost" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Kết thúc</a>' +
      '</div></div>');

    function draw() {
      if (!order.length) { $("#front").textContent = "Không có thẻ nào."; return; }
      i = Math.max(0, Math.min(i, order.length - 1));
      var t = order[i];
      flipped = false;
      $("#fc").classList.remove("flip");
      $("#front").innerHTML = defFirst ? answer(t) : question(t);
      $("#back").innerHTML = defFirst ? question(t) : answer(t);
      var know = 0, still = 0;
      order.forEach(function (x) { if (sorted[x.id] === true) know++; else if (sorted[x.id] === false) still++; });
      $("#nKnow").textContent = know;
      $("#nStill").textContent = still;
      $("#count").textContent = (i + 1) + " / " + order.length;
      $("#pos").textContent = "Thẻ " + (i + 1) + " trên " + order.length;
      $("#fcBar").style.width = ((i + 1) / order.length * 100) + "%";
      $("#markStar").textContent = t.starred ? "★ Đã đánh dấu" : "☆ Đánh dấu thẻ này";
      $("#prev").disabled = i === 0;
      $("#next").disabled = i === order.length - 1;
    }
    function flip() { flipped = !flipped; $("#fc").classList.toggle("flip", flipped); }
    function step(d) { i += d; draw(); }

    /* phân loại thẻ rồi sang thẻ sau; hết lượt thì tổng kết và cho ôn lại thẻ đang học */
    function sortCard(know) {
      sorted[order[i].id] = know;
      if (i < order.length - 1) return step(1);
      var still = order.filter(function (t) { return sorted[t.id] !== true; });
      onKeys(null);
      $("#fcMain").innerHTML = '<div class="card panel center">' +
        '<p style="font-size:3rem;margin:0">' + (still.length ? "💪" : "🎉") + '</p>' +
        '<h1>' + (still.length ? "Bạn đã biết " + (order.length - still.length) + "/" + order.length + " thẻ"
          : "Bạn đã biết hết " + plural(order.length, "thẻ") + "!") + '</h1>' +
        (still.length ? '<p class="muted">Còn ' + plural(still.length, "thẻ") + ' đang học. Ôn lại riêng những thẻ này nhé.</p>' : '') + quoteHTML() +
        '<div class="row" style="justify-content:center">' +
          (still.length ? '<button class="btn btn-primary" id="reStill">Ôn lại ' + plural(still.length, "thẻ") + ' đang học</button>' : '') +
          '<button class="btn" id="reAll">Học lại tất cả</button>' +
          '<a class="btn btn-ghost" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Về học phần</a>' +
        '</div></div>';
      if (still.length) $("#reStill").addEventListener("click", function () {
        viewFlashcards(id, still.map(function (t) { return t.id; }));
      });
      $("#reAll").addEventListener("click", function () { viewFlashcards(id); });
    }

    draw();
    $("#fc").addEventListener("click", flip);
    $("#sayBtn").addEventListener("click", function () {
      var t = order[i];
      if (t) { if (defFirst === flipped) speak(t.term, lang); else speak(t.def, "vi"); }   // mặt thuật ngữ đọc giọng của học phần
    });
    if ($("#lookBtn")) $("#lookBtn").addEventListener("click", function () {
      if (order[i]) openLookup(order[i].term, lang, order[i].def);
    });
    $("#stillBtn").addEventListener("click", function () { sortCard(false); });
    $("#knowBtn").addEventListener("click", function () { sortCard(true); });
    $("#prev").addEventListener("click", function () { step(-1); });
    $("#next").addEventListener("click", function () { step(1); });
    $("#shuffleBtn").addEventListener("click", function () { order = shuffle(order); i = 0; sorted = {}; draw(); toast("Đã trộn thẻ."); });
    $("#sideBtn").addEventListener("click", function () {
      defFirst = !defFirst;
      $("#sideBtn").textContent = defFirst ? "Mặt trước: định nghĩa" : "Mặt trước: thuật ngữ";
      draw();
    });
    $("#starOnly").addEventListener("click", function () {
      var starred = set.terms.filter(function (t) { return t.starred; });
      if (!starred.length) return toast("Bạn chưa đánh dấu thẻ nào.");
      order = starred; i = 0; draw();
      toast("Đang học " + plural(starred.length, "thẻ") + " đã đánh dấu.");
    });
    $("#markStar").addEventListener("click", function (e) {
      e.stopPropagation();
      var t = order[i];
      t.starred = !t.starred;
      set.terms.forEach(function (x) { if (x.id === t.id) x.starred = t.starred; });
      Store.upsert(set);
      draw();
    });
    onKeys(function (e) {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); }
      else if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "1") sortCard(false);
      else if (e.key === "2") sortCard(true);
    });
  }

  /* =========================================================
     5. CHẾ ĐỘ HỌC (Leitner: hộp 0 → 3 là đã thuộc)
     ========================================================= */
  function viewLearn(id) {
    var set = Store.get(id);
    if (!set || !set.terms.length) return go("/set/" + encodeURIComponent(id));

    var queue = [], current = null, answered = false;
    var stats = { right: 0, wrong: 0 };

    function buildQueue() {
      var pending = set.terms.filter(function (t) { return t.box < 3; });
      queue = shuffle(pending).slice(0, 10);
    }

    function nextQuestion() {
      if (!queue.length) buildQueue();
      if (!queue.length) return finish();
      current = queue.shift();
      answered = false;
      drawQuestion();
    }

    function header() {
      var done = mastered(set), pct = Math.round(done / set.terms.length * 100);
      return crumbs(set, "Học") +
        '<div class="progress-head"><span>Đã thuộc ' + done + '/' + set.terms.length + '</span><span>✔ ' + stats.right + ' · ✘ ' + stats.wrong + '</span></div>' +
        '<div class="bar" style="margin-bottom:22px"><i style="width:' + pct + '%"></i></div>';
    }

    function drawQuestion() {
      // tự luận chỉ khi không đủ 4 thẻ để tạo trắc nghiệm; câu hỏi A–D luôn trắc nghiệm
      var useWritten = !current.options && set.terms.length < 4;
      var html = header() + '<div class="card panel">' +
        '<p class="muted" style="font-size:.85rem;margin:0">' + (useWritten ? "Nhập định nghĩa" : current.options ? "Chọn đáp án đúng" : "Chọn định nghĩa đúng") + '</p>' +
        '<div class="q-prompt">' + termHTML(set, current) + '</div>';

      if (useWritten) {
        html += '<input type="text" id="ansInput" autocomplete="off" placeholder="Nhập câu trả lời rồi nhấn Enter…">' +
          '<div class="row" style="margin-top:14px">' +
            '<button class="btn btn-primary" id="submitBtn">Trả lời</button>' +
            '<button class="btn btn-ghost" id="dontKnow">Chưa biết</button>' +
          '</div>';
      } else {
        var opts = choicesFor(set, current);
        html += '<div class="choices">' + opts.map(function (o, k) {
          return '<button class="choice" data-opt="' + esc(o) + '"><kbd>' + (k + 1) + '</kbd>' + defHTML(set, current, o) + '</button>';
        }).join("") + '</div>';
      }
      html += '<div id="fb"></div></div>' +
        '<div class="row" style="margin-top:16px">' +
          '<a class="btn btn-sm btn-ghost" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Kết thúc phiên học</a>' +
        '</div>';
      render(html);

      if (useWritten) {
        var inp = $("#ansInput");
        inp.focus();
        $("#submitBtn").addEventListener("click", function () { checkWritten(inp.value); });
        $("#dontKnow").addEventListener("click", function () { checkWritten(""); });
        onKeys(function (e) {
          if (e.key === "Enter") {
            e.preventDefault();
            if (answered) nextQuestion(); else checkWritten(inp.value);
          }
        });
      } else {
        $$(".choice").forEach(function (b) {
          b.addEventListener("click", function () { checkChoice(b, b.getAttribute("data-opt")); });
        });
        onKeys(function (e) {
          if (answered && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); return nextQuestion(); }
          var n = parseInt(e.key, 10);
          if (n >= 1 && n <= 4) {
            var b = $$(".choice")[n - 1];
            if (b && !answered) checkChoice(b, b.getAttribute("data-opt"));
          }
        });
      }
    }

    function grade(ok) {
      answered = true;
      set.terms.forEach(function (t) {
        if (t.id !== current.id) return;
        t.box = ok ? 3 : 0;   // đúng một lần là thuộc, không hỏi lại; sai thì xếp cuối hàng để hỏi lại
      });
      if (ok) stats.right++; else { stats.wrong++; queue.push(current); }
      Store.upsert(set);
    }

    function feedback(ok) {
      $("#fb").innerHTML = '<div class="feedback ' + (ok ? "ok" : "bad") + '">' +
        (ok ? "✔ Chính xác!" : "✘ Đáp án đúng: " + esc(current.def)) +
        '</div>' +
        '<div class="row" style="margin-top:14px"><button class="btn btn-primary" id="contBtn">Tiếp tục (Enter)</button></div>';
      $("#contBtn").addEventListener("click", nextQuestion);
    }

    function checkChoice(btn, val) {
      if (answered) return;
      var ok = val === current.def;
      grade(ok);
      $$(".choice").forEach(function (b) {
        b.disabled = true;
        if (b.getAttribute("data-opt") === current.def) b.classList.add("correct");
      });
      if (!ok) btn.classList.add("wrong");
      feedback(ok);
    }

    function checkWritten(val) {
      if (answered) return;
      var ok = normAnswer(val) !== "" && normAnswer(val) === normAnswer(current.def);
      grade(ok);
      $("#ansInput").disabled = true;
      $("#submitBtn").disabled = true;
      $("#dontKnow").disabled = true;
      feedback(ok);
    }

    function finish() {
      onKeys(null);
      render(crumbs(set, "Học") +
        '<div class="card panel center">' +
          '<p style="font-size:3rem;margin:0">🎉</p>' +
          '<h1>Bạn đã thuộc toàn bộ học phần!</h1>' +
          '<p class="muted">Tất cả ' + plural(set.terms.length, "thẻ") + ' đã đạt mức thành thạo.</p>' + quoteHTML() +
          '<div class="stats">' +
            '<div class="stat"><b>' + stats.right + '</b>câu đúng</div>' +
            '<div class="stat"><b>' + stats.wrong + '</b>câu sai</div>' +
          '</div>' +
          '<div class="row" style="justify-content:center">' +
            '<button class="btn btn-primary" id="again">Học lại từ đầu</button>' +
            '<a class="btn" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Về học phần</a>' +
          '</div>' +
        '</div>');
      $("#again").addEventListener("click", function () {
        set.terms.forEach(function (t) { t.box = 0; });
        Store.upsert(set);
        viewLearn(id);
      });
    }

    buildQueue();
    nextQuestion();
  }

  /* =========================================================
     5b. NGHE – VIẾT: nghe thuật ngữ rồi gõ lại; sai thì hỏi lại cuối lượt
     ========================================================= */
  function viewDictation(id) {
    var set = Store.get(id);
    if (!set || !set.terms.length || isMCQ(set)) return go("/set/" + encodeURIComponent(id));
    var lang = termLang(set);
    var queue = shuffle(set.terms), total = queue.length, current = null, answered = false;
    var stats = { right: 0, near: 0, wrong: 0 }, missed = {}, cleared = 0;

    /* "l'eau (f)" → gõ "l'eau" là đủ; ghi chú giống trong ngoặc không bắt gõ */
    function expected(t) { return noGender(t.term); }

    function next() {
      if (!queue.length) return finish();
      current = queue.shift();
      answered = false;
      draw();
      speak(current.term, lang);
    }

    function draw() {
      var pct = Math.round(cleared / total * 100);
      render(crumbs(set, "Nghe – viết") +
        '<div class="progress-head"><span>Đã xong ' + cleared + '/' + total + '</span><span>✔ ' + stats.right + ' · ≈ ' + stats.near + ' · ✘ ' + stats.wrong + '</span></div>' +
        '<div class="bar" style="margin-bottom:22px"><i style="width:' + pct + '%"></i></div>' +
        '<div class="card panel dict">' +
          '<p class="muted" style="font-size:.85rem;margin:0">Nghe rồi gõ lại ' + LANGS[lang][1] + '</p>' +
          '<div class="dict-play">' +
            '<button class="btn btn-primary btn-lg" id="playBtn">🔊 Nghe</button>' +
            '<button class="btn" id="slowBtn">🐢 Nghe chậm</button>' +
            '<button class="btn btn-ghost" id="hintBtn">💡 Gợi ý nghĩa</button>' +
          '</div>' +
          '<p class="dict-hint" id="hint" hidden>' + esc(current.def) + '</p>' +
          '<input type="text" id="ansInput" autocomplete="off" autocapitalize="off" spellcheck="false" lang="' + LANGS[lang][0] + '" placeholder="Gõ điều bạn nghe được rồi nhấn Enter…">' +
          (lang === "fr" ? accentBar() : '') +
          '<div class="row" style="margin-top:14px">' +
            '<button class="btn btn-primary" id="submitBtn">Kiểm tra</button>' +
            '<button class="btn btn-ghost" id="dontKnow">Chưa nghe ra</button>' +
          '</div>' +
          '<div id="fb"></div>' +
        '</div>' +
        '<div class="row" style="margin-top:16px"><a class="btn btn-sm btn-ghost" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Kết thúc</a></div>');

      var inp = $("#ansInput");
      inp.focus();
      $("#playBtn").addEventListener("click", function () { speak(current.term, lang); inp.focus(); });
      $("#slowBtn").addEventListener("click", function () { speak(current.term, lang, 0.6); inp.focus(); });
      $("#hintBtn").addEventListener("click", function () { $("#hint").hidden = false; inp.focus(); });
      $("#submitBtn").addEventListener("click", function () { check(inp.value); });
      $("#dontKnow").addEventListener("click", function () { check(""); });
      onKeys(function (e) {
        if (e.key !== "Enter") return;
        e.preventDefault();
        if (answered) next(); else check(inp.value);
      });
    }

    function check(val) {
      if (answered) return;
      answered = true;
      var want = expected(current), a = normAnswer(val), b = normAnswer(want);
      // chỉ sai dấu thanh, dấu nháy hay khoảng cách ("lecole" ↔ "l'école") thì tính gần đúng
      function loose(s) { return window.QV.fold(s).replace(/\s+/g, ""); }
      var res = a && a === b ? "ok" : a && loose(a) === loose(b) ? "near" : "bad";
      if (res === "ok") stats.right++;
      else if (res === "near") { stats.near++; missed[current.id] = "near"; }
      else { stats.wrong++; missed[current.id] = "bad"; queue.push(current); }   // sai thì nghe lại ở cuối lượt
      if (res !== "bad") cleared++;
      ["#ansInput", "#submitBtn", "#dontKnow"].forEach(function (s) { $(s).disabled = true; });
      $("#fb").innerHTML = '<div class="feedback ' + (res === "ok" ? "ok" : res === "near" ? "near" : "bad") + '">' +
        (res === "ok" ? "✔ Chính xác!" : res === "near" ? "≈ Gần đúng, chú ý dấu: " : "✘ Đáp án: ") +
        (res === "ok" ? "" : '<b>' + esc(want) + '</b>') +
        ' <span class="muted">· ' + esc(current.def) + '</span></div>' +
        '<div class="row" style="margin-top:14px"><button class="btn btn-primary" id="contBtn">Tiếp tục (Enter)</button>' +
        '<button class="btn btn-ghost" id="againBtn">🔊 Nghe lại</button></div>';
      $("#contBtn").addEventListener("click", next);
      $("#againBtn").addEventListener("click", function () { speak(current.term, lang); });
    }

    function finish() {
      onKeys(null);
      var list = set.terms.filter(function (t) { return missed[t.id]; });
      render(crumbs(set, "Nghe – viết") +
        '<div class="card panel center">' +
          '<p style="font-size:3rem;margin:0">' + (list.length ? "💪" : "🎉") + '</p>' +
          '<h1>' + (list.length ? "Xong lượt nghe – viết!" : "Bạn viết đúng hết rồi!") + '</h1>' + quoteHTML() +
          '<div class="stats">' +
            '<div class="stat"><b>' + stats.right + '</b>lượt đúng</div>' +
            '<div class="stat"><b>' + stats.near + '</b>lượt sai dấu</div>' +
            '<div class="stat"><b>' + stats.wrong + '</b>lượt sai</div>' +
          '</div>' +
          '<div class="row" style="justify-content:center">' +
            (list.length ? '<button class="btn btn-primary" id="reMissed">Luyện lại ' + plural(list.length, "từ") + ' còn sai</button>' : '') +
            '<button class="btn" id="reAll">Luyện lại tất cả</button>' +
            '<a class="btn btn-ghost" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Về học phần</a>' +
          '</div>' +
        '</div>' +
        (list.length ? '<h2 style="margin-top:28px">Từ cần chú ý</h2><div class="card panel">' + list.map(function (t) {
          return '<div class="review-item"><div class="q">' + esc(expected(t)) + ' <span class="muted">· ' + esc(t.def) + '</span></div>' +
            '<div>' + (missed[t.id] === "near" ? '<span class="near-txt">≈ sai dấu</span>' : '<span style="color:var(--bad)">✘ đã nghe sai</span>') + '</div></div>';
        }).join("") + '</div>' : ''));
      if (list.length) $("#reMissed").addEventListener("click", function () {
        queue = shuffle(list); total = queue.length; cleared = 0; missed = {};
        stats = { right: 0, near: 0, wrong: 0 };
        next();
      });
      $("#reAll").addEventListener("click", function () { viewDictation(id); });
    }

    next();
  }

  /* =========================================================
     5c. TRA TỪ & DỊCH
     ========================================================= */
  function viewTools() {
    render('<h1>Tra từ &amp; dịch</h1>' +
      '<div class="tools-grid">' +
        '<section class="card panel">' +
          '<h2>🔍 Tra từ tiếng Pháp</h2>' +
          '<p class="muted">Loại từ, giống, nghĩa tiếng Việt, phát âm và link tới Larousse, Le Robert, chia động từ.</p>' +
          '<form class="row" id="lkForm"><input type="text" id="lkWord" lang="fr-FR" autocomplete="off" placeholder="VD: apprendre, la fraise" style="flex:1;min-width:0">' +
            '<button class="btn btn-primary">Tra</button></form>' +
          accentBar() +
        '</section>' +
        '<section class="card panel">' +
          '<h2>🌐 Dịch Pháp ↔ Việt</h2>' +
          '<div class="field"><select id="dir" style="max-width:220px">' +
            '<option value="fr>vi">Tiếng Pháp → Tiếng Việt</option><option value="vi>fr">Tiếng Việt → Tiếng Pháp</option>' +
          '</select></div>' +
          '<textarea id="src" rows="4" placeholder="Gõ hoặc dán câu cần dịch (Ctrl + Enter để dịch)"></textarea>' +
          accentBar() +
          '<div class="row" style="margin-top:10px"><button class="btn btn-primary" id="trBtn">Dịch</button>' +
            '<button class="btn btn-ghost" id="srcSay" title="Nghe câu gốc">🔊 Nghe câu gốc</button></div>' +
          '<div class="tr-out" id="out" hidden><p id="outTxt"></p><button class="icon-btn" id="outSay" title="Nghe bản dịch" aria-label="Nghe bản dịch">🔊</button></div>' +
        '</section>' +
      '</div>' +
      '<p class="muted" style="font-size:.85rem">Chrome trên máy tính dịch ngay trên máy, không giới hạn. Trình duyệt khác dùng dịch online miễn phí, khoảng 5.000 ký tự mỗi ngày; nội dung bạn tra và dịch được gửi tới Wiktionary hoặc MyMemory.</p>');

    function dir() { return $("#dir").value.split(">"); }
    $("#lkForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var w = $("#lkWord").value.trim();
      if (w) openLookup(w, "fr"); else toast("Gõ một từ tiếng Pháp để tra.");
    });
    function run() {
      var text = $("#src").value.trim(), d = dir();
      if (!text) return toast("Gõ câu cần dịch trước nhé.");
      $("#out").hidden = false;
      $("#outTxt").textContent = "Đang dịch…";
      translate(text, d[0], d[1]).then(function (r) { $("#outTxt").textContent = r; },
        function (e) { $("#outTxt").textContent = "Chưa dịch được: " + e.message; });
    }
    $("#trBtn").addEventListener("click", run);
    $("#src").addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } });
    $("#srcSay").addEventListener("click", function () { if ($("#src").value.trim()) speak($("#src").value, dir()[0]); });
    $("#outSay").addEventListener("click", function () { speak($("#outTxt").textContent, dir()[1]); });
  }

  /* =========================================================
     6. KIỂM TRA
     ========================================================= */
  function viewTest(id) {
    var set = Store.get(id);
    if (!set || !set.terms.length) return go("/set/" + encodeURIComponent(id));
    var maxQ = Math.min(20, set.terms.length);

    render(crumbs(set, "Kiểm tra") +
      '<h1>Tạo bài kiểm tra</h1>' +
      '<div class="card panel">' +
        '<div class="field"><label for="num">Số câu hỏi (tối đa ' + maxQ + ')</label>' +
          '<input type="text" id="num" value="' + maxQ + '" style="max-width:120px"></div>' +
        '<div class="field"><label>Dạng câu hỏi</label>' +
          '<div class="row">' +
            '<label class="row" style="font-weight:500"><input type="checkbox" id="tMC" checked style="width:auto"> Trắc nghiệm</label>' +
            '<label class="row" style="font-weight:500"><input type="checkbox" id="tTF" checked style="width:auto"> Đúng / Sai</label>' +
            '<label class="row" style="font-weight:500"><input type="checkbox" id="tWR" style="width:auto"> Tự luận</label>' +
          '</div></div>' +
        '<button class="btn btn-primary btn-lg" id="startBtn">Bắt đầu kiểm tra</button>' +
      '</div>' +
      (set.lastScore != null ? '<p class="muted">Điểm lần trước: <b>' + set.lastScore + '%</b></p>' : ''));

    $("#startBtn").addEventListener("click", function () {
      var types = [];
      if ($("#tMC").checked) types.push("mc");
      if ($("#tTF").checked) types.push("tf");
      if ($("#tWR").checked) types.push("wr");
      if (!types.length) return toast("Chọn ít nhất một dạng câu hỏi.");
      if (set.terms.length < 4) types = types.filter(function (t) { return t !== "mc"; });
      if (!types.length) types = ["wr"];
      var n = Math.max(1, Math.min(maxQ, parseInt($("#num").value, 10) || maxQ));
      runTest(set, buildTest(set, n, types));
    });
  }

  function buildTest(set, n, types) {
    return shuffle(set.terms).slice(0, n).map(function (t, i) {
      var type = types[i % types.length];
      if (t.options && type === "wr") type = "mc";
      if (type === "mc") {
        return { type: "mc", term: t, prompt: t.term, options: choicesFor(set, t), answer: t.def };
      }
      if (type === "tf") {
        var truthy = Math.random() < 0.5;
        var shown = t.def;
        if (!truthy) {
          // câu hỏi A–D thì lấy một đáp án sai của chính nó, nghe hợp lý hơn
          var others = t.options
            ? t.options.filter(function (o) { return o !== t.def; })
            : set.terms.filter(function (x) { return x.id !== t.id && x.def !== t.def; }).map(function (x) { return x.def; });
          if (others.length) shown = shuffle(others)[0]; else truthy = true;
        }
        return { type: "tf", term: t, prompt: t.term, shown: shown, answer: truthy ? "true" : "false" };
      }
      return { type: "wr", term: t, prompt: t.term, answer: t.def };
    });
  }

  function runTest(set, qs) {
    var answers = [];
    for (var k = 0; k < qs.length; k++) answers.push("");

    var body = qs.map(function (q, i) {
      var h = '<div class="card panel" data-q="' + i + '">' +
        '<p class="muted" style="font-size:.82rem;margin:0">Câu ' + (i + 1) + ' / ' + qs.length +
        ' · ' + (q.type === "mc" ? "Trắc nghiệm" : q.type === "tf" ? "Đúng / Sai" : "Tự luận") + '</p>';
      if (q.type === "mc") {
        h += '<div class="q-prompt">' + termHTML(set, q.term) + '</div>' +
          '<div class="choices">' + q.options.map(function (o) {
            return '<button class="choice" data-pick="' + esc(o) + '" data-i="' + i + '">' + defHTML(set, q.term, o) + '</button>';
          }).join("") + '</div>';
      } else if (q.type === "tf") {
        h += '<div class="q-prompt">' + termHTML(set, q.term) + ' &nbsp;=&nbsp; <span style="color:var(--brand-ink)">' + defHTML(set, q.term, q.shown) + '</span></div>' +
          '<div class="choices" style="grid-template-columns:repeat(2,1fr);max-width:420px">' +
            '<button class="choice" data-pick="true" data-i="' + i + '">✔ Đúng</button>' +
            '<button class="choice" data-pick="false" data-i="' + i + '">✘ Sai</button>' +
          '</div>';
      } else {
        h += '<div class="q-prompt">' + termHTML(set, q.term) + '</div>' +
          '<input type="text" data-write="' + i + '" autocomplete="off" placeholder="Nhập định nghĩa…">';
      }
      return h + '</div>';
    }).join("");

    render(crumbs(set, "Kiểm tra") +
      '<div class="row-between" style="margin-bottom:16px"><h1>Bài kiểm tra</h1>' +
      '<span class="muted">' + plural(qs.length, "câu") + '</span></div>' +
      body +
      '<div class="row" style="margin:18px 0 40px">' +
        '<button class="btn btn-primary btn-lg" id="gradeBtn">Chấm điểm</button>' +
        '<a class="btn btn-ghost" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Thoát</a>' +
      '</div>');

    var view = $("#view");
    view.addEventListener("click", function (e) {
      var b = e.target.closest("[data-pick]");
      if (!b) return;
      var i = +b.getAttribute("data-i");
      answers[i] = b.getAttribute("data-pick");
      $$('[data-q="' + i + '"] .choice').forEach(function (x) { x.classList.remove("sel"); });
      b.classList.add("sel");
    });
    view.addEventListener("input", function (e) {
      var inp = e.target.closest("[data-write]");
      if (inp) answers[+inp.getAttribute("data-write")] = inp.value;
    });

    $("#gradeBtn").addEventListener("click", function () {
      var right = 0;
      var details = qs.map(function (q, i) {
        var given = answers[i] || "";
        var ok = q.type === "wr"
          ? (normAnswer(given) !== "" && normAnswer(given) === normAnswer(q.answer))
          : given === q.answer;
        if (ok) right++;
        set.terms.forEach(function (t) {
          if (t.id !== q.term.id) return;
          t.box = ok ? 3 : 0;
        });
        return { q: q, given: given, ok: ok };
      });
      var pct = Math.round(right / qs.length * 100);
      set.lastScore = pct;
      Store.upsert(set);

      render(crumbs(set, "Kết quả") +
        '<div class="card panel center">' +
          '<p class="result-big">' + pct + '%</p>' +
          '<h2>' + (pct >= 80 ? "Xuất sắc!" : pct >= 50 ? "Khá tốt, tiếp tục nhé!" : "Cần ôn lại học phần này") + '</h2>' + quoteHTML() +
          '<div class="stats">' +
            '<div class="stat"><b>' + right + '</b>câu đúng</div>' +
            '<div class="stat"><b>' + (qs.length - right) + '</b>câu sai</div>' +
            '<div class="stat"><b>' + qs.length + '</b>tổng câu</div>' +
          '</div>' +
          '<div class="row" style="justify-content:center">' +
            '<button class="btn btn-primary" id="retry">Làm lại bài mới</button>' +
            '<a class="btn" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Về học phần</a>' +
          '</div>' +
        '</div>' +
        '<h2 style="margin-top:28px">Xem lại đáp án</h2>' +
        '<div class="card panel">' + details.map(function (d, i) {
          return '<div class="review-item">' +
            '<div class="q">' + (i + 1) + '. ' + termHTML(set, d.q.term) +
              (d.q.type === "tf" ? ' <span class="muted">= ' + esc(d.q.shown) + '</span>' : '') + '</div>' +
            '<div>' + (d.ok
              ? '<span style="color:var(--ok)">✔ ' + esc(labelAnswer(d.q, d.given)) + '</span>'
              : '<span style="color:var(--bad)">✘ ' + esc(d.given ? labelAnswer(d.q, d.given) : "(bỏ trống)") +
                '</span><br><span class="muted">Đúng: ' + esc(labelAnswer(d.q, d.q.answer)) + '</span>') +
            '</div></div>';
        }).join("") + '</div>');
      $("#retry").addEventListener("click", function () { viewTest(set.id); });
    });
  }

  function labelAnswer(q, v) {
    if (q.type === "tf") return v === "true" ? "Đúng" : "Sai";
    return v;
  }

  /* =========================================================
     7. GHÉP THẺ
     ========================================================= */
  function viewMatch(id) {
    var set = Store.get(id);
    if (!set || set.terms.length < 2) {
      toast("Cần ít nhất 2 thẻ để chơi ghép thẻ.");
      return go("/set/" + encodeURIComponent(id));
    }
    var pairCount = Math.min(6, set.terms.length);
    var picked = shuffle(set.terms).slice(0, pairCount);
    var tiles = shuffle(
      picked.map(function (t) { return { key: t.id, text: t.term }; })
        .concat(picked.map(function (t) { return { key: t.id, text: t.def }; }))
    );

    var sel = null, left = pairCount, misses = 0, start = Date.now(), timer = null, locked = false;

    render(crumbs(set, "Ghép thẻ") +
      '<div class="row-between" style="margin-bottom:14px">' +
        '<h1>Ghép thẻ</h1>' +
        '<div class="row"><span class="timer" id="clock">0.0s</span>' +
        '<span class="chip" id="leftTag">' + left + ' cặp</span></div>' +
      '</div>' +
      '<p class="muted">Chọn một thuật ngữ rồi chọn định nghĩa tương ứng. Mỗi lần ghép sai bị cộng thêm 1 giây.</p>' +
      '<div class="match-grid" id="mg">' + tiles.map(function (t, i) {
        return '<button class="tile" data-i="' + i + '" data-key="' + esc(t.key) + '">' + esc(t.text) + '</button>';
      }).join("") + '</div>' +
      '<div class="row" style="margin-top:20px">' +
        '<button class="btn btn-sm" id="restart">Chơi lại</button>' +
        '<a class="btn btn-sm btn-ghost" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Thoát</a>' +
      '</div>');

    timer = setInterval(function () {
      var c = $("#clock");
      if (!c) { clearInterval(timer); return; }
      c.textContent = fmtTime(Date.now() - start + misses * 1000);
    }, 100);

    $("#mg").addEventListener("click", function (e) {
      var b = e.target.closest(".tile");
      if (!b || locked || b.classList.contains("done")) return;
      if (!sel) { sel = b; b.classList.add("sel"); return; }
      if (sel === b) { sel.classList.remove("sel"); sel = null; return; }

      var a = sel, ok = a.getAttribute("data-key") === b.getAttribute("data-key");
      sel = null;
      a.classList.remove("sel");
      if (ok) {
        a.classList.add("hit"); b.classList.add("hit");
        left--;
        $("#leftTag").textContent = left + " cặp";
        setTimeout(function () { a.classList.add("done"); b.classList.add("done"); }, 220);
        if (left === 0) win();
      } else {
        misses++;
        locked = true;
        a.classList.add("miss"); b.classList.add("miss");
        setTimeout(function () {
          a.classList.remove("miss"); b.classList.remove("miss");
          locked = false;
        }, 420);
      }
    });

    function win() {
      clearInterval(timer);
      var total = Date.now() - start + misses * 1000;
      setTimeout(function () {
        render(crumbs(set, "Ghép thẻ") +
          '<div class="card panel center">' +
            '<p style="font-size:3rem;margin:0">🏆</p>' +
            '<h1>Hoàn thành!</h1>' +
            '<p class="result-big">' + fmtTime(total) + '</p>' + quoteHTML() +
            '<div class="stats">' +
              '<div class="stat"><b>' + pairCount + '</b>cặp đã ghép</div>' +
              '<div class="stat"><b>' + misses + '</b>lần ghép sai</div>' +
            '</div>' +
            '<div class="row" style="justify-content:center">' +
              '<button class="btn btn-primary" id="again">Chơi lại</button>' +
              '<a class="btn" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Về học phần</a>' +
            '</div>' +
          '</div>');
        $("#again").addEventListener("click", function () { viewMatch(id); });
      }, 340);
    }

    $("#restart").addEventListener("click", function () { clearInterval(timer); viewMatch(id); });
  }

  /* =========================================================
     8. ÔN THI — đề trắc nghiệm 4 đáp án, tính giờ, chấm thang 10
     ========================================================= */
  function suggestMins(n) { return Math.ceil(n * 1.25); }   // như đề THPT: 40 câu / 50 phút

  function viewExam(id) {
    var set = Store.get(id);
    if (!set || !set.terms.length) return go("/set/" + encodeURIComponent(id));
    var usable = set.terms.filter(function (t) { return choicesFor(set, t).length === 4; });
    if (!usable.length) {
      toast("Cần ít nhất 4 thẻ có định nghĩa khác nhau, hoặc học phần dạng câu hỏi 4 đáp án.");
      return go("/set/" + encodeURIComponent(id));
    }
    var scopes = {
      all: usable,
      wrong: usable.filter(function (t) { return set.examWrong.indexOf(t.id) >= 0; }),
      star: usable.filter(function (t) { return t.starred; })
    };
    var n0 = Math.min(40, usable.length);

    render(crumbs(set, "Ôn thi") +
      '<h1>Ôn thi trắc nghiệm</h1>' +
      '<p class="muted">Đề 4 đáp án A–D như thi thật: tính giờ, đánh dấu câu phân vân, nộp bài rồi chấm theo thang điểm 10. ' +
        'Câu làm sai được ghi lại để ôn riêng lần sau.</p>' +
      '<div class="card panel">' +
        '<div class="sep-grid">' +
          '<div class="field"><label for="scope">Phạm vi câu hỏi</label><select id="scope">' +
            '<option value="all">Tất cả (' + scopes.all.length + ' câu)</option>' +
            (scopes.wrong.length ? '<option value="wrong">Câu đang làm sai (' + scopes.wrong.length + ')</option>' : '') +
            (scopes.star.length ? '<option value="star">Câu đánh dấu ★ (' + scopes.star.length + ')</option>' : '') +
          '</select></div>' +
          '<div class="field"><label for="num">Số câu</label><input type="number" id="num" min="1" value="' + n0 + '"></div>' +
          '<div class="field"><label for="mins">Thời gian (phút, 0 = không giới hạn)</label>' +
            '<input type="number" id="mins" min="0" value="' + suggestMins(n0) + '"></div>' +
        '</div>' +
        '<div class="row" style="margin-bottom:18px">' +
          '<label class="row" style="font-weight:500"><input type="checkbox" id="shufQ" checked> Trộn thứ tự câu hỏi</label>' +
          '<label class="row" style="font-weight:500"><input type="checkbox" id="shufA" checked> Trộn thứ tự đáp án</label>' +
        '</div>' +
        '<button class="btn btn-primary btn-lg" id="startBtn">Bắt đầu làm bài</button>' +
      '</div>' +
      (set.exams.length ? '<h2>Lịch sử ôn thi</h2><div class="card">' + set.exams.map(function (x) {
        return '<div class="term"><div class="t">' + fmtScore(x.right, x.total) + ' điểm</div>' +
          '<div class="d">' + x.right + '/' + x.total + ' câu đúng · làm trong ' + mmss(x.ms) + ' · ' +
          new Date(x.at).toLocaleString("vi-VN") + '</div></div>';
      }).join("") + '</div>' : ''));

    $("#scope").addEventListener("change", function () {
      var n = Math.min(40, scopes[this.value].length);
      $("#num").value = n;
      $("#mins").value = suggestMins(n);
    });
    $("#num").addEventListener("input", function () {
      var n = parseInt(this.value, 10);
      if (n > 0) $("#mins").value = suggestMins(n);
    });
    $("#startBtn").addEventListener("click", function () {
      var pool = scopes[$("#scope").value];
      var n = Math.max(1, Math.min(pool.length, parseInt($("#num").value, 10) || pool.length));
      var keep = !$("#shufA").checked;
      var picked = ($("#shufQ").checked ? shuffle(pool) : pool).slice(0, n);
      runExam(set, picked.map(function (t) { return { t: t, opts: choicesFor(set, t, keep) }; }),
        Math.max(0, parseFloat($("#mins").value) || 0) * 60000);
    });
  }

  function runExam(set, qs, limitMs) {
    var ans = qs.map(function () { return null; });     // chỉ số đáp án đã chọn trong q.opts
    var flag = qs.map(function () { return false; });
    var cur = 0, start = Date.now(), done = false, timer = null;

    render(crumbs(set, "Ôn thi") +
      '<div class="card exam-head">' +
        '<b id="exPos"></b>' +
        '<span class="timer" id="exClock"></span>' +
        '<div class="row">' +
          '<a class="btn btn-sm btn-ghost" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Thoát</a>' +
          '<button class="btn btn-sm btn-primary" id="exSubmit">Nộp bài</button>' +
        '</div>' +
      '</div>' +
      '<div class="exam-layout">' +
        '<div>' +
          '<div class="card panel" id="exQ"></div>' +
          '<div class="row">' +
            '<button class="btn" id="exPrev">← Câu trước</button>' +
            '<button class="btn" id="exFlag"></button>' +
            '<button class="btn" id="exNext">Câu sau →</button>' +
          '</div>' +
          '<p class="muted" style="font-size:.85rem;margin-top:12px">Phím tắt: A–D hoặc 1–4 chọn đáp án · ←/→ chuyển câu · F đánh dấu câu phân vân</p>' +
        '</div>' +
        '<aside class="card panel">' +
          '<b>Bảng câu hỏi</b>' +
          '<div class="palette" id="exPal"></div>' +
          '<p class="muted" id="exLeft" style="font-size:.85rem;margin:0"></p>' +
        '</aside>' +
      '</div>');

    function draw() {
      var q = qs[cur];
      $("#exPos").textContent = "Câu " + (cur + 1) + " / " + qs.length;
      $("#exQ").innerHTML = '<div class="q-prompt">' + termHTML(set, q.t) + '</div>' +
        '<div class="choices exam-choices">' + q.opts.map(function (o, k) {
          return '<button class="choice' + (ans[cur] === k ? " sel" : "") + '" data-k="' + k + '"><kbd>' + LETTERS[k] + '</kbd>' + defHTML(set, q.t, o) + '</button>';
        }).join("") + '</div>';
      $("#exFlag").textContent = flag[cur] ? "🚩 Bỏ đánh dấu" : "🚩 Đánh dấu";
      $("#exPrev").disabled = cur === 0;
      $("#exNext").disabled = cur === qs.length - 1;
      $("#exPal").innerHTML = qs.map(function (_, i) {
        return '<button class="pal' + (ans[i] != null ? " ans" : "") + (flag[i] ? " flag" : "") + (i === cur ? " cur" : "") +
          '" data-go="' + i + '" aria-label="Câu ' + (i + 1) + '">' + (i + 1) + '</button>';
      }).join("");
      var blank = ans.filter(function (a) { return a == null; }).length;
      $("#exLeft").textContent = "Đã làm " + (qs.length - blank) + "/" + qs.length + " câu" +
        (flag.indexOf(true) >= 0 ? " · 🚩 " + flag.filter(Boolean).length + " câu phân vân" : "");
    }
    function move(d) { cur = Math.max(0, Math.min(qs.length - 1, cur + d)); draw(); }
    function pick(k) { ans[cur] = k; draw(); }
    function toggleFlag() { flag[cur] = !flag[cur]; draw(); }

    function tick() {
      var c = $("#exClock");
      if (!c || done) return clearInterval(timer);         // đã rời trang thi
      var used = Date.now() - start;
      if (!limitMs) { c.textContent = "⏱ " + mmss(used); return; }
      var rem = limitMs - used;
      c.textContent = "⏱ " + mmss(rem);
      c.classList.toggle("warn", rem < 60000);
      if (rem <= 0) { toast("Hết giờ! Bài đã được nộp tự động."); submit(true); }
    }

    $("#exQ").addEventListener("click", function (e) {
      var b = e.target.closest("[data-k]");
      if (b) pick(+b.getAttribute("data-k"));
    });
    $("#exPal").addEventListener("click", function (e) {
      var b = e.target.closest("[data-go]");
      if (b) { cur = +b.getAttribute("data-go"); draw(); }
    });
    $("#exPrev").addEventListener("click", function () { move(-1); });
    $("#exNext").addEventListener("click", function () { move(1); });
    $("#exFlag").addEventListener("click", toggleFlag);
    $("#exSubmit").addEventListener("click", function () { submit(false); });
    onKeys(function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var k = LETTERS.indexOf(e.key.toUpperCase());
      if (k < 0 && /^[1-4]$/.test(e.key)) k = +e.key - 1;
      if (k >= 0) return pick(k);
      if (e.key === "ArrowRight") move(1);
      else if (e.key === "ArrowLeft") move(-1);
      else if (e.key === "f" || e.key === "F") toggleFlag();
    });

    function submit(force) {
      if (done) return;
      var blank = ans.filter(function (a) { return a == null; }).length;
      var flagged = flag.filter(Boolean).length;
      if (!force && (blank || flagged) && !confirm(
        (blank ? "Còn " + blank + " câu chưa làm. " : "") + (flagged ? flagged + " câu đang đánh dấu phân vân. " : "") + "Vẫn nộp bài?")) return;
      done = true;
      clearInterval(timer);
      onKeys(null);

      var used = limitMs ? Math.min(limitMs, Date.now() - start) : Date.now() - start;
      var right = 0, wrong = [];
      var res = qs.map(function (q, i) {
        var c = q.opts.indexOf(q.t.def), ok = ans[i] === c;
        if (ok) right++; else wrong.push(q);
        q.t.box = ok ? 3 : 0;      // làm đúng thì chế độ Học không hỏi lại câu này
        var w = set.examWrong.indexOf(q.t.id);
        if (ok && w >= 0) set.examWrong.splice(w, 1);
        if (!ok && w < 0) set.examWrong.push(q.t.id);
        return { q: q, c: c, a: ans[i], ok: ok };
      });
      set.exams = [{ at: Date.now(), right: right, total: qs.length, ms: used }].concat(set.exams).slice(0, 10);
      Store.upsert(set);

      var score = right / qs.length * 10, blankN = ans.filter(function (a) { return a == null; }).length;
      render(crumbs(set, "Kết quả ôn thi") +
        '<div class="card panel center">' +
          '<p class="result-big">' + fmtScore(right, qs.length) + '<small> / 10</small></p>' +
          '<h2>' + (score >= 8 ? "Rất tốt — sẵn sàng đi thi!" : score >= 6.5 ? "Khá ổn, ôn thêm các câu sai nhé." :
            score >= 5 ? "Đạt, nhưng cần ôn lại kỹ hơn." : "Cần ôn lại học phần này.") + '</h2>' + quoteHTML() +
          '<div class="stats">' +
            '<div class="stat"><b>' + right + '</b>câu đúng</div>' +
            '<div class="stat"><b>' + (qs.length - right - blankN) + '</b>câu sai</div>' +
            '<div class="stat"><b>' + blankN + '</b>bỏ trống</div>' +
            '<div class="stat"><b>' + mmss(used) + '</b>thời gian làm</div>' +
          '</div>' +
          '<div class="row" style="justify-content:center">' +
            (wrong.length ? '<button class="btn btn-primary" id="redoWrong">Làm lại ' + wrong.length + ' câu chưa đúng</button>' : '') +
            '<button class="btn" id="newExam">Đề mới</button>' +
            '<a class="btn" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Về học phần</a>' +
          '</div>' +
        '</div>' +
        '<div class="row-between" style="margin:28px 0 12px">' +
          '<h2 style="margin:0">Xem lại bài làm</h2>' +
          '<label class="row" style="font-weight:500"><input type="checkbox" id="onlyWrong"> Chỉ xem câu sai</label>' +
        '</div>' +
        '<div id="review">' + res.map(function (r, i) {
          return '<div class="card panel exam-review' + (r.ok ? "" : " is-wrong") + '">' +
            '<p class="muted" style="font-size:.82rem;margin:0">Câu ' + (i + 1) + ' · ' +
              (r.ok ? '<span style="color:var(--ok)">✔ Đúng</span>' : r.a == null ? "Bỏ trống" : '<span style="color:var(--bad)">✘ Sai</span>') + '</p>' +
            '<div class="q-prompt">' + termHTML(set, r.q.t) + '</div>' +
            '<div class="choices exam-choices">' + r.q.opts.map(function (o, k) {
              return '<div class="choice' + (k === r.c ? " correct" : k === r.a ? " wrong" : "") + '"><kbd>' + LETTERS[k] + '</kbd>' + defHTML(set, r.q.t, o) + '</div>';
            }).join("") + '</div>' +
          '</div>';
        }).join("") + '</div>');

      $("#onlyWrong").addEventListener("change", function () { $("#review").classList.toggle("only-wrong", this.checked); });
      $("#newExam").addEventListener("click", function () { viewExam(set.id); });
      if (wrong.length) $("#redoWrong").addEventListener("click", function () {
        runExam(set, shuffle(wrong).map(function (q) { return { t: q.t, opts: choicesFor(set, q.t) }; }),
          limitMs ? suggestMins(wrong.length) * 60000 : 0);
      });
    }

    draw();
    tick();
    timer = setInterval(tick, 250);
  }

  /* =========================================================
     9. TRÌNH PHÁT YOUTUBE / NHẠC — nằm ngoài #view nên vẫn phát khi chuyển trang
     ========================================================= */
  var PLAYER_KEY = "quizviet.player.v1";
  function initDock() {
    var dock = $("#dock"), btn = $("#dockBtn"), recent = [];
    try { recent = JSON.parse(localStorage.getItem(PLAYER_KEY) || "{}").recent || []; } catch (e) { recent = []; }
    var cc = false;
    try { cc = !!JSON.parse(localStorage.getItem(PLAYER_KEY) || "{}").cc; } catch (e) {}
    function save() { try { localStorage.setItem(PLAYER_KEY, JSON.stringify({ recent: recent, cc: $("#ytCC").checked })); } catch (e) {} }

    dock.innerHTML =
      '<div class="dock-head"><b id="dockTitle">Trình phát</b>' +
        '<span class="row"><button class="icon-btn" id="dockMin" title="Thu nhỏ (nhạc vẫn phát)" aria-label="Thu nhỏ">▾</button>' +
        '<button class="icon-btn" id="dockClose" title="Tắt trình phát" aria-label="Tắt trình phát">✕</button></span></div>' +
      '<div class="dock-body">' +
        '<div class="dock-tabs" role="tablist"><button class="on" data-tab="yt">YouTube</button><button data-tab="mp3">Nhạc trên máy</button></div>' +
        '<div data-pane="yt">' +
          '<form class="dock-form" id="ytForm"><input type="text" id="ytUrl" placeholder="Dán link YouTube (video hoặc danh sách phát)" autocomplete="off">' +
            '<button class="btn btn-primary btn-sm">Phát</button></form>' +
          '<label class="dock-cc"><input type="checkbox" id="ytCC"' + (cc ? " checked" : "") + '> Bật phụ đề tiếng Pháp (nếu video có)</label>' +
          '<div class="yt-box" id="ytBox"></div>' +
          '<p class="dock-note" id="ytOpen" hidden></p>' +
          '<div class="dock-recent" id="ytRecent"></div>' +
          '<p class="dock-note"><a href="https://www.youtube.com/results?search_query=chanson+fran%C3%A7aise+paroles" target="_blank" rel="noopener">Tìm nhạc Pháp có lời trên YouTube ↗</a></p>' +
        '</div>' +
        '<div data-pane="mp3" hidden>' +
          '<label class="btn btn-sm dock-file">📂 Chọn file nhạc<input type="file" id="mp3In" accept="audio/*" multiple hidden></label>' +
          '<audio id="mp3" controls preload="none"></audio>' +
          '<ol class="dock-list" id="mp3List"></ol>' +
          '<p class="dock-note">File chỉ phát trên máy bạn, không tải lên đâu cả.</p>' +
        '</div>' +
      '</div>';

    function open() { dock.hidden = false; dock.classList.remove("min"); btn.hidden = true; }
    btn.addEventListener("click", function () { open(); if (!$("#ytBox").firstChild) $("#ytUrl").focus(); });
    $("#dockMin").addEventListener("click", function () {
      var min = dock.classList.toggle("min");
      this.textContent = min ? "▴" : "▾";
      this.title = min ? "Mở rộng" : "Thu nhỏ (nhạc vẫn phát)";
    });
    $("#dockClose").addEventListener("click", function () {
      $("#ytBox").innerHTML = "";
      $("#ytOpen").hidden = true;
      $("#mp3").pause();
      $("#dockTitle").textContent = "Trình phát";
      dock.hidden = true;
      btn.hidden = false;
    });
    $$(".dock-tabs button").forEach(function (b) {
      b.addEventListener("click", function () {
        $$(".dock-tabs button").forEach(function (x) { x.classList.toggle("on", x === b); });
        $$("[data-pane]").forEach(function (p) { p.hidden = p.getAttribute("data-pane") !== b.getAttribute("data-tab"); });
      });
    });

    function drawRecent() {
      $("#ytRecent").innerHTML = recent.length ? '<p class="dock-note">Đã nghe gần đây</p>' + recent.map(function (r, k) {
        return '<button class="dock-item" data-rec="' + k + '">▶ ' + esc(r.title) + '</button>';
      }).join("") : "";
    }
    function play(url) {
      var yt = window.QV.parseYouTube(url);
      if (!yt) return toast("Link này không phải link YouTube. Dán link dạng youtube.com/watch?v=… hoặc youtu.be/…");
      var watch = yt.id ? "https://www.youtube.com/watch?v=" + yt.id + (yt.list ? "&list=" + yt.list : "")
        : "https://www.youtube.com/playlist?list=" + yt.list;
      $("#ytBox").innerHTML = '<iframe src="' + esc(window.QV.embedURL(yt, $("#ytCC").checked)) + '" title="Trình phát YouTube" ' +
        'allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
      $("#ytOpen").hidden = false;
      $("#ytOpen").innerHTML = 'Video báo không phát được? Một số video chỉ xem trên YouTube: <a href="' + esc(watch) + '" target="_blank" rel="noopener">mở trên YouTube ↗</a>';
      $("#mp3").pause();
      var item = { url: watch, title: yt.id ? "Video YouTube" : "Danh sách phát YouTube" };
      recent = [item].concat(recent.filter(function (r) { return r.url !== watch; })).slice(0, 6);
      $("#dockTitle").textContent = item.title;
      save(); drawRecent();
      // lấy tên video để hiện trên thanh thu nhỏ và danh sách gần đây; lỗi thì giữ tên chung
      fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent(watch))
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j || !j.title) return;
          item.title = j.title;
          if (recent[0] === item) $("#dockTitle").textContent = j.title;
          save(); drawRecent();
        }).catch(function () {});
    }
    $("#ytForm").addEventListener("submit", function (e) {
      e.preventDefault();
      play($("#ytUrl").value);
      $("#ytUrl").value = "";
    });
    $("#ytCC").addEventListener("change", save);
    $("#ytRecent").addEventListener("click", function (e) {
      var b = e.target.closest("[data-rec]");
      if (b) play(recent[+b.getAttribute("data-rec")].url);
    });
    drawRecent();

    /* nhạc trên máy: chọn nhiều file, phát lần lượt */
    var files = [], cur = -1, audio = $("#mp3");
    function playFile(k) {
      if (k < 0 || k >= files.length) return;
      cur = k;
      if (audio.src) URL.revokeObjectURL(audio.src);
      audio.src = URL.createObjectURL(files[k]);
      audio.play().catch(function () {});
      $("#ytBox").innerHTML = "";   // không phát hai thứ cùng lúc
      $("#ytOpen").hidden = true;
      $("#dockTitle").textContent = "♪ " + files[k].name;
      $$("#mp3List li").forEach(function (li, i) { li.classList.toggle("on", i === k); });
    }
    $("#mp3In").addEventListener("change", function () {
      files = Array.prototype.slice.call(this.files);
      $("#mp3List").innerHTML = files.map(function (f, i) { return '<li data-file="' + i + '">' + esc(f.name) + '</li>'; }).join("");
      playFile(0);
    });
    $("#mp3List").addEventListener("click", function (e) {
      var li = e.target.closest("[data-file]");
      if (li) playFile(+li.getAttribute("data-file"));
    });
    audio.addEventListener("ended", function () { playFile(cur + 1); });
  }

  /* ---------------- khởi động ---------------- */
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a[data-link]");
    if (!a) return;
    var href = a.getAttribute("href") || "";
    if (href.charAt(0) !== "#") return;
    e.preventDefault();
    location.hash = href === "#" ? "#/" : href;
  });
  window.addEventListener("hashchange", route);
  initTheme();
  initTr();
  initDock();
  route();
})();
