# Cờ tướng và Cờ úp

Web cờ tướng và cờ úp chơi với máy, viết bằng HTML, CSS và JavaScript thuần. Không cần cài gói hay chạy máy chủ: mở `index.html` bằng trình duyệt là chơi được.

## Tính năng

- Bàn cờ responsive, chọn quân Đỏ/Đen, chọn độ khó.
- Tự lưu ván đang chơi, các tùy chọn và thành tích trong `localStorage` của trình duyệt; không gửi đi đâu, mỗi thiết bị lưu riêng.
- Đồng hồ cờ tùy chọn 5, 10 hoặc 15 phút mỗi bên, hết giờ là thua; tạm dừng khi trang bị ẩn, đi lại thì trả lại giờ.
- Khung cảnh quán cóc đổi theo giờ thật (sáng, trưa, chiều, tối); chạm ly trà đá để uống. Âm thanh tạo bằng Web Audio, bật hoặc tắt được.
- Cờ thế: 24 thế thắng trong 1, 2 hoặc 3 nước, dựng riêng cho trang này và đã giải kiểm chứng; máy luôn chống đỡ lâu nhất có thể.
- Chơi online hai người, hai máy: mở bàn, gửi link mời hoặc mã 6 ký tự; có đồng hồ, xin hòa, đầu hàng, chơi lại đổi quân, tự nối lại khi rớt mạng, người thứ ba vào xem.
- Online có tên người chơi, tỉ số, câu nói nhanh; chiếu mãi thì thua, thế cờ lặp ba lần thì hòa.
- Máy suy nghĩ lâu mau như người thật: nước hiển nhiên đi nhanh, thế khó nghĩ lâu, sắp hết giờ thì đi gấp.
- Xem lại ván đã xong: tua từng nước, máy chỉ ra nước sai nặng và nước nên đi.
- Thế cờ mỗi ngày chung cho mọi người, đếm chuỗi ngày giải liên tiếp.
- Cài được như ứng dụng, mất mạng vẫn chơi được với máy.
- Hai người chơi chung một máy (cờ tướng hoặc cờ úp): chữ trên quân và thông báo của người ngồi đối diện được quay ngược về phía họ.
- Luật đi quân, cản Mã/Tượng, Pháo ăn qua một quân, Tướng trong cung, Tốt qua sông, cấm để Tướng bị chiếu và luật hai Tướng không nhìn mặt.
- Cờ úp: trừ Tướng, các quân được xáo và úp; nước đầu đi theo vị trí đang đứng, đi xong thì lật. Sĩ, Tượng đã lật được đi khắp bàn. Máy và gợi ý không biết mặt quân úp; đi lại thì các quân còn úp được xáo lại.
- Hết nước đi là thua. Chưa có luật xử lặp nước và chiếu mãi.
- Máy tìm kiếm minimax với cắt tỉa alpha-beta, độ sâu thay đổi theo mức, tối đa 3 giây mỗi nước; mỗi ván chọn ngẫu nhiên lối cân bằng, tấn công hoặc phòng thủ.
- Nước đi hợp lệ, nước vừa đi và gợi ý được đánh dấu; có lịch sử và đi lại.

## Tham khảo

- [Pikafish](https://github.com/official-pikafish/Pikafish): engine cờ tướng mã nguồn mở mạnh, khoảng 2,4 nghìn sao khi tra cứu. Engine C++ UCI riêng; dự án này không nhúng Pikafish.
- [gsysbrj/xiangqi](https://github.com/gsysbrj/xiangqi): tham khảo hướng triển khai bàn cờ/luật bằng web.

Ứng dụng hiện dùng engine JavaScript nhỏ viết riêng để mở trực tiếp không cần build; Pikafish là hướng nâng cấp phù hợp nếu cần sức chơi mạnh hơn, nhưng cần bản WebAssembly và xử lý giấy phép GPL-3.0.

## Máy chủ online

- `rules.js`: luật cờ dùng chung cho trang chơi và máy chủ.
- `server/local.mjs`: máy chủ thử trên máy này, chạy `node server/local.mjs` rồi mở trang qua `localhost`.
- `server/worker.mjs`: bản đang chạy trên Cloudflare, địa chỉ nằm ở `ONLINE_SERVER` trong `online.js`. Sửa `rules.js` hoặc `server/` thì phải triển khai lại: `npx wrangler deploy` trong thư mục `server`.
