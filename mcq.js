/* QuizViet — tách / ghép câu hỏi trắc nghiệm 4 đáp án (A, B, C, D).
   Dùng được cả trong trình duyệt (window.MCQ) lẫn Node (cho test). */
(function (root) {
  "use strict";
  var LETTERS = "ABCD";
  var RE_ANS = /^(?:đáp án|dap an|answer)(?:\s*đúng)?\s*[:.\-]?\s*([A-D])\b/i;
  var RE_OPT = /^(\*?)\s*([A-D])\s*[.):]\s*(.+)$/i;
  var RE_NUM = /^(?:câu|cau|question)?\s*\d+\s*[.:)]\s*/i;

  function idx(letter) { return LETTERS.indexOf(letter.trim().toUpperCase()); }

  /* Nhận 3 cách viết:
     1) Câu hỏi một dòng, mỗi đáp án một dòng "A. …", rồi dòng "Đáp án: B"
     2) Như trên nhưng đánh dấu * trước đáp án đúng: "*B. …"
     3) Dán từ Excel 6 cột: câu hỏi | A | B | C | D | đáp án
     Các đáp án ngắn có thể nằm chung một dòng: "A. 1   B. 2   C. 3   D. 4" */
  function parse(text) {
    var qs = [], q = null;
    String(text || "").split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim(), m;
      if (!line) return;

      var cells = raw.split("\t");
      if (cells.length === 6 && idx(cells[5]) >= 0) {
        q = { text: cells[0].trim(), opts: cells.slice(1, 5).map(function (c) { return c.trim(); }), ans: idx(cells[5]) };
        qs.push(q);
        return;
      }
      if (q && (m = line.match(RE_ANS))) { q.ans = idx(m[1]); return; }
      if (q && q.text && RE_OPT.test(line)) {
        var parts = line.split(/\s+(?=\*?[B-D][.)]\s)/).map(function (p) { return p.match(RE_OPT); });
        var last = -1;
        // chỉ tách khi các chữ cái liền nhau (A B, C D…), tránh tách nhầm "Vitamin C. Sắt"
        var ordered = parts.every(function (o) {
          var k = o ? idx(o[2]) : -1, ok = last < 0 ? k >= 0 : k === last + 1;
          last = k;
          return ok;
        });
        (ordered ? parts : [line.match(RE_OPT)]).forEach(function (o) {
          var k = idx(o[2]);
          q.opts[k] = o[3].trim();
          if (o[1]) q.ans = k;
        });
        return;
      }
      if (!q || q.opts.length) { q = { text: "", opts: [], ans: -1 }; qs.push(q); }
      q.text += (q.text ? " " : "") + line.replace(RE_NUM, "");
    });

    var pairs = [];
    qs.forEach(function (x) {
      var full = [0, 1, 2, 3].every(function (k) { return x.opts[k]; });
      if (x.text && full && x.opts.length === 4 && x.ans >= 0) {
        pairs.push({ term: x.text, def: x.opts[x.ans], options: x.opts.slice() });
      }
    });
    return { pairs: pairs, bad: qs.length - pairs.length };
  }

  function stringify(terms) {
    return terms.map(function (t, i) {
      return "Câu " + (i + 1) + ": " + t.term + "\n" +
        t.options.map(function (o, k) { return LETTERS[k] + ". " + o; }).join("\n") +
        "\nĐáp án: " + LETTERS[t.options.indexOf(t.def)];
    }).join("\n\n");
  }

  root.MCQ = { LETTERS: LETTERS, parse: parse, stringify: stringify };
  if (typeof module !== "undefined" && module.exports) module.exports = root.MCQ;
})(typeof window !== "undefined" ? window : globalThis);
