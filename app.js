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
      .replace(/[.,;:!?"'()\[\]{}\/\\-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  function plural(n, word) { return n + " " + word; }
  function fmtTime(ms) { return (ms / 1000).toFixed(1) + "s"; }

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
        terms: (s.terms || []).map(function (t) {
          return {
            id: t.id || uid(),
            term: t.term || "",
            def: t.def || "",
            starred: !!t.starred,
            box: typeof t.box === "number" ? t.box : 0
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
    var saved = localStorage.getItem("quizviet.theme");
    var dark = saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    setTheme(dark);
    $("#themeToggle").addEventListener("click", function () {
      setTheme(document.documentElement.getAttribute("data-theme") !== "dark");
    });
  }
  function setTheme(dark) {
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    localStorage.setItem("quizviet.theme", dark ? "dark" : "light");
    $("#themeToggle").textContent = dark ? "☀️" : "🌙";
  }

  /* ---------------- router ---------------- */
  var keyHandler = null;
  function onKeys(fn) {
    if (keyHandler) document.removeEventListener("keydown", keyHandler);
    keyHandler = fn;
    if (fn) document.addEventListener("keydown", fn);
  }

  var routes = [
    [/^\/$/, function () { viewLibrary(); }],
    [/^\/new$/, function () { viewEditor(null); }],
    [/^\/set\/([^\/]+)$/, function (id) { viewSet(id); }],
    [/^\/set\/([^\/]+)\/edit$/, function (id) { viewEditor(id); }],
    [/^\/set\/([^\/]+)\/flashcards$/, function (id) { viewFlashcards(id); }],
    [/^\/set\/([^\/]+)\/learn$/, function (id) { viewLearn(id); }],
    [/^\/set\/([^\/]+)\/test$/, function (id) { viewTest(id); }],
    [/^\/set\/([^\/]+)\/match$/, function (id) { viewMatch(id); }]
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
      '</section>' +
      '<div class="toolbar">' +
        '<div class="search"><input type="search" id="q" placeholder="Tìm theo tên học phần hoặc nội dung thẻ…"></div>' +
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
          '<span class="chip">' + plural(s.terms.length, "thẻ") + '</span>' +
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

    var modes = [
      ["flashcards", "🗂️", "Thẻ ghi nhớ"],
      ["learn", "🎯", "Học"],
      ["test", "📝", "Kiểm tra"],
      ["match", "🧩", "Ghép thẻ"]
    ].map(function (m) {
      return '<button class="mode" data-mode="' + m[0] + '"><span class="ic">' + m[1] + '</span>' + m[2] + '</button>';
    }).join("");

    render('' +
      '<p class="muted" style="font-size:.9rem;margin-bottom:14px"><a href="#/" data-link>&larr; Thư viện</a></p>' +
      '<section class="hero">' +
        '<h1>' + esc(set.title) + '</h1>' +
        (set.desc ? '<p class="muted">' + esc(set.desc) + '</p>' : '') +
        '<p class="muted">' + plural(set.terms.length, "thẻ") + ' · đã thuộc ' + done + '/' + set.terms.length + ' (' + pct + '%)</p>' +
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
            '<div class="d">' + esc(t.def) + '</div>' +
            '<div class="st"><button class="star' + (t.starred ? " on" : "") + '" data-star="' + esc(t.id) + '" title="Đánh dấu thẻ khó">★</button></div>' +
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
      var csv = "term,definition\n" + set.terms.map(function (t) {
        return '"' + t.term.replace(/"/g, '""') + '","' + t.def.replace(/"/g, '""') + '"';
      }).join("\n");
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
    var body = set ? set.terms.map(function (t) { return t.term + "\t" + t.def; }).join("\n") : "";

    render('' +
      '<p class="muted" style="font-size:.9rem;margin-bottom:14px"><a href="#/" data-link>&larr; Thư viện</a></p>' +
      '<h1>' + (isNew ? "Tạo học phần mới" : "Sửa học phần") + '</h1>' +
      '<div class="card panel">' +
        '<div class="field"><label for="title">Tiêu đề</label>' +
          '<input type="text" id="title" placeholder="VD: Từ vựng Unit 5 — Lớp 9" value="' + esc(set ? set.title : "") + '"></div>' +
        '<div class="field"><label for="desc">Mô tả (không bắt buộc)</label>' +
          '<input type="text" id="desc" placeholder="Ghi chú ngắn về học phần" value="' + esc(set ? set.desc : "") + '"></div>' +
        '<div class="field"><label>Cách tách dữ liệu</label>' +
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
          '<p class="muted" style="font-size:.85rem;margin:-2px 0 8px">Gõ <b>Tab</b> ngay trong ô để chèn ký tự tab. Muốn rời ô bằng bàn phím thì nhấn <b>Esc</b> rồi <b>Tab</b>. Dán trực tiếp từ Excel / Google Sheets đều được.</p>' +
          '<textarea id="bulk" rows="14" placeholder="acquire&#9;giành được, tiếp thu&#10;allocate&#9;phân bổ">' + esc(body) + '</textarea></div>' +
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

    function updateCount() {
      var text = $("#bulk").value;
      var pairs = parseBulk(text);
      var chunks = splitCards(text).filter(function (c) { return c.trim(); }).length;
      var bad = chunks - pairs.length;
      $("#count").textContent = pairs.length + " thẻ hợp lệ" +
        (bad > 0 ? " · " + bad + (bad > 1 ? " dòng chưa tách được" : " dòng chưa tách được") : "");
      var pv = $("#preview");
      if (!pairs.length) { pv.innerHTML = ""; return; }
      pv.innerHTML = '<div class="preview-head">Xem trước cách tách</div>' +
        pairs.slice(0, 3).map(function (p) {
          return '<div class="preview-row"><span>' + esc(p.term) + '</span><span>' + esc(p.def) + '</span></div>';
        }).join("") +
        (pairs.length > 3 ? '<div class="preview-more">… và ' + (pairs.length - 3) + ' thẻ nữa</div>' : "");
    }

    /* --- ghi nhớ lựa chọn phân tách, hiện/ẩn ô tuỳ chỉnh --- */
    function syncSepUI() {
      $("#sepTermCustom").hidden = $("#sepTerm").value !== "custom";
      $("#sepCardCustom").hidden = $("#sepCard").value !== "custom";
      try {
        localStorage.setItem("quizviet.sep", JSON.stringify({
          t: $("#sepTerm").value, tc: $("#sepTermCustom").value,
          c: $("#sepCard").value, cc: $("#sepCardCustom").value
        }));
      } catch (e) {}
      updateCount();
    }
    try {
      var pref = JSON.parse(localStorage.getItem("quizviet.sep") || "{}");
      if (pref.t) $("#sepTerm").value = pref.t;
      if (pref.tc) $("#sepTermCustom").value = pref.tc;
      if (pref.c) $("#sepCard").value = pref.c;
      if (pref.cc) $("#sepCardCustom").value = pref.cc;
    } catch (e) {}
    ["#sepTerm", "#sepCard", "#sepTermCustom", "#sepCardCustom"].forEach(function (s) {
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

    $("#saveBtn").addEventListener("click", function () {
      var title = $("#title").value.trim();
      var pairs = parseBulk($("#bulk").value);
      if (!title) return toast("Vui lòng nhập tiêu đề học phần.");
      if (!pairs.length) return toast("Cần ít nhất một thẻ hợp lệ.");

      var old = {};
      if (set) set.terms.forEach(function (t) { old[t.term + "|" + t.def] = t; });

      var target = set || { id: uid(), created: Date.now(), lastScore: null };
      target.title = title;
      target.desc = $("#desc").value.trim();
      target.terms = pairs.map(function (p) {
        var prev = old[p.term + "|" + p.def];
        return {
          id: prev ? prev.id : uid(),
          term: p.term,
          def: p.def,
          starred: prev ? prev.starred : false,
          box: prev ? prev.box : 0
        };
      });
      Store.upsert(Store.normalizeSet(target));
      toast("Đã lưu " + plural(pairs.length, "thẻ") + ".");
      go("/set/" + encodeURIComponent(target.id));
    });
  }

  /* =========================================================
     4. THẺ GHI NHỚ
     ========================================================= */
  function viewFlashcards(id) {
    var set = Store.get(id);
    if (!set || !set.terms.length) return go("/set/" + encodeURIComponent(id));
    var order = set.terms.slice(), i = 0, flipped = false, defFirst = false;

    render(crumbs(set, "Thẻ ghi nhớ") +
      '<div class="row-between" style="margin-bottom:10px">' +
        '<h1>Thẻ ghi nhớ</h1>' +
        '<div class="row">' +
          '<button class="btn btn-sm" id="shuffleBtn">Trộn thẻ</button>' +
          '<button class="btn btn-sm" id="sideBtn">Mặt trước: thuật ngữ</button>' +
          '<button class="btn btn-sm" id="starOnly">★ Chỉ thẻ khó</button>' +
        '</div>' +
      '</div>' +
      '<div class="progress-head"><span id="pos"></span><span>Space: lật · ←/→: chuyển thẻ</span></div>' +
      '<div class="bar" style="margin-bottom:14px"><i id="fcBar" style="width:0"></i></div>' +
      '<div class="fc-stage"><div class="fc" id="fc">' +
        '<div class="fc-face front"><div class="txt" id="front"></div><div class="hint">Nhấn để lật thẻ</div></div>' +
        '<div class="fc-face back"><div class="txt" id="back"></div><div class="hint">Nhấn để lật lại</div></div>' +
      '</div></div>' +
      '<div class="fc-nav">' +
        '<button class="btn" id="prev">← Trước</button>' +
        '<span class="fc-count" id="count"></span>' +
        '<button class="btn" id="next">Sau →</button>' +
      '</div>' +
      '<div class="row" style="justify-content:center;margin-top:18px">' +
        '<button class="btn btn-sm" id="markStar">☆ Đánh dấu thẻ này</button>' +
        '<a class="btn btn-sm btn-ghost" href="#/set/' + encodeURIComponent(set.id) + '" data-link>Kết thúc</a>' +
      '</div>');

    function draw() {
      if (!order.length) { $("#front").textContent = "Không có thẻ nào."; return; }
      i = Math.max(0, Math.min(i, order.length - 1));
      var t = order[i];
      flipped = false;
      $("#fc").classList.remove("flip");
      $("#front").textContent = defFirst ? t.def : t.term;
      $("#back").textContent = defFirst ? t.term : t.def;
      $("#count").textContent = (i + 1) + " / " + order.length;
      $("#pos").textContent = "Thẻ " + (i + 1) + " trên " + order.length;
      $("#fcBar").style.width = ((i + 1) / order.length * 100) + "%";
      $("#markStar").textContent = t.starred ? "★ Đã đánh dấu" : "☆ Đánh dấu thẻ này";
      $("#prev").disabled = i === 0;
      $("#next").disabled = i === order.length - 1;
    }
    function flip() { flipped = !flipped; $("#fc").classList.toggle("flip", flipped); }
    function step(d) { i += d; draw(); }

    draw();
    $("#fc").addEventListener("click", flip);
    $("#prev").addEventListener("click", function () { step(-1); });
    $("#next").addEventListener("click", function () { step(1); });
    $("#shuffleBtn").addEventListener("click", function () { order = shuffle(order); i = 0; draw(); toast("Đã trộn thẻ."); });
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

    function distractors(t, n) {
      var pool = set.terms.filter(function (x) { return x.id !== t.id && x.def !== t.def; });
      return shuffle(pool).slice(0, n).map(function (x) { return x.def; });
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
      var useWritten = current.box >= 2 || set.terms.length < 4;
      var html = header() + '<div class="card panel">' +
        '<p class="muted" style="font-size:.85rem;margin:0">' + (useWritten ? "Nhập định nghĩa" : "Chọn định nghĩa đúng") + '</p>' +
        '<div class="q-prompt">' + esc(current.term) + '</div>';

      if (useWritten) {
        html += '<input type="text" id="ansInput" autocomplete="off" placeholder="Nhập câu trả lời rồi nhấn Enter…">' +
          '<div class="row" style="margin-top:14px">' +
            '<button class="btn btn-primary" id="submitBtn">Trả lời</button>' +
            '<button class="btn btn-ghost" id="dontKnow">Chưa biết</button>' +
          '</div>';
      } else {
        var opts = shuffle([current.def].concat(distractors(current, 3)));
        html += '<div class="choices">' + opts.map(function (o, k) {
          return '<button class="choice" data-opt="' + esc(o) + '"><kbd>' + (k + 1) + '</kbd>' + esc(o) + '</button>';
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
        t.box = ok ? Math.min(3, t.box + 1) : 0;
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
          '<p class="muted">Tất cả ' + plural(set.terms.length, "thẻ") + ' đã đạt mức thành thạo.</p>' +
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
      if (type === "mc") {
        var pool = set.terms.filter(function (x) { return x.id !== t.id && x.def !== t.def; });
        var opts = shuffle([t.def].concat(shuffle(pool).slice(0, 3).map(function (x) { return x.def; })));
        return { type: "mc", term: t, prompt: t.term, options: opts, answer: t.def };
      }
      if (type === "tf") {
        var truthy = Math.random() < 0.5;
        var shown = t.def;
        if (!truthy) {
          var others = set.terms.filter(function (x) { return x.id !== t.id && x.def !== t.def; });
          if (others.length) shown = shuffle(others)[0].def; else truthy = true;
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
        h += '<div class="q-prompt">' + esc(q.prompt) + '</div>' +
          '<div class="choices">' + q.options.map(function (o) {
            return '<button class="choice" data-pick="' + esc(o) + '" data-i="' + i + '">' + esc(o) + '</button>';
          }).join("") + '</div>';
      } else if (q.type === "tf") {
        h += '<div class="q-prompt">' + esc(q.prompt) + ' &nbsp;=&nbsp; <span style="color:var(--brand-ink)">' + esc(q.shown) + '</span></div>' +
          '<div class="choices" style="grid-template-columns:repeat(2,1fr);max-width:420px">' +
            '<button class="choice" data-pick="true" data-i="' + i + '">✔ Đúng</button>' +
            '<button class="choice" data-pick="false" data-i="' + i + '">✘ Sai</button>' +
          '</div>';
      } else {
        h += '<div class="q-prompt">' + esc(q.prompt) + '</div>' +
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
          t.box = ok ? Math.min(3, t.box + 1) : 0;
        });
        return { q: q, given: given, ok: ok };
      });
      var pct = Math.round(right / qs.length * 100);
      set.lastScore = pct;
      Store.upsert(set);

      render(crumbs(set, "Kết quả") +
        '<div class="card panel center">' +
          '<p class="result-big">' + pct + '%</p>' +
          '<h2>' + (pct >= 80 ? "Xuất sắc!" : pct >= 50 ? "Khá tốt, tiếp tục nhé!" : "Cần ôn lại học phần này") + '</h2>' +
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
            '<div class="q">' + (i + 1) + '. ' + esc(d.q.prompt) +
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
            '<p class="result-big">' + fmtTime(total) + '</p>' +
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
  route();
})();
