# QuizViet 📚

Ứng dụng học bằng **thẻ ghi nhớ (flashcard)** theo phong cách Quizlet, tập trung vào **học tiếng Pháp**: đọc đúng giọng Pháp, nghe – viết, tra từ, dịch Pháp ↔ Việt và nghe nhạc YouTube ngay trong lúc học. Viết bằng HTML, CSS và JavaScript thuần, không framework, không cần server, không cần đăng nhập.

> Dự án học tập độc lập, không liên kết với Quizlet Inc.

## Tính năng

| Chế độ | Mô tả |
|---|---|
| 🗂️ **Thẻ ghi nhớ** | Lật thẻ bằng chuột hoặc `Space`, chuyển thẻ bằng `←` / `→`, trộn thẻ, đảo mặt trước/sau, lọc riêng các thẻ đã đánh dấu ★. Xếp từng thẻ vào **Đang học / Đã biết** như Quizlet, hết lượt thì ôn lại riêng thẻ đang học. Nút 🔊 đọc to mặt đang xem |
| 🎧 **Nghe – viết** | Máy đọc thuật ngữ, bạn gõ lại (có nút nghe chậm, gợi ý nghĩa, hàng phím `é è ê à ç ô û œ…`). Chỉ sai dấu hoặc dấu nháy (`lecole` ↔ `l'école`) thì báo **gần đúng**; sai hẳn thì nghe lại ở cuối lượt. Ghi chú giống như `(f)` không bắt gõ |
| 🎯 **Học** | Hỏi trắc nghiệm lần lượt từng thẻ chưa thuộc (mỗi lượt 10 thẻ). Trả lời **đúng một lần là thuộc**, không hỏi lại; câu **sai** được xếp cuối hàng và hỏi lại đến khi đúng. Hết câu sai thì kết thúc. Học phần dưới 4 thẻ thì hỏi tự luận |
| 📝 **Kiểm tra** | Tự sinh đề từ học phần: trắc nghiệm, đúng/sai, tự luận. Chọn số câu, chấm điểm theo phần trăm và xem lại từng đáp án |
| 🧩 **Ghép thẻ** | Game ghép thuật ngữ với định nghĩa, tính thời gian, mỗi lần ghép sai bị cộng 1 giây |
| ⏱️ **Ôn thi** | Làm đề trắc nghiệm **4 đáp án A–D** như thi thật: đếm ngược thời gian (mặc định 1,25 phút/câu như đề THPT), bảng câu hỏi để nhảy câu, đánh dấu câu phân vân, hết giờ tự nộp. Chấm **thang điểm 10**, xem lại từng câu, làm lại riêng các câu chưa đúng. Câu sai được ghi lại để lần sau chọn phạm vi "Câu đang làm sai"; lưu 10 lần làm gần nhất |

Học ngôn ngữ:

- **Ngôn ngữ của học phần** (Pháp / Anh / Việt) chọn trong trình soạn. Nút 🔊 đọc thuật ngữ bằng giọng của ngôn ngữ đó, nghĩa đọc giọng Việt. Máy thiếu giọng thì app báo cách cài thay vì đọc sai giọng.
- **Tra từ** (nút 🔍 ở danh sách thẻ, thẻ ghi nhớ, trang *Tra & dịch*): giống đực/cái suy từ mạo từ, nghĩa tiếng Việt, loại từ và nghĩa tiếng Anh từ Wiktionary, phát âm, link Larousse, Le Robert, Wiktionnaire, WordReference, Google Dịch và trang chia động từ (khi là động từ nguyên mẫu).
- **Dịch Pháp ↔ Việt** ở trang *Tra & dịch*. Chrome máy tính dịch ngay trên máy (Translator API), không giới hạn; trình duyệt khác dùng MyMemory miễn phí (~5.000 ký tự/ngày).
- **Nút `FR⇄VI`** trên thanh đầu trang (ở Thẻ ghi nhớ, Học, Kiểm tra, Ôn thi): bật để hiện bản dịch ngay dưới câu hỏi và từng đáp án, bấm lần nữa để tắt. App tự nhận câu tiếng Pháp hay tiếng Việt để dịch đúng chiều và nhớ lựa chọn cho lần sau.
- **Tự điền nghĩa**: trong trình soạn, dán mỗi dòng một từ tiếng Pháp rồi bấm *✨ Tự điền nghĩa tiếng Việt*; app dịch những dòng chưa có nghĩa.
- **Trình phát 🎵** ở góc phải: dán link YouTube (video, danh sách phát, YouTube Music) hoặc chọn file nhạc trên máy. Thu nhỏ hay chuyển trang thì nhạc vẫn chạy; có tuỳ chọn bật phụ đề tiếng Pháp. Video bị chủ sở hữu chặn nhúng thì mở trên YouTube; quảng cáo vẫn có như trên YouTube.

Ngoài ra:

- **Học phần dạng câu hỏi 4 đáp án**: chọn *Kiểu học phần → Câu hỏi trắc nghiệm 4 đáp án* rồi dán đề. Nhận 3 cách viết:

  ```
  Câu 1: Thủ đô của Việt Nam là?
  A. Hà Nội
  B. Huế
  C. Đà Nẵng
  D. TP. Hồ Chí Minh
  Đáp án: A
  ```

  hoặc đặt `*` trước đáp án đúng (`*A. Hà Nội`), đáp án ngắn có thể chung một dòng (`A. 3   *B. 4   C. 5   D. 6`), hoặc dán bảng Excel 6 cột `câu hỏi | A | B | C | D | đáp án`. Câu thiếu lựa chọn hoặc thiếu đáp án đúng được đếm riêng để biết mà sửa. Câu hỏi A–D dùng được ở mọi chế độ; học phần thuật ngữ thường cũng ôn thi được, đáp án nhiễu lấy từ định nghĩa của thẻ khác.
- **Tạo / sửa học phần** bằng cách dán hàng loạt, dán trực tiếp từ Excel / Google Sheets. Chọn được cách tách dữ liệu:
  - *Giữa thuật ngữ và định nghĩa*: tự nhận diện, `Tab`, `,`, `;`, `=`, `-`, `|` hoặc **chuỗi tuỳ chỉnh** (ví dụ `::`, `→`).
  - *Giữa các thẻ*: xuống dòng, dòng trống, `;` hoặc chuỗi tuỳ chỉnh.
  - Có **xem trước** 3 thẻ đầu và đếm số dòng chưa tách được, nên biết ngay mình chọn đúng chưa. Lựa chọn được ghi nhớ cho lần sau.
  - Gõ `Tab` ngay trong ô nhập sẽ chèn ký tự tab (không nhảy focus); muốn rời ô bằng bàn phím thì nhấn `Esc` rồi `Tab`.
- **Tìm kiếm** trong toàn bộ thư viện theo tên học phần hoặc nội dung thẻ.
- **Theo dõi tiến độ** từng học phần (thanh % đã thuộc) và lưu điểm bài kiểm tra gần nhất.
- **Đánh dấu thẻ khó** bằng dấu ★ để ôn riêng.
- **Xuất CSV** (có BOM, mở bằng Excel không lỗi font tiếng Việt). Học phần câu hỏi xuất đủ 6 cột `question,A,B,C,D,answer`.
- **3 giao diện**: 🍓 Trắng dâu tây (mặc định), ☀️ Sáng, 🌙 Tối — bấm nút góc phải để đổi.
- **Câu động viên** ngẫu nhiên ở thư viện và các màn kết quả.
- **Responsive**, dùng được trên điện thoại.
- Học phần lưu trong `localStorage` của trình duyệt. Chỉ khi bạn tra từ, dịch hoặc mở YouTube thì nội dung đó mới được gửi tới Wiktionary, MyMemory hoặc YouTube.

## Chạy thử

Không cần build, không cần cài gì:

```bash
git clone https://github.com/<tài-khoản-của-bạn>/quizviet.git
cd quizviet
# mở index.html bằng trình duyệt, hoặc chạy một server tĩnh:
python -m http.server 8080
```

Rồi mở <http://localhost:8080>.

Trên Windows PowerShell:

```powershell
Start-Process .\index.html
```

## Triển khai GitHub Pages

Repo là site tĩnh thuần nên chỉ cần: **Settings → Pages → Source: `main` / root → Save**. Sau vài phút site chạy tại `https://<tài-khoản>.github.io/quizviet/`.

## Cấu trúc

```
index.html    khung trang, topbar, nơi render view
styles.css    design token (biến CSS), light/dark, toàn bộ component
data.js       5 học phần mẫu, chỉ nạp lần đầu khi localStorage trống
mcq.js        tách / ghép câu hỏi 4 đáp án A–D (chạy được cả trên Node)
helpers.js    đoán ngôn ngữ, bỏ dấu, tách mạo từ, đọc link YouTube (chạy được cả trên Node)
app.js        router hash + các view: thư viện, chi tiết, editor, 6 chế độ học, tra & dịch; trình phát
test/         node test/mcq.test.js && node test/helpers.test.js
```

Không phụ thuộc thư viện ngoài. Dịch vụ ngoài chỉ gọi khi người dùng bấm: Wiktionary REST, MyMemory, YouTube (nhúng + oEmbed lấy tên video).

### Mô hình dữ liệu

```js
{
  id: "abc123",
  title: "Tiếng Pháp A1",
  lang: "fr",                 // ngôn ngữ thuật ngữ: fr | en | vi
  desc: "…",
  created: 1765600000000,
  updated: 1765600000000,
  lastScore: 85,              // % bài kiểm tra gần nhất
  examWrong: ["t7"],          // câu đang làm sai ở chế độ Ôn thi
  exams: [{ at, right, total, ms }],  // 10 lần ôn thi gần nhất
  terms: [
    { id: "t1", term: "la fraise", def: "quả dâu tây", starred: false, box: 2 },
    // câu hỏi 4 đáp án: options giữ thứ tự A–D, def là đáp án đúng
    { id: "t2", term: "2 + 2 = ?", def: "4", options: ["3", "4", "5", "6"], starred: false, box: 0 }
  ]
}
```

`box`: `3` là đã thuộc, nhỏ hơn `3` là chưa thuộc. Trả lời đúng ở chế độ Học, Kiểm tra hoặc Ôn thi thì thành `3`, sai thì về `0`.

## Phím tắt

| Phím | Tác dụng |
|---|---|
| `Space` / `Enter` | Lật thẻ (chế độ Thẻ ghi nhớ) |
| `←` / `→` | Thẻ trước / thẻ sau (Ôn thi: câu trước / câu sau) |
| `1` / `2` | Xếp thẻ vào Đang học / Đã biết (chế độ Thẻ ghi nhớ) |
| `A`–`D` hoặc `1`–`4` | Chọn đáp án (chế độ Ôn thi) |
| `F` | Đánh dấu câu phân vân (chế độ Ôn thi) |
| `1`–`4` | Chọn đáp án trắc nghiệm (chế độ Học) |
| `Enter` | Gửi đáp án tự luận / sang câu tiếp theo (cả Nghe – viết) |
| `Shift` + bấm phím dấu | Chèn chữ hoa có dấu (`É`, `À`…) |

## Học phần mẫu

Lần mở đầu tiên app nạp sẵn 5 học phần: Tiếng Pháp A1 — 20 từ đầu tiên (có giống le/la), Ôn thi Địa lý Việt Nam — trắc nghiệm 4 đáp án (12 câu), Lịch sử Việt Nam — các mốc lớn (12 thẻ), Hoá học — ký hiệu nguyên tố (20 thẻ), Tin học — thuật ngữ lập trình (10 thẻ). Xoá được tự do; muốn nạp lại thì xoá `localStorage` của trang.

## Giấy phép

[MIT](LICENSE).
