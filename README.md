# Cờ tướng và Cờ úp

Web cờ tướng và cờ úp chơi với máy, viết bằng HTML, CSS và JavaScript thuần. Không cần cài gói hay chạy máy chủ: mở `index.html` bằng trình duyệt là chơi được.

## Tính năng

- Bàn cờ responsive, chọn quân Đỏ/Đen, chọn độ khó.
- Luật đi quân, cản Mã/Tượng, Pháo ăn qua một quân, Tướng trong cung, Tốt qua sông, cấm để Tướng bị chiếu và luật hai Tướng không nhìn mặt.
- Cờ úp: trừ Tướng, các quân được xáo và úp; nước đầu đi theo vị trí đang đứng, đi xong thì lật. Sĩ, Tượng đã lật được đi khắp bàn. Máy và gợi ý không biết mặt quân úp; đi lại thì các quân còn úp được xáo lại.
- Hết nước đi là thua. Chưa có luật xử lặp nước và chiếu mãi.
- Máy tìm kiếm minimax với cắt tỉa alpha-beta, độ sâu thay đổi theo mức, tối đa 3 giây mỗi nước; mỗi ván chọn ngẫu nhiên lối cân bằng, tấn công hoặc phòng thủ.
- Nước đi hợp lệ, nước vừa đi và gợi ý được đánh dấu; có lịch sử và đi lại.

## Tham khảo

- [Pikafish](https://github.com/official-pikafish/Pikafish): engine cờ tướng mã nguồn mở mạnh, khoảng 2,4 nghìn sao khi tra cứu. Engine C++ UCI riêng; dự án này không nhúng Pikafish.
- [gsysbrj/xiangqi](https://github.com/gsysbrj/xiangqi): tham khảo hướng triển khai bàn cờ/luật bằng web.

Ứng dụng hiện dùng engine JavaScript nhỏ viết riêng để mở trực tiếp không cần build; Pikafish là hướng nâng cấp phù hợp nếu cần sức chơi mạnh hơn, nhưng cần bản WebAssembly và xử lý giấy phép GPL-3.0.
