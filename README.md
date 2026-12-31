# Thiên Hạ — Cờ tướng

Web cờ tướng chơi với máy, viết bằng HTML, CSS và JavaScript thuần. Không cần cài gói hay chạy máy chủ: mở `index.html` bằng trình duyệt là chơi được.

## Tính năng

- Bàn cờ responsive, chọn quân Đỏ/Đen, chọn độ khó.
- Luật đi quân, cản Mã/Tượng, Pháo ăn qua một quân, Tướng trong cung, Tốt qua sông, cấm để Tướng bị chiếu và luật hai Tướng không nhìn mặt.
- Máy tìm kiếm minimax với cắt tỉa alpha-beta, độ sâu thay đổi theo mức.
- Nước đi hợp lệ, nước vừa đi và gợi ý được đánh dấu; có lịch sử và đi lại.

## Tham khảo

- [Pikafish](https://github.com/official-pikafish/Pikafish): engine cờ tướng mã nguồn mở mạnh, khoảng 2,4 nghìn sao khi tra cứu. Engine C++ UCI riêng; dự án này không nhúng Pikafish.
- [gsysbrj/xiangqi](https://github.com/gsysbrj/xiangqi): tham khảo hướng triển khai bàn cờ/luật bằng web.

Ứng dụng hiện dùng engine JavaScript nhỏ viết riêng để mở trực tiếp không cần build; Pikafish là hướng nâng cấp phù hợp nếu cần sức chơi mạnh hơn, nhưng cần bản WebAssembly và xử lý giấy phép GPL-3.0.
