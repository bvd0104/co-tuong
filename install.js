// Cài trang như ứng dụng và giữ sẵn các file để mất mạng vẫn chơi được với máy.
// Trên máy đang sửa mã thì không bật, kẻo hiện bản cũ; muốn thử thì mở trang với ?sw.
if('serviceWorker' in navigator&&(location.protocol==='https:'||new URLSearchParams(location.search).has('sw')))navigator.serviceWorker.register('sw.js').catch(()=>{/* Trình duyệt chặn thì chỉ mất phần chơi khi không có mạng. */});
let installEvent=null;
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isIos=/iPhone|iPad/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
$('#install').hidden=standalone||!isIos;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installEvent=event;$('#install').hidden=false});
window.addEventListener('appinstalled',()=>{$('#install').hidden=true});
$('#install').onclick=async()=>{
  // iPhone không cho trang tự mở hộp cài đặt nên chỉ có thể hướng dẫn.
  if(!installEvent){alert('Trong Safari, bấm nút Chia sẻ rồi chọn "Thêm vào MH chính".');return}
  installEvent.prompt();await installEvent.userChoice;installEvent=null;$('#install').hidden=true;
};
