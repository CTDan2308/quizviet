# QuizViet 📚

Ứng dụng học bằng **thẻ ghi nhớ (flashcard)** theo phong cách Quizlet — viết bằng HTML, CSS và JavaScript thuần, không framework, không cần server, không cần đăng nhập. Mở `index.html` là dùng được.

> Dự án học tập độc lập, không liên kết với Quizlet Inc.

## Tính năng

| Chế độ | Mô tả |
|---|---|
| 🗂️ **Thẻ ghi nhớ** | Lật thẻ bằng chuột hoặc `Space`, chuyển thẻ bằng `←` / `→`, trộn thẻ, đảo mặt trước/sau, lọc riêng các thẻ đã đánh dấu ★ |
| 🎯 **Học** | Luyện theo hộp Leitner: mỗi thẻ đi từ hộp 0 đến hộp 3 mới tính là "đã thuộc". Thẻ mới hỏi trắc nghiệm, thẻ gần thuộc chuyển sang tự luận. Sai thì thẻ quay lại hộp 0 và được hỏi lại |
| 📝 **Kiểm tra** | Tự sinh đề từ học phần: trắc nghiệm, đúng/sai, tự luận. Chọn số câu, chấm điểm theo phần trăm và xem lại từng đáp án |
| 🧩 **Ghép thẻ** | Game ghép thuật ngữ với định nghĩa, tính thời gian, mỗi lần ghép sai bị cộng 1 giây |

Ngoài ra:

- **Tạo / sửa học phần** bằng cách dán hàng loạt, dán trực tiếp từ Excel / Google Sheets. Chọn được cách tách dữ liệu:
  - *Giữa thuật ngữ và định nghĩa*: tự nhận diện, `Tab`, `,`, `;`, `=`, `-`, `|` hoặc **chuỗi tuỳ chỉnh** (ví dụ `::`, `→`).
  - *Giữa các thẻ*: xuống dòng, dòng trống, `;` hoặc chuỗi tuỳ chỉnh.
  - Có **xem trước** 3 thẻ đầu và đếm số dòng chưa tách được, nên biết ngay mình chọn đúng chưa. Lựa chọn được ghi nhớ cho lần sau.
  - Gõ `Tab` ngay trong ô nhập sẽ chèn ký tự tab (không nhảy focus); muốn rời ô bằng bàn phím thì nhấn `Esc` rồi `Tab`.
- **Tìm kiếm** trong toàn bộ thư viện theo tên học phần hoặc nội dung thẻ.
- **Theo dõi tiến độ** từng học phần (thanh % đã thuộc) và lưu điểm bài kiểm tra gần nhất.
- **Đánh dấu thẻ khó** bằng dấu ★ để ôn riêng.
- **Xuất CSV** (có BOM, mở bằng Excel không lỗi font tiếng Việt).
- **Giao diện sáng / tối**, tự theo thiết lập hệ thống, có nút đổi thủ công.
- **Responsive**, dùng được trên điện thoại.
- Dữ liệu lưu trong `localStorage` của trình duyệt — không gửi đi đâu cả.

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
data.js       4 học phần mẫu, chỉ nạp lần đầu khi localStorage trống
app.js        router hash + 7 view: thư viện, chi tiết, editor, 4 chế độ học
```

Tổng cộng khoảng 1.450 dòng, không phụ thuộc thư viện ngoài.

### Mô hình dữ liệu

```js
{
  id: "abc123",
  title: "Từ vựng TOEIC",
  desc: "…",
  created: 1765600000000,
  updated: 1765600000000,
  lastScore: 85,              // % bài kiểm tra gần nhất
  terms: [
    { id: "t1", term: "acquire", def: "giành được", starred: false, box: 2 }
  ]
}
```

`box` là hộp Leitner: `0` chưa học → `3` đã thuộc. Trả lời đúng tăng một hộp, sai thì về `0`.

## Phím tắt

| Phím | Tác dụng |
|---|---|
| `Space` / `Enter` | Lật thẻ (chế độ Thẻ ghi nhớ) |
| `←` / `→` | Thẻ trước / thẻ sau |
| `1`–`4` | Chọn đáp án trắc nghiệm (chế độ Học) |
| `Enter` | Gửi đáp án tự luận / sang câu tiếp theo |

## Học phần mẫu

Lần mở đầu tiên app nạp sẵn 4 học phần: Từ vựng TOEIC (20 thẻ), Lịch sử Việt Nam — các mốc lớn (12 thẻ), Hoá học — ký hiệu nguyên tố (20 thẻ), Tin học — thuật ngữ lập trình (10 thẻ). Xoá được tự do; muốn nạp lại thì xoá `localStorage` của trang.

## Giấy phép

[MIT](LICENSE).
