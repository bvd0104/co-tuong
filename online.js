// Chơi online: máy chủ giữ ván và kiểm tra luật, trang này chỉ gửi thao tác và vẽ lại đúng trạng thái nhận được.
// ONLINE_SERVER là bản server/worker.mjs đang chạy trên Cloudflare. Mở trang qua localhost thì dùng server/local.mjs.
const ONLINE_SERVER='wss://co-tuong-online.bvd0104.workers.dev';
const onlineServer=['localhost','127.0.0.1'].includes(location.hostname)?`ws://${location.hostname}:8787`:ONLINE_SERVER;
const CODE_CHARS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',VISITOR_KEY='co-tuong-khach';
const NAME_KEY='co-tuong-ten',PHRASES=['Chào bạn!','Hay quá!','Nhanh lên nào','Uống trà đi','Cẩn thận đấy','Đi nhầm rồi!','Suýt nữa thì…','Ván nữa nhé!'];
// Tên lưu trên máy này; null là chưa hỏi lần nào, chuỗi rỗng là không muốn đặt.
const savedName=()=>{const name=readStore(NAME_KEY);return typeof name==='string'?name:null};
const onlineChoice={mode:'standard',limit:10,side:'r'};
const randomFrom=(chars,length)=>[...crypto.getRandomValues(new Uint32Array(length))].map(n=>chars[n%chars.length]).join('');
// Mã riêng của trình duyệt này, nhờ đó rớt mạng hay tải lại trang vẫn ngồi đúng chỗ cũ.
const visitor=(()=>{
  let id=readStore(VISITOR_KEY);
  if(!/^[0-9a-f]{32}$/.test(id)){id=randomFrom('0123456789abcdef',32);writeStore(VISITOR_KEY,id)}
  return id;
})();
const inviteLink=code=>`${location.origin}${location.pathname}?ban=${code}`;
const isPlayer=()=>Boolean(online?.state?.you),isFull=state=>state.players.r!=='empty'&&state.players.b!=='empty';
const connected=()=>online?.socket?.readyState===WebSocket.OPEN;
function sendOnline(message){if(connected())online.socket.send(JSON.stringify(message))}

function openTable(code,create=null){
  // Hủy nước máy đang tính dở, kẻo nó lọt vào ván online.
  gameId++;busy=false;
  online={code,create,state:null,socket:null,retry:0,seen:0,timer:0,resultShown:false};
  window.history.replaceState(null,'',`?ban=${code}`);
  connectOnline();showOnlineBox('Đang kết nối…');
}
function connectOnline(){
  const table=online;if(!table)return;
  clearTimeout(table.timer);
  const socket=table.socket=new WebSocket(`${onlineServer}/ban/${table.code}`);
  socket.onopen=()=>{table.seen=Date.now();socket.send(JSON.stringify({type:'enter',token:visitor,name:savedName()||'',create:table.create}))};
  socket.onmessage=event=>{
    if(online!==table||table.socket!==socket)return;
    table.seen=Date.now();table.retry=0;
    const message=JSON.parse(event.data);
    if(message.type==='state'){table.create=null;applyOnlineState(message)}
    else if(message.error==='exists'&&table.create)openTable(randomFrom(CODE_CHARS,6),table.create);
    else{leaveOnline();showOnlineBox(message.error==='missing'?'Không có bàn này, hoặc bàn đã đóng.':'Không vào được bàn này.')}
  };
  socket.onclose=()=>{
    if(online!==table||table.socket!==socket)return;
    // Mất mạng thì tự nối lại, giãn dần tới 10 giây.
    table.retry++;table.timer=setTimeout(connectOnline,Math.min(10000,500*2**table.retry));
    if(table.state)updateStatus();else showOnlineBox('Chưa nối được máy chủ, đang thử lại…');
  };
}
// Tên hiển thị của một bên; chưa đặt tên thì gọi theo vai.
const nameOf=s=>online.state.names?.[s]||(!online.state.you?sideName(s):online.state.you===s?'Bạn':'Đối thủ');
function scoreText(){
  const {score,you}=online.state;if(!score||!(score.r+score.b+score.d))return'';
  const mine=you||'r',rival=mine==='r'?'b':'r';
  return `Tỉ số: ${you?'Bạn':nameOf(mine)} ${score[mine]} – ${score[rival]} ${nameOf(rival)}${score.d?` · hòa ${score.d}`:''}`;
}
// Câu nói nhanh hiện thành bong bóng dưới tên người nói rồi tự mất.
function showPhrase({from,id}){
  const text=PHRASES[id],bubble=$(from===human?'#human-bubble':'#machine-bubble');if(!text)return;
  clearTimeout(bubble.timer);bubble.textContent=text;bubble.hidden=false;bubble.timer=setTimeout(()=>{bubble.hidden=true},3500);
  if(from!==online.state.you)playSound('select');
}
function applyOnlineState(state){
  if(review){
    // Đang xem lại ván vừa xong thì chỉ ghi nhận, trừ khi ván mới đã bắt đầu.
    if(state.result&&online.state?.round===state.round){online.state=state;if(state.say)showPhrase(state.say);return}
    closeReview(false);
  }
  const before=online.state,fresh=!before||before.round!==state.round,moved=!fresh&&state.history.length>before.history.length;
  const started=isFull(state)&&(!before||!isFull(before)||fresh);
  online.state=state;
  mode=state.mode;duo=false;puzzle=0;human=state.you||'r';
  ({board,turn,history,captured,lastMove,clock}=state);
  hidden=board.map(()=>Array(9).fill(null));snapshots=[];busy=false;hintMove=null;timedOut=failed=false;ended=Boolean(state.result);
  if(fresh||moved||ended){selected=null;legal=[]}
  if(clockLimit!==state.limit)setClock(state.limit);
  clockAt=performance.now();
  if(fresh){online.resultShown=false;if($('#result').open)$('#result').close()}
  render();updateStatus();
  if(moved){
    playSound(lastMove.capture?'capture':lastMove.flipped?'flip':'move');
    if(!ended&&check(board,turn))playSound('check');
    if(turn===human||!state.you)slideLastMove();
  }
  if(state.say)showPhrase(state.say);
  if(!isFull(state))showOnlineBox('Gửi link cho bạn bè. Bạn bè mở link là vào bàn.');
  else if(started){if($('#online').open)$('#online').close();togglePanel(false);if(!ended)playSound('start')}
  else if($('#online').open)showOnlineBox();
  if(ended){
    if(online.resultShown)updateOnlineResult();
    else{online.resultShown=true;const table=online,round=state.round;setTimeout(()=>{if(online===table&&online.state.round===round)openOnlineResult()},before?900:0)}
  }
}
const REASONS={mate:'bị chiếu bí',stuck:'hết nước đi',time:'hết giờ',resign:'đầu hàng',perpetual:'chiếu mãi'};
function onlineResultText(){
  const {result,you}=online.state,loser=result.winner==='r'?'b':'r';
  if(!result.winner)return{title:'Hòa cờ!',reason:result.reason==='repeat'?'Thế cờ lặp lại ba lần':'Hai bên đồng ý hòa',lost:false};
  return{title:!you?`${nameOf(result.winner)} thắng!`:result.winner===you?'Bạn đã thắng!':'Bạn đã thua!',reason:`${loser===you?'Bạn':nameOf(loser)} ${REASONS[result.reason]}`,lost:loser===you};
}
function openOnlineResult(){
  const {title,lost}=onlineResultText(),winner=online.state.result.winner||'r';
  $('#result').classList.toggle('lost',lost);
  $('#result-piece').textContent=names[winner].k;$('#result-piece').classList.toggle('red',winner==='r');
  $('#result-title').textContent=title;updateOnlineResult();togglePanel(false);
  if($('#online').open)$('#online').close();
  if(!$('#result').open)$('#result').showModal();
  playSound(lost?'lose':'win');
}
function updateOnlineResult(){
  const {you,again,players,history}=online.state,asked=again.includes(you),rival=again.length>0&&!asked;
  $('#result-reason').textContent=rival?`${nameOf(you==='r'?'b':'r')} muốn chơi lại, hai bên sẽ đổi quân.`:`${onlineResultText().reason} sau ${history.length} nước.`;
  $('#result-score').textContent=scoreText();$('#result-review').hidden=!online.state.moves?.length;
  $('#result-new').hidden=!you;$('#result-new').disabled=asked;
  $('#result-new').textContent=asked?(players[you==='r'?'b':'r']==='here'?'Đang chờ đối thủ…':'Đối thủ đã rời bàn'):rival?'Đồng ý chơi lại':'Chơi lại, đổi quân';
}
function updateOnlineStatus(){
  if(!online.state)return;
  const {state}=online,you=state.you,rival=human==='r'?'b':'r',checked=check(board,turn),result=state.result&&onlineResultText();
  $('#human-player').classList.toggle('active',turn===human&&!ended);$('#machine-player').classList.toggle('active',turn!==human&&!ended);
  $('#machine-turn').textContent='';$('#machine-level').textContent='';
  const presence=s=>({here:'',away:'mất kết nối',empty:'chưa vào'})[state.players[s]],watching=state.watchers?` · ${state.watchers} người xem`:'';
  const wins=s=>state.score?.[s]?` · thắng ${state.score[s]}`:'',away=s=>presence(s)&&` · ${presence(s)}`;
  $('#machine-name').textContent=nameOf(rival);
  $('#machine-side').textContent=sideName(rival)+away(rival)+wins(rival)+watching;
  $('#status').textContent=!isFull(state)?'Chờ bạn bè vào bàn':result?result.title:!you?`${nameOf(turn)} đang đi`:turn===human?(checked?'Bạn bị chiếu!':'Lượt của bạn'):'Chờ đối thủ đi';
  const looping=state.repeat?.checker,again=ended&&you&&state.again.includes(rival);
  $('#status-sub').textContent=!connected()?'Mất mạng, đang nối lại…':again?`${nameOf(rival)} muốn chơi lại.`:result?`${result.reason}.`:!you?`Bạn đang xem · Quân Đỏ${away('r')}`
    :looping===you?'Chiếu lặp thêm một lần nữa là thua!':state.repeat&&!looping?'Thế cờ lặp thêm một lần nữa là hòa.':state.draw===rival?`${nameOf(rival)} xin hòa.`:state.draw===you?'Đã gửi lời xin hòa.':`${sideName(human)}${checked&&turn!==human?' · Đang chiếu Tướng':wins(human)}`;
  const playing=Boolean(you)&&isFull(state)&&!ended&&connected();
  $('#say').disabled=!you||!isFull(state)||!connected();
  $('#online-draw').disabled=ended?!state.moves?.length:!playing||state.draw===you;$('#online-draw').classList.toggle('primary',playing&&state.draw===rival);
  $('#online-draw-label').textContent=ended?'Xem lại':state.draw===rival?'Đồng ý hòa':'Xin hòa';
  $('#online-resign').disabled=!(playing||(ended&&you&&connected()));$('#online-resign-label').textContent=ended?'Chơi lại':'Đầu hàng';
}
function showOnlineBox(note){
  const table=online,waiting=Boolean(table);
  if(note!==undefined)$('#online-note').textContent=note;
  else $('#online-note').textContent=waiting?'Gửi link này để mời thêm người xem.':onlineServer?'Hai người, hai máy, chơi cùng một bàn.':'Máy chủ online chưa được bật nên chưa mở bàn được.';
  $('#online-ask').hidden=true;$('#online-lobby').hidden=waiting;$('#online-table').hidden=!waiting;$('#online-score').textContent=table?.state?scoreText():'';
  if(document.activeElement!==$('#online-name'))$('#online-name').value=savedName()||'';
$('#online-leave').hidden=!waiting;
  $('#online-create').disabled=$('#online-enter').disabled=!onlineServer;
  if(waiting){$('#online-show-code').textContent=table.code;$('#online-link').value=inviteLink(table.code)}
  for(const [name,value] of Object.entries(onlineChoice))document.querySelectorAll(`[data-online-${name}]`).forEach(el=>{const on=el.getAttribute(`data-online-${name}`)===String(value);el.classList.toggle('active',on);el.setAttribute('aria-pressed',on)});
  togglePanel(false);if(!$('#online').open)$('#online').showModal();
}
// Về lại ván đang chơi trước khi vào bàn online.
function leaveOnline(){
  const table=online;if(!table)return;
  if(review)closeReview(false);
  $('#result-review').hidden=false;online=null;clearTimeout(table.timer);$('#result-score').textContent='';
  for(const id of ['#human-bubble','#machine-bubble'])$(id).hidden=true;
  table.socket.close();
  window.history.replaceState(null,'',location.pathname);
  $('#result-new').hidden=$('#result-new').disabled=false;
  for(const id of ['#result','#online'])if($(id).open)$(id).close();
  if(!restoreGame()){mode='standard';human='r';setClock(0);start()}
}
// Trả về false nếu người chơi đổi ý.
function askLeaveOnline(){
  if(online.state&&isPlayer()){
    if(!isFull(online.state))sendOnline({type:'cancel'});
    else if(!ended){if(!confirm('Rời bàn lúc này là chịu thua. Vẫn rời?'))return false;sendOnline({type:'resign'})}
  }
  leaveOnline();return true;
}
for(const name of Object.keys(onlineChoice))document.querySelectorAll(`[data-online-${name}]`).forEach(el=>{el.onclick=()=>{
  const value=el.getAttribute(`data-online-${name}`);onlineChoice[name]=name==='limit'?Number(value):value;showOnlineBox();
}});
$('#online-name').onchange=event=>{
  const name=event.target.value.trim();writeStore(NAME_KEY,name);if(online)sendOnline({type:'name',name});
};
$('#online-create').onclick=()=>openTable(randomFrom(CODE_CHARS,6),{...onlineChoice});
$('#online-join').onsubmit=event=>{
  event.preventDefault();
  // Dán cả link mời hay chỉ mã bàn đều được.
  const code=$('#online-code').value.trim().toUpperCase().slice(-6);
  if(/^[A-HJ-NP-Z2-9]{6}$/.test(code))openTable(code);else $('#online-note').textContent='Mã bàn gồm 6 chữ và số.';
};
$('#online-share').onclick=async()=>{
  const link=inviteLink(online.code);
  try{
    if(navigator.share)await navigator.share({title:'Mời đánh cờ',text:`Vào bàn ${online.code} đánh cờ với mình nhé!`,url:link});
    else{await navigator.clipboard.writeText(link);$('#online-note').textContent='Đã chép link, dán vào Zalo để gửi.'}
  }catch(error){if(error.name!=='AbortError'){$('#online-link').select();$('#online-note').textContent='Hãy chép link bên dưới để gửi.'}}
};
$('#online-link').onclick=()=>$('#online-link').select();
$('#online-leave').onclick=()=>askLeaveOnline();
$('#online-close').onclick=()=>$('#online').close();
$('#online-draw').onclick=()=>{if(ended)openReview();else sendOnline({type:'draw'})};
$('#say-list').innerHTML=PHRASES.map((text,i)=>`<button data-say="${i}">${text}</button>`).join('');
$('#say').onclick=()=>$('#say-box').showModal();
$('#say-box').onclick=event=>{
  const button=event.target.closest('[data-say]');if(button)sendOnline({type:'say',id:Number(button.dataset.say)});
  // Chạm ra ngoài hoặc chọn xong đều đóng bảng.
  if(button||event.target===$('#say-box'))$('#say-box').close();
};
$('#online-resign').onclick=()=>{if(ended)sendOnline({type:'again'});else if(confirm('Bạn chắc chắn đầu hàng?'))sendOnline({type:'resign'})};
$('#online-info').onclick=()=>showOnlineBox();
$('#online-panel').onclick=()=>togglePanel(true);
// Hỏi lại máy chủ đều đặn: vừa chỉnh đồng hồ, vừa phát hiện kết nối đã chết mà trình duyệt chưa biết.
setInterval(()=>{
  if(!online||document.hidden||!connected())return;
  if(Date.now()-online.seen>50000)online.socket.close();else sendOnline({type:'sync'});
},20000);
document.addEventListener('visibilitychange',()=>{
  if(!online||document.hidden)return;
  if(connected())sendOnline({type:'sync'});else if(online.socket.readyState===WebSocket.CLOSED)connectOnline();
});
// Mở bằng link mời thì vào bàn luôn.
{
  const code=new URLSearchParams(location.search).get('ban')?.toUpperCase();
  if(code&&/^[A-HJ-NP-Z2-9]{6}$/.test(code)){if(!onlineServer)showOnlineBox();
    else if(savedName()!==null)openTable(code);
    else{
      // Lần đầu mở link mời: hỏi tên một lần rồi mới vào bàn.
      showOnlineBox(`Bạn được mời vào bàn ${code}.`);$('#online-lobby').hidden=true;$('#online-ask').hidden=false;
      $('#online-ask').onclick=()=>{writeStore(NAME_KEY,$('#online-name').value.trim());openTable(code)};
    }}
}
