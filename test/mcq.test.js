/* Chạy: node test/mcq.test.js */
var assert = require("assert");
var MCQ = require("../mcq.js");

// 1) mỗi đáp án một dòng + dòng "Đáp án"
var r = MCQ.parse("Câu 1: Thủ đô của Việt Nam là?\nA. Hà Nội\nB. Huế\nC. Đà Nẵng\nD. TP. Hồ Chí Minh\nĐáp án: A\n\n" +
  "Câu 2. Đỉnh núi cao nhất Việt Nam?\nA) Pu Si Lung\nB) Fansipan\nC) Ngọc Linh\nD) Tây Côn Lĩnh\nĐÁP ÁN ĐÚNG: b");
assert.strictEqual(r.bad, 0);
assert.strictEqual(r.pairs.length, 2);
assert.deepStrictEqual(r.pairs[0], { term: "Thủ đô của Việt Nam là?", def: "Hà Nội", options: ["Hà Nội", "Huế", "Đà Nẵng", "TP. Hồ Chí Minh"] });
assert.strictEqual(r.pairs[1].def, "Fansipan");

// 2) dấu * và đáp án chung một dòng
r = MCQ.parse("1. 2 + 2 = ?\nA. 3   *B. 4   C. 5   D. 6\n2. Câu hỏi\nnhiều dòng?\nA. x\nB. y\n*C. z\nD. t");
assert.strictEqual(r.pairs.length, 2);
assert.strictEqual(r.pairs[0].def, "4");
assert.strictEqual(r.pairs[1].term, "Câu hỏi nhiều dòng?");
assert.strictEqual(r.pairs[1].def, "z");

// 3) dán từ Excel 6 cột
r = MCQ.parse("Kí hiệu của Sắt?\tFe\tS\tSi\tAg\tA");
assert.deepStrictEqual(r.pairs[0], { term: "Kí hiệu của Sắt?", def: "Fe", options: ["Fe", "S", "Si", "Ag"] });

// 4) thiếu đáp án đúng hoặc thiếu lựa chọn thì bị đếm là chưa tách được
r = MCQ.parse("Câu 1: Thiếu đáp án?\nA. a\nB. b\nC. c\nD. d\n\nCâu 2: Thiếu D?\nA. a\nB. b\nC. c\nĐáp án: A");
assert.strictEqual(r.pairs.length, 0);
assert.strictEqual(r.bad, 2);

// 5) "Vitamin C. Sắt" không bị tách nhầm thành đáp án C
r = MCQ.parse("Chất nào?\nA. Vitamin C. Sắt\nB. b\nC. c\nD. d\nĐáp án: A");
assert.strictEqual(r.pairs[0].def, "Vitamin C. Sắt");

// 6) ghép lại thành văn bản rồi tách ra phải giữ nguyên
var src = [{ term: "Q1", def: "c", options: ["a", "b", "c", "d"] }, { term: "Q2", def: "w", options: ["w", "x", "y", "z"] }];
assert.deepStrictEqual(MCQ.parse(MCQ.stringify(src)).pairs, src);

console.log("mcq.test.js: tất cả đều đạt");
