// Xem lại ván: tua từng nước và nhờ máy tìm những nước sai nặng nhất.
// Trong lúc xem lại, board/turn/lastMove/captured tạm mang giá trị của nước đang xem; thoát ra thì trả về thế cuối.
const MISTAKE_MIN=150,MISTAKE_MAX=1500,JUDGE_MS=350,JUDGE_DEPTH=4;

// Mỗi khung là thế cờ sau một nước; khung 0 là thế mở đầu.
function localFrames(){
  return [...snapshots,{board,turn,lastMove,captured,revealed}].map(s=>({board:s.board,turn:s.turn,lastMove:s.lastMove,captured:s.captured,revealed:s.revealed}));
}
// Ván online chỉ nhận danh sách nước đi, nên dựng lại từng thế từ đầu; không khớp thế cuối thì không cho xem lại.
function onlineFrames(){
  const {moves:list,captured:taken,board:final}=online.state;if(!list)return null;
  let now={board:openingBoard().board,turn:'r',lastMove:null,captured:[],revealed:{r:[],b:[]}};
  const frames=[now];
  for(const text of list){
    const [r,c,y,x]=[...text].slice(0,4).map(Number),type=text[4],next=now.board.map(row=>row.slice()),p=next[r][c],target=next[y][x],flipped=p[1]==='?';
    next[y][x]=p[0]+type;next[r][c]=null;
    now={board:next,turn:now.turn==='r'?'b':'r',lastMove:{from:[r,c],to:[y,x],capture:target,type,flipped},
      captured:target?taken.slice(0,now.captured.length+1):now.captured,
      revealed:flipped?{...now.revealed,[p[0]]:[...now.revealed[p[0]],type]}:now.revealed};
    frames.push(now);
  }
  return JSON.stringify(now.board)===JSON.stringify(final)?frames:null;
}
// So nước đã đi với nước tốt nhất ở cùng độ sâu. loss tính theo thang Tốt = 100.
function judgeMove(frame,played,limit=JUDGE_MS){
  const saved=[captured,revealed],s=frame.turn,rival=s==='r'?'b':'r',b=frame.board;
  let result=null;
  try{
    // Chỉ tính bằng những gì người chơi biết được ở thời điểm đó, nên Cờ úp không bị chê oan vì quân chưa lật.
    ({captured,revealed}=frame);prepareScores(s,'balanced');deadline=performance.now()+limit;
    const same=m=>String([m.from,m.to])===String([played.from,played.to]),others=orderMoves(moves(b,s)).filter(m=>!same(m));
    for(let d=1;d<=JUDGE_DEPTH;d++){
      const score=-search(apply(b,played),rival,d-1,-Infinity,Infinity);let best=score,better=null;
      for(const m of others){
        const v=-search(apply(b,m),rival,d-1,-Infinity,-best);
        if(v>best){best=v;better=m}
      }
      const clamp=v=>Math.max(-MISTAKE_MAX,Math.min(MISTAKE_MAX,v));
      result={loss:clamp(best)-clamp(score),better,mated:score<=-MATE&&best>-MATE,missed:best>=MATE&&score<MATE};
      if(best>=MATE)break;
      // Tính nước tốt nhất trước ở vòng sau để cắt nhánh nhanh hơn.
      if(better){others.splice(others.indexOf(better),1);others.unshift(better)}
    }
  }catch(e){if(e!==TIMEOUT)throw e}
  finally{[captured,revealed]=saved}
  return result;
}
function openReview(ply){
  if(review||!ended||puzzle||!history.length)return;
  const frames=online?onlineFrames():localFrames();if(!frames||frames.length!==history.length+1)return;
  if($('#result').open)$('#result').close();
  togglePanel(false);
  // Đấu với máy hoặc online thì chỉ soi nước của mình; hai người chung máy hoặc người xem thì soi cả hai.
  const sides=online?online.state.you||'rb':duo?'rb':human;
  review={frames,index:0,sides,worst:[],done:false,checked:0,next:0};
  showFrame(ply??frames.length-1);judgeNext(review,0);
}
function showFrame(index){
  review.index=Math.max(0,Math.min(review.frames.length-1,index));
  const frame=review.frames[review.index],found=review.worst.find(x=>x.ply===review.index);
  ({board,turn,lastMove,captured,revealed}=frame);
  selected=null;legal=[];hintMove=found?.better||null;
  // Ở nước sai: mũi tên là nước đã đi, ô xanh là nước nên đi.
  review.arrow=found?review.frames[found.ply+1].lastMove:null;
  render();updateStatus();
}
function judgeNext(mine,ply){
  // Chia nhỏ từng nước để màn hình vẫn bấm được trong lúc máy tính.
  setTimeout(()=>{
    if(review!==mine)return;
    while(ply<mine.frames.length-1&&!mine.sides.includes(mine.frames[ply].turn))ply++;
    if(ply>=mine.frames.length-1){
      mine.worst=mine.worst.filter(x=>x.loss>=MISTAKE_MIN&&x.better).sort((a,b)=>b.loss-a.loss).slice(0,5);mine.done=true;
      showFrame(mine.index);return;
    }
    const found=judgeMove(mine.frames[ply],mine.frames[ply+1].lastMove);
    if(found)mine.worst.push({...found,ply});
    mine.checked=ply+1;updateReviewStatus();judgeNext(mine,ply+1);
  },20);
}
function lossText({loss,mated,missed}){
  return mated?'để bị chiếu bí':missed?'bỏ lỡ nước chiếu bí':loss>=700?'thiệt cỡ một Xe':loss>=350?'thiệt cỡ một Mã hoặc Pháo':'thiệt cỡ hai Tốt';
}
function updateReviewStatus(){
  const {frames,index,worst,done,checked,sides}=review,last=frames.length-1,found=done&&worst.find(x=>x.ply===index),mover=frames[index].turn;
  $('#status').textContent=found?`Nước ${index+1}: đi sai`:`Nước ${index}/${last}`;
  $('#status-sub').textContent=found?`${sides.length>1?sideName(mover):'Bạn'} đi theo mũi tên, ${lossText(found)}. Nên đi ô xanh.`
    :!done?`Máy đang tìm nước sai… ${Math.round(checked/last*100)}%`:worst.length?`Có ${worst.length} nước sai nặng, bấm nút Sai để xem.`:'Không có nước nào sai nặng.';
  $('#review-prev').disabled=!index;$('#review-next').disabled=index===last;
  $('#review-worst').disabled=!worst.length||!done;$('#review-worst-label').textContent=done&&worst.length?`Sai (${worst.length})`:'Nước sai';
}
// redraw=false khi nơi gọi sẽ tự vẽ lại ngay sau đó.
function closeReview(redraw=true){
  if(!review)return;
  ({board,turn,lastMove,captured,revealed}=review.frames.at(-1));
  review=null;hintMove=null;
  if(!redraw)return;
  if(online)applyOnlineState(online.state);else{render();updateStatus()}
}
$('#review-prev').onclick=()=>showFrame(review.index-1);
$('#review-next').onclick=()=>showFrame(review.index+1);
// Lần lượt từ nước sai nặng nhất.
$('#review-worst').onclick=()=>{showFrame(review.worst[review.next%review.worst.length].ply);review.next++};
$('#review-close').onclick=()=>closeReview();
$('#result-review').onclick=()=>openReview();
// Ván đã xong thì chạm vào danh sách nước đi để nhảy tới đúng nước đó.
historyEl.onclick=event=>{
  const cell=event.target.closest('[data-ply]');if(!cell||!ended||puzzle)return;
  const ply=Number(cell.dataset.ply);togglePanel(false);if(review)showFrame(ply);else openReview(ply);
};
document.addEventListener('keydown',event=>{
  if(!review||event.target.closest('input,dialog'))return;
  if(event.key==='ArrowLeft')showFrame(review.index-1);if(event.key==='ArrowRight')showFrame(review.index+1);
});
