/* QuizViet — học phần mẫu, nạp lần đầu khi localStorage còn trống */
window.SAMPLE_SETS = [
  {
    id: "sample-toeic-600",
    title: "Từ vựng TOEIC — 20 từ cốt lõi",
    desc: "Nhóm từ thường gặp trong phần Reading của đề TOEIC.",
    terms: [
      { term: "acquire", def: "giành được, mua lại, tiếp thu" },
      { term: "allocate", def: "phân bổ, phân phối (nguồn lực)" },
      { term: "appoint", def: "bổ nhiệm, chỉ định" },
      { term: "assess", def: "đánh giá, định giá" },
      { term: "comply (with)", def: "tuân thủ, làm theo quy định" },
      { term: "consolidate", def: "hợp nhất, củng cố" },
      { term: "deadline", def: "thời hạn cuối cùng" },
      { term: "deduct", def: "trừ đi, khấu trừ" },
      { term: "enclose", def: "gửi kèm (trong thư, email)" },
      { term: "expedite", def: "xúc tiến, làm cho nhanh hơn" },
      { term: "forecast", def: "dự báo, dự đoán" },
      { term: "implement", def: "triển khai, thực hiện" },
      { term: "incentive", def: "sự khuyến khích, tiền thưởng động viên" },
      { term: "inventory", def: "hàng tồn kho, bản kiểm kê" },
      { term: "itinerary", def: "lịch trình chuyến đi" },
      { term: "negotiate", def: "thương lượng, đàm phán" },
      { term: "reimburse", def: "hoàn trả, bồi hoàn chi phí" },
      { term: "retain", def: "giữ lại, duy trì" },
      { term: "subsidiary", def: "công ty con" },
      { term: "vendor", def: "nhà cung cấp, người bán" }
    ]
  },
  {
    id: "sample-lichsu-vn",
    title: "Lịch sử Việt Nam — các mốc lớn",
    desc: "Sự kiện và năm tương ứng, ôn tập nhanh cho môn Lịch sử.",
    terms: [
      { term: "938", def: "Ngô Quyền đánh tan quân Nam Hán trên sông Bạch Đằng" },
      { term: "1010", def: "Lý Thái Tổ dời đô từ Hoa Lư về Đại La, đặt tên Thăng Long" },
      { term: "1070", def: "Xây dựng Văn Miếu tại Thăng Long" },
      { term: "1288", def: "Chiến thắng Bạch Đằng, kết thúc lần thứ ba chống Nguyên Mông" },
      { term: "1428", def: "Lê Lợi lên ngôi, lập ra triều Lê sơ sau khởi nghĩa Lam Sơn" },
      { term: "1789", def: "Quang Trung đại phá quân Thanh ở Ngọc Hồi – Đống Đa" },
      { term: "1858", def: "Liên quân Pháp – Tây Ban Nha nổ súng tấn công Đà Nẵng" },
      { term: "1930", def: "Đảng Cộng sản Việt Nam được thành lập" },
      { term: "2/9/1945", def: "Chủ tịch Hồ Chí Minh đọc Tuyên ngôn Độc lập tại Hà Nội" },
      { term: "7/5/1954", def: "Chiến thắng Điện Biên Phủ" },
      { term: "30/4/1975", def: "Giải phóng miền Nam, thống nhất đất nước" },
      { term: "1986", def: "Đại hội VI khởi đầu công cuộc Đổi mới" }
    ]
  },
  {
    id: "sample-hoa-hoc",
    title: "Hoá học — ký hiệu nguyên tố",
    desc: "Ký hiệu hoá học và tên nguyên tố thường dùng ở THCS – THPT.",
    terms: [
      { term: "H", def: "Hiđro" }, { term: "He", def: "Heli" },
      { term: "C", def: "Cacbon" }, { term: "N", def: "Nitơ" },
      { term: "O", def: "Oxi" }, { term: "Na", def: "Natri" },
      { term: "Mg", def: "Magie" }, { term: "Al", def: "Nhôm" },
      { term: "Si", def: "Silic" }, { term: "P", def: "Photpho" },
      { term: "S", def: "Lưu huỳnh" }, { term: "Cl", def: "Clo" },
      { term: "K", def: "Kali" }, { term: "Ca", def: "Canxi" },
      { term: "Fe", def: "Sắt" }, { term: "Cu", def: "Đồng" },
      { term: "Zn", def: "Kẽm" }, { term: "Ag", def: "Bạc" },
      { term: "Ba", def: "Bari" }, { term: "Pb", def: "Chì" }
    ]
  },
  {
    id: "sample-tin-hoc",
    title: "Tin học — thuật ngữ lập trình",
    desc: "Khái niệm nền tảng cho người mới học lập trình.",
    terms: [
      { term: "Biến (variable)", def: "Vùng nhớ có tên, dùng để lưu giá trị có thể thay đổi" },
      { term: "Hằng (constant)", def: "Giá trị được đặt tên và không thay đổi trong lúc chạy" },
      { term: "Hàm (function)", def: "Khối lệnh có tên, nhận tham số và có thể trả về kết quả" },
      { term: "Vòng lặp (loop)", def: "Cấu trúc cho phép thực hiện lặp lại một khối lệnh" },
      { term: "Mảng (array)", def: "Tập hợp các phần tử cùng loại, truy cập qua chỉ số" },
      { term: "Đệ quy (recursion)", def: "Hàm tự gọi lại chính nó với dữ liệu nhỏ hơn" },
      { term: "Thuật toán (algorithm)", def: "Dãy bước hữu hạn, rõ ràng để giải một bài toán" },
      { term: "Độ phức tạp O(n)", def: "Thời gian chạy tăng tỉ lệ thuận với kích thước dữ liệu" },
      { term: "API", def: "Giao diện cho phép các chương trình gọi chức năng của nhau" },
      { term: "Gỡ lỗi (debug)", def: "Quá trình tìm và sửa lỗi trong chương trình" }
    ]
  }
];
