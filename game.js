const names={r:{k:'帥',a:'仕',e:'相',h:'馬',r:'車',c:'炮',p:'兵'},b:{k:'將',a:'士',e:'象',h:'馬',r:'車',c:'炮',p:'卒'}};
const values={k:100000,a:120,e:120,h:400,r:900,c:450,p:100};
const styleNames={balanced:'Lối cân bằng',attack:'Lối tấn công',defense:'Lối phòng thủ'};
// Cờ úp: trên bàn, 's?' là quân còn úp; quân thật nằm riêng trong hidden để máy và gợi ý không nhìn trộm được.
// 'su' chỉ có trong lúc máy tính trước: quân úp vừa đi, chưa biết lật ra là gì.
const BACK_ROW='rheakaehr',SHUFFLED='aaeehhrrccppppp';
let mode='standard',hidden=[],revealed={r:[],b:[]},captured=[];
const homeType=(r,c)=>r===0||r===9?BACK_ROW[c]:r===2||r===7?'c':'p';
const landed=p=>p[1]==='?'?p[0]+'u':p;
const boardEl=document.querySelector('#board'),historyEl=document.querySelector('#history');
let board,turn='r',human='r',selected=null,legal=[],lastMove=null,history=[],snapshots=[],busy=false,ended=false,hintMove=null,gameId=0,level=2,style='balanced';
const key=(r,c)=>`${r},${c}`, inside=(r,c)=>r>=0&&r<10&&c>=0&&c<9, side=p=>p&&p[0], piece=(t,s)=>s+t;
function shuffle(list){for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}return list}
// Chia ngẫu nhiên các quân cho những ô còn úp của từng bên.
function dealHidden(pools){
  for(const s of ['r','b']){const pool=shuffle(pools[s]);for(let r=0;r<10;r++)for(let c=0;c<9;c++)if(board[r][c]===s+'?')hidden[r][c]=pool.pop()}
}
function start(){
  gameId++;style=Object.keys(styleNames)[Math.floor(Math.random()*3)];
  board=Array.from({length:10},()=>Array(9).fill(null));hidden=board.map(row=>row.slice());
  for(const [s,rows] of [['b',[0,2,3]],['r',[9,7,6]]])for(let c=0;c<9;c++){
    board[rows[0]][c]=s+BACK_ROW[c];
    if(c===1||c===7)board[rows[1]][c]=s+'c';
    if(c%2===0)board[rows[2]][c]=s+'p';
  }
  if(mode==='hidden'){
    board=board.map(row=>row.map(p=>p&&p[1]!=='k'?p[0]+'?':p));
    dealHidden({r:[...SHUFFLED],b:[...SHUFFLED]});
  }
  turn='r';selected=null;legal=[];lastMove=null;history=[];snapshots=[];busy=false;ended=false;hintMove=null;revealed={r:[],b:[]};captured=[];
  render();updateStatus();if(human==='b')scheduleAi(250);
}
function pseudo(b,r,c){const p=b[r][c];if(!p)return[];let s=side(p),dark=p[1]==='?',t=dark?homeType(r,c):p[1],free=mode==='hidden'&&!dark,out=[],add=(y,x)=>{if(inside(y,x)&&(!b[y][x]||side(b[y][x])!==s))out.push([y,x])};if(t==='r'||t==='c'){for(const [dy,dx] of [[1,0],[-1,0],[0,1],[0,-1]]){let seen=false;for(let y=r+dy,x=c+dx;inside(y,x);y+=dy,x+=dx){if(t==='r'){if(!b[y][x])out.push([y,x]);else{if(side(b[y][x])!==s)out.push([y,x]);break}}else if(!seen){if(!b[y][x])out.push([y,x]);else seen=true}else if(b[y][x]){if(side(b[y][x])!==s)out.push([y,x]);break}}}}
if(t==='h')for(const [dy,dx,ly,lx] of [[2,1,1,0],[2,-1,1,0],[-2,1,-1,0],[-2,-1,-1,0],[1,2,0,1],[-1,2,0,1],[1,-2,0,-1],[-1,-2,0,-1]])if(inside(r+dy,c+dx)&&!b[r+ly][c+lx])add(r+dy,c+dx);
if(t==='e')for(const [dy,dx] of [[2,2],[2,-2],[-2,2],[-2,-2]]){let y=r+dy,x=c+dx;if(inside(y,x)&&!b[r+dy/2][c+dx/2]&&(free||(s==='r'?y>=5:y<=4)))add(y,x)}
if(t==='a')for(const [dy,dx] of [[1,1],[1,-1],[-1,1],[-1,-1]]){let y=r+dy,x=c+dx;if(inside(y,x)&&(free||((s==='r'?y>=7:y<=2)&&x>=3&&x<=5)))add(y,x)}
if(t==='k'){for(const [dy,dx] of [[1,0],[-1,0],[0,1],[0,-1]]){let y=r+dy,x=c+dx;if(inside(y,x)&&(s==='r'?y>=7:y<=2)&&x>=3&&x<=5)add(y,x)}for(let y=r+(s==='r'?-1:1);inside(y,c);y+=s==='r'?-1:1){if(b[y][c]){if(b[y][c]===piece('k',s==='r'?'b':'r'))out.push([y,c]);break}}}
if(t==='p'){let d=s==='r'?-1:1;add(r+d,c);if(s==='r'?r<=4:r>=5){add(r,c-1);add(r,c+1)}}return out}
// Dò ngược từ Tướng ra các hướng thay vì sinh nước cho mọi quân đối phương, vì hàm này chạy ở mọi nước thử.
function check(b,s){
  const enemy=s==='r'?'b':'r',top=s==='r'?7:0;let kr=-1,kc=-1;
  for(let y=top;y<top+3;y++)for(let x=3;x<6;x++)if(b[y][x]===piece('k',s)){kr=y;kc=x}
  if(kr<0)return true;
  for(const [dy,dx] of [[1,0],[-1,0],[0,1],[0,-1]]){
    let screen=false;
    for(let y=kr+dy,x=kc+dx;inside(y,x);y+=dy,x+=dx){
      const p=b[y][x];if(!p)continue;
      if(screen){if(p===piece('c',enemy))return true;break}
      if(p===piece('r',enemy)||(dx===0&&p===piece('k',enemy)))return true;
      screen=true;
    }
  }
  const pawn=piece('p',enemy),front=kr+(s==='r'?-1:1);
  if(b[front]?.[kc]===pawn||b[kr][kc-1]===pawn||b[kr][kc+1]===pawn)return true;
  // Chân Mã nằm ở ô chéo sát Tướng. Sĩ, Tượng chỉ chiếu được trong Cờ úp; quân còn úp thì không bao giờ với tới Tướng.
  for(const dy of [1,-1])for(const dx of [1,-1]){
    if(!inside(kr+dy,kc+dx))continue;
    if(b[kr+dy][kc+dx]){if(b[kr+dy][kc+dx]===piece('a',enemy))return true;continue}
    if(b[kr+2*dy]?.[kc+2*dx]===piece('e',enemy))return true;
    if(b[kr+2*dy]?.[kc+dx]===piece('h',enemy)||b[kr+dy][kc+2*dx]===piece('h',enemy))return true;
  }
  return false;
}
// Đi thử ngay trên bàn rồi hoàn lại, tránh sao chép bàn cho từng nước.
function moves(b,s){
  const out=[];
  for(let r=0;r<10;r++)for(let c=0;c<9;c++)if(side(b[r][c])===s)for(const [y,x] of pseudo(b,r,c)){
    const moved=b[r][c],capture=b[y][x];
    b[y][x]=moved;b[r][c]=null;
    if(!check(b,s))out.push({from:[r,c],to:[y,x],capture});
    b[r][c]=moved;b[y][x]=capture;
  }
  return out;
}
function apply(b,m){let n=b.map(x=>x.slice());n[m.to[0]][m.to[1]]=landed(n[m.from[0]][m.from[1]]);n[m.from[0]][m.from[1]]=null;return n}
const $=s=>document.querySelector(s);
function render(){
  boardEl.innerHTML='<div class="river">楚　河　　　　漢　界</div>';
  const flipped=human==='b',has=(m,r,c)=>m&&[m.from,m.to].some(a=>a[0]===r&&a[1]===c);
  const checked=check(board,turn)?piece('k',turn):null;
  for(let r=0;r<10;r++) for(let c=0;c<9;c++) {
    const el=document.createElement('div');
    // Cầm quân Đen thì xoay bàn để quân mình luôn ở phía dưới.
    el.className='cell'; el.style.left=`${(flipped?8-c:c)*12.5}%`; el.style.top=`${(flipped?9-r:r)*100/9}%`;
    el.setAttribute('role','gridcell');
    const p=board[r][c];
    if(p){const q=document.createElement('span');q.className='piece '+(side(p)==='r'?'red':'')+(p[1]==='?'?' dark':'');q.textContent=p[1]==='?'?'':names[side(p)][p[1]];if(p[1]==='?')q.setAttribute('aria-label',side(p)==='r'?'Quân Đỏ úp':'Quân Đen úp');el.append(q)}
    if(selected&&selected[0]===r&&selected[1]===c)el.classList.add('selected');
    if(legal.some(m=>m.to[0]===r&&m.to[1]===c)){el.classList.add('legal');if(p)el.classList.add('capture')}
    if(has(lastMove,r,c))el.classList.add('last');
    if(has(hintMove,r,c))el.classList.add('hinted');
    if(p&&p===checked)el.classList.add('checked');
    el.onclick=()=>click(r,c);boardEl.append(el);
  }
  for(const [id,s] of [['#human-avatar',human],['#machine-avatar',human==='r'?'b':'r']]){$(id).textContent=names[s].k;$(id).classList.toggle('red',s==='r')}
  $('#machine-side').textContent=`${human==='r'?'Quân Đen':'Quân Đỏ'} · ${styleNames[style]}`;
  for(const [id,s] of [['#red-side','r'],['#black-side','b']]){$(id).classList.toggle('active',human===s);$(id).setAttribute('aria-pressed',human===s)}
  for(const [id,s] of [['#standard-mode','standard'],['#hidden-mode','hidden']]){$(id).classList.toggle('active',mode===s);$(id).setAttribute('aria-pressed',mode===s)}
  renderCaptured();
  $('#move-count').textContent=`${history.length} nước`;
  const cell=i=>`<span class="${i===history.length-1?'active-move':''}">${history[i]||''}</span>`;
  historyEl.innerHTML=history.length
    ? history.map((_,i)=>i%2===0?`<div class="move-row"><span>${i/2+1}.</span>${cell(i)}${cell(i+1)}</div>`:'').join('')
    : '<div class="empty">Chưa có nước đi nào.</div>';
  historyEl.scrollTop=historyEl.scrollHeight;
}
// Cờ úp: người chơi biết quân úp mình ăn được, còn quân úp bị máy ăn thì không được xem.
function renderCaptured(){
  $('#captured').hidden=mode!=='hidden';
  for(const [id,s] of [['#captured-human',human==='r'?'b':'r'],['#captured-machine',human]])
    $(id).innerHTML=captured.filter(x=>x.side===s).map(x=>x.dark&&s===human?`<span class="piece dark ${s==='r'?'red':''}" title="Quân úp"></span>`:`<span class="piece ${s==='r'?'red':''}">${names[s][x.type]}</span>`).join('')||'Chưa có';
}
function click(r,c){if(busy||ended||turn!==human)return;if(selected&&legal.some(m=>m.to[0]===r&&m.to[1]===c)){play(legal.find(m=>m.to[0]===r&&m.to[1]===c));return}if(side(board[r][c])===human){selected=[r,c];legal=moves(board,turn).filter(m=>m.from[0]===r&&m.from[1]===c)}else{selected=null;legal=[]}hintMove=null;render()}
function notation(m,p,type){const glyph=p[1]==='?'?'Úp ':names[p[0]][p[1]];return `${glyph}${String.fromCharCode(65+m.from[1])}${m.capture?'×':'→'}${String.fromCharCode(65+m.to[1])}${10-m.to[0]}${p[1]==='?'?' = '+names[p[0]][type]:''}`}
function play(m){
  if(!m)return;
  snapshots.push({board:board.map(x=>x.slice()),hidden:hidden.map(x=>x.slice()),revealed:{r:revealed.r.slice(),b:revealed.b.slice()},captured:captured.slice(),turn,history:history.slice(),lastMove});
  const [r,c]=m.from,[y,x]=m.to,p=board[r][c],target=board[y][x],type=p[1]==='?'?hidden[r][c]:p[1];
  if(target){const dark=target[1]==='?';captured.push({side:target[0],type:dark?hidden[y][x]:target[1],dark})}
  if(p[1]==='?')revealed[p[0]].push(type);
  history.push(notation(m,p,type));
  board[y][x]=p[0]+type;board[r][c]=null;hidden[r][c]=hidden[y][x]=null;
  lastMove=m;turn=turn==='r'?'b':'r';selected=null;legal=[];hintMove=null;ended=moves(board,turn).length===0;
  render();updateStatus();
  if(!ended&&turn!==human)scheduleAi(180);
}
// Điểm vị trí: advance là số hàng đã tiến tính từ hàng cuối bên mình, x là cột.
function positionValue(t,advance,x,playStyle){
  const center=4-Math.abs(x-4),crossed=advance>=5;let v=0;
  if(t==='p')v=advance===9?20:crossed?40+center*6+advance*4:(advance-3)*8;
  if(t==='h')v=advance===0?0:12+Math.min(advance,6)*3+center*2;
  if(t==='r')v=(advance===0&&center===0?0:10)+(crossed?6:0);
  if(t==='c')v=x===4?14:4;
  if(t==='e')v=x===4?8:0;
  if(t==='k')v=-15*advance;
  if(playStyle==='attack'&&'rhc'.includes(t))v+=(crossed?14:0)+(t==='c'&&x===4?8:0);
  if(playStyle==='defense')v+='ae'.includes(t)?25:'rhc'.includes(t)&&advance>0&&!crossed?8:0;
  return v;
}
// Tính sẵn bảng điểm cho từng lối chơi vì evalBoard chạy ở mọi nút lá.
const scoreTables=Object.fromEntries(Object.keys(styleNames).map(name=>[name,Object.fromEntries(Object.keys(values).map(t=>[t,
  Array.from({length:10},(_,advance)=>Array.from({length:9},(_,x)=>values[t]+positionValue(t,advance,x,name)))]))]));
let scoreTable={r:scoreTables.balanced,b:scoreTables.balanced};
// Các quân của bên s mà viewer chưa biết đang nằm đâu: bỏ quân đã lật và quân úp do chính viewer ăn được.
function unknownPool(s,viewer){
  const pool=[...SHUFFLED],known=[...revealed[s],...captured.filter(x=>x.dark&&x.side===s&&viewer!==s).map(x=>x.type)];
  for(const t of known)pool.splice(pool.indexOf(t),1);
  return pool;
}
// Cờ úp: Sĩ, Tượng đi khắp bàn nên đáng giá hơn; quân úp tính theo trung bình các quân chưa lộ.
const hiddenValues={...values,a:190,e:200};
function prepareScores(viewer,playStyle){
  if(mode!=='hidden'){scoreTable={r:scoreTables[playStyle],b:scoreTables[playStyle]};return}
  const grid=f=>Array.from({length:10},(_,advance)=>Array.from({length:9},(_,x)=>f(advance,x)));
  scoreTable={};values['?']=0;
  for(const s of ['r','b']){
    const table={},pool=unknownPool(s,viewer);
    const average=pool.length?pool.reduce((sum,t)=>sum+hiddenValues[t],0)/pool.length:0;
    for(const t of Object.keys(hiddenValues))table[t]=grid((advance,x)=>{
      if(t==='k'||t==='p')return hiddenValues[t]+positionValue(t,advance,x,'balanced');
      const crossed=advance>=5;
      return hiddenValues[t]+(4-Math.abs(x-4))*2+(crossed?6:0)+(playStyle==='attack'&&crossed?14:0)+(playStyle==='defense'&&!crossed?8:0);
    });
    // Quân còn úp kém linh hoạt hơn nên máy được khuyến khích lật quân.
    table['?']=grid(()=>average-15);table.u=grid(()=>average);
    scoreTable[s]=table;values['?']=Math.max(values['?'],average);
  }
  values.u=values['?'];
}
function evalBoard(b,forSide){
  let v=0;
  for(let r=0;r<10;r++)for(let c=0;c<9;c++){
    const p=b[r][c];if(!p)continue;
    const s=p[0],n=scoreTable[s][p[1]][s==='r'?9-r:r][c];
    v+=s===forSide?n:-n;
  }
  return v;
}
function orderMoves(ms){return ms.sort((a,b)=>(values[b.capture?.[1]]||0)-(values[a.capture?.[1]]||0))}
const MATE=1000000,MAX_THINK_MS=3000,TIMEOUT=Symbol('timeout');
let deadline=0,nodes=0;
// Tính hết chuỗi ăn quân rồi mới chấm điểm, nếu không máy sẽ tưởng nhầm là được hoặc mất quân ở nước cuối.
function settle(b,s,alpha,beta,depth){
  if((++nodes&511)===0&&performance.now()>deadline)throw TIMEOUT;
  let best=evalBoard(b,s);
  if(best>=beta||!depth)return best;
  if(best>alpha)alpha=best;
  const captures=[];
  for(let r=0;r<10;r++)for(let c=0;c<9;c++)if(side(b[r][c])===s)for(const [y,x] of pseudo(b,r,c)){
    const capture=b[y][x];if(!capture)continue;
    if(capture[1]==='k')return MATE;
    captures.push({r,c,y,x,capture,gain:values[capture[1]]*10-values[b[r][c][1]]/100});
  }
  captures.sort((m,n)=>n.gain-m.gain);
  for(const {r,c,y,x,capture} of captures){
    // Ăn quân này cũng không kéo nổi điểm lên thì bỏ qua.
    if(best+values[capture[1]]+100<alpha)continue;
    const moved=b[r][c];b[y][x]=landed(moved);b[r][c]=null;
    const v=-settle(b,s==='r'?'b':'r',-beta,-alpha,depth-1);
    b[r][c]=moved;b[y][x]=capture;
    if(v>best)best=v;
    if(v>alpha)alpha=v;
    if(alpha>=beta)break;
  }
  return best;
}
// Điểm tính theo bên s đang đi. Cộng depth còn lại để ưu tiên chiếu hết sớm nhất.
function search(b,s,depth,alpha,beta){
  if((++nodes&511)===0&&performance.now()>deadline)throw TIMEOUT;
  if(!depth&&!check(b,s))return settle(b,s,alpha,beta,6);
  const ms=moves(b,s);
  // Quân chưa rõ mặt có thể cứu được Tướng nên không coi là thua chắc.
  if(!ms.length)return b.some(row=>row.includes(s+'u'))?evalBoard(b,s)-400:-(MATE+depth);
  if(!depth)return evalBoard(b,s);
  let best=-Infinity;
  for(const m of orderMoves(ms)){
    const [r,c]=m.from,[y,x]=m.to;
    const moved=b[r][c];b[y][x]=landed(moved);b[r][c]=null;
    const v=-search(b,s==='r'?'b':'r',depth-1,-beta,-alpha);
    b[r][c]=moved;b[y][x]=m.capture;
    if(v>best)best=v;
    if(v>alpha)alpha=v;
    if(alpha>=beta)break;
  }
  return best;
}
// Mức chênh điểm được coi là "ngang nhau" (Tốt = 100): mức dễ thoáng hơn, khai cuộc mở rộng để ván cờ khác nhau.
const VARIETY={1:45,2:12,3:6},OPENING_VARIETY=25,REPEAT_PENALTY=60;
// Tìm sâu dần: hết giờ thì dùng kết quả của độ sâu gần nhất đã tính xong.
// varied=true: chọn ngẫu nhiên giữa các nước ngang điểm và tránh lặp lại thế cờ cũ; gợi ý cho người chơi thì luôn lấy nước tốt nhất.
function bestMove(s,depth,varied=false){
  let ms=orderMoves(moves(board,s));if(!ms.length)return null;
  const margin=varied?Math.max(VARIETY[level],history.length<6?OPENING_VARIETY:0):0;
  const seen=new Set(varied?snapshots.filter(x=>x.turn!==s).map(x=>JSON.stringify(x.board)):[]);
  const roots=ms.map(move=>{const next=apply(board,move);return{move,next,penalty:seen.has(JSON.stringify(next))?REPEAT_PENALTY:0,score:0}});
  let choices=[roots[0]];
  prepareScores(s,varied?style:'balanced');deadline=performance.now()+MAX_THINK_MS;
  try{
    for(let d=1;d<=depth;d++){
      let best=-Infinity;const scored=[];
      for(const root of roots){
        const floor=best-margin+root.penalty,v=-search(root.next,s==='r'?'b':'r',d-1,-Infinity,-floor);
        // Điểm không vượt floor chỉ là cận trên nên không đưa vào danh sách chọn.
        if(v>floor||!scored.length){root.score=v-root.penalty;scored.push(root);best=Math.max(best,root.score)}
      }
      const limit=Math.abs(best)>=MATE-REPEAT_PENALTY?best:best-margin;
      choices=scored.filter(x=>x.score>=limit).sort((a,b)=>b.score-a.score);
      if(best>=MATE)break;
      roots.splice(roots.indexOf(choices[0]),1);roots.unshift(choices[0]);
    }
  }catch(e){if(e!==TIMEOUT)throw e}
  return choices[varied?Math.floor(Math.random()*choices.length):0].move;
}
function scheduleAi(delay){const id=gameId;setTimeout(()=>{if(id===gameId&&!ended)aiMove()},delay)}
function aiMove(){if(ended||busy||turn===human)return;const id=gameId;busy=true;updateStatus();setTimeout(()=>{if(id!==gameId)return;play(bestMove(turn,level+1,true));busy=false;updateStatus()},40)}
// Theo luật cờ tướng, bên hết nước đi là thua, kể cả khi không bị chiếu.
function showResult(){
  const lost=turn===human,reason=check(board,turn)?'bị chiếu bí':'hết nước đi';
  $('#status').textContent=lost?'Bạn thua!':'Bạn thắng!';
  $('#status-sub').textContent=`${lost?'Bạn':'Máy'} ${reason}. Bấm Ván mới để chơi tiếp.`;
  $('#machine-turn').textContent='';
}
function updateStatus(){
  const humanTurn=turn===human;
  // Cầm quân Đen mà mới có nước của máy thì chưa có gì để đi lại.
  $('#undo').disabled=busy||snapshots.length<(human==='b'?2:1);
  $('#hint').disabled=busy||ended||!humanTurn;
  $('#human-player').classList.toggle('active',humanTurn&&!ended);
  $('#machine-player').classList.toggle('active',!humanTurn&&!ended);
  if(ended){showResult();return}
  const checkNow=check(board,turn);
  $('#machine-turn').textContent=humanTurn?'':'Đang nghĩ…';
  $('#status').textContent=humanTurn?(checkNow?'Bạn đang bị chiếu!':'Lượt của bạn'):'Chờ máy đi';
  $('#status-sub').textContent=humanTurn?(checkNow?'Hãy cứu Tướng.':mode==='hidden'&&history.length<2?'Quân úp đi theo vị trí đang đứng, đi xong thì lật.':'Chạm quân, rồi chạm điểm đến.'):(checkNow?'Máy đang bị chiếu.':'Máy đang tính nước đi.');
}
function confirmRestart(){return ended||history.length<2||confirm('Bỏ ván đang chơi và bắt đầu ván mới?')}
// Trên điện thoại, phần tùy chọn là bảng trượt lên để màn hình chơi không phải cuộn.
function togglePanel(open){
  $('#panel').classList.toggle('open',open);$('#backdrop').classList.toggle('open',open);
  $('#open-panel').setAttribute('aria-expanded',open);
}
function chooseSide(s){if(human===s||!confirmRestart())return;human=s;togglePanel(false);start()}
function chooseMode(value){if(mode===value||!confirmRestart())return;mode=value;togglePanel(false);start()}
function undo(){
  if(busy||!snapshots.length)return;
  // Lùi đến lượt gần nhất của người chơi.
  do{const s=snapshots.pop();board=s.board;turn=s.turn;history=s.history;lastMove=s.lastMove;hidden=s.hidden;revealed=s.revealed;captured=s.captured}while(turn!==human&&snapshots.length);
  // Xáo lại các quân còn úp để không thể đi lại nhằm xem trước mặt quân.
  if(mode==='hidden'){const pools={r:[],b:[]};board.forEach((row,r)=>row.forEach((p,c)=>{if(p?.[1]==='?')pools[p[0]].push(hidden[r][c])}));dealHidden(pools)}
  gameId++;ended=false;selected=null;legal=[];hintMove=null;render();updateStatus();
  if(turn!==human)scheduleAi(180);
}
function showHint(){
  if(turn!==human||busy||ended)return;
  selected=null;legal=[];hintMove=bestMove(turn,level+1);render();
  $('#status').textContent='Gợi ý nước đi';$('#status-sub').textContent='Đi theo hai ô viền xanh trên bàn cờ.';
}
const levelButtons=document.querySelectorAll('[data-level]');
function setLevel(value){level=value;levelButtons.forEach(el=>{const on=Number(el.dataset.level)===value;el.classList.toggle('active',on);el.setAttribute('aria-pressed',on)})}
levelButtons.forEach(el=>{el.onclick=()=>setLevel(Number(el.dataset.level))});
$('#new-game').onclick=()=>{if(confirmRestart())start()};
$('#red-side').onclick=()=>chooseSide('r');
$('#black-side').onclick=()=>chooseSide('b');
$('#standard-mode').onclick=()=>chooseMode('standard');
$('#hidden-mode').onclick=()=>chooseMode('hidden');
$('#open-panel').onclick=()=>togglePanel(true);
$('#close-panel').onclick=$('#backdrop').onclick=()=>togglePanel(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape')togglePanel(false)});
$('#undo').onclick=undo;
$('#hint').onclick=showHint;
start();
