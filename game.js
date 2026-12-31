const names={k:'將',a:'士',e:'象',h:'馬',r:'車',c:'炮',p:'卒'};
const values={k:100000,a:120,e:120,h:430,r:900,c:450,p:100};
const boardEl=document.querySelector('#board'),historyEl=document.querySelector('#history');
let board,turn='r',human='r',selected=null,legal=[],lastMove=null,history=[],snapshots=[],busy=false,ended=false,hintMove=null,gameId=0;
const key=(r,c)=>`${r},${c}`, inside=(r,c)=>r>=0&&r<10&&c>=0&&c<9, side=p=>p&&p[0], piece=(t,s)=>s+t;
function start(){gameId++;board=Array.from({length:10},()=>Array(9).fill(null));const back='rheakaehr';for(let c=0;c<9;c++){board[0][c]=piece(back[c],'b');board[9][c]=piece(back[c],'r');if(c%2===0){board[3][c]=piece('p','b');board[6][c]=piece('p','r')}}for(const c of [1,7]){board[2][c]=piece('c','b');board[7][c]=piece('c','r')}turn='r';selected=null;legal=[];lastMove=null;history=[];snapshots=[];busy=false;ended=false;hintMove=null;render();updateStatus();if(human==='b')scheduleAi(250)}
function pseudo(b,r,c){const p=b[r][c];if(!p)return[];let s=side(p),t=p[1],out=[],add=(y,x)=>{if(inside(y,x)&&(!b[y][x]||side(b[y][x])!==s))out.push([y,x])};if(t==='r'||t==='c'){for(const [dy,dx] of [[1,0],[-1,0],[0,1],[0,-1]]){let seen=false;for(let y=r+dy,x=c+dx;inside(y,x);y+=dy,x+=dx){if(t==='r'){if(!b[y][x])out.push([y,x]);else{if(side(b[y][x])!==s)out.push([y,x]);break}}else if(!seen){if(!b[y][x])out.push([y,x]);else seen=true}else if(b[y][x]){if(side(b[y][x])!==s)out.push([y,x]);break}}}}
if(t==='h')for(const [dy,dx,ly,lx] of [[2,1,1,0],[2,-1,1,0],[-2,1,-1,0],[-2,-1,-1,0],[1,2,0,1],[-1,2,0,1],[1,-2,0,-1],[-1,-2,0,-1]])if(inside(r+dy,c+dx)&&!b[r+ly][c+lx])add(r+dy,c+dx);
if(t==='e')for(const [dy,dx] of [[2,2],[2,-2],[-2,2],[-2,-2]]){let y=r+dy,x=c+dx;if(inside(y,x)&&!b[r+dy/2][c+dx/2]&&(s==='r'?y>=5:y<=4))add(y,x)}
if(t==='a')for(const [dy,dx] of [[1,1],[1,-1],[-1,1],[-1,-1]]){let y=r+dy,x=c+dx;if(inside(y,x)&&(s==='r'?y>=7:y<=2)&&x>=3&&x<=5)add(y,x)}
if(t==='k'){for(const [dy,dx] of [[1,0],[-1,0],[0,1],[0,-1]]){let y=r+dy,x=c+dx;if(inside(y,x)&&(s==='r'?y>=7:y<=2)&&x>=3&&x<=5)add(y,x)}for(let y=r+(s==='r'?-1:1);inside(y,c);y+=s==='r'?-1:1){if(b[y][c]){if(b[y][c]===piece('k',s==='r'?'b':'r'))out.push([y,c]);break}}}
if(t==='p'){let d=s==='r'?-1:1;add(r+d,c);if(s==='r'?r<=4:r>=5){add(r,c-1);add(r,c+1)}}return out}
function attacked(b,r,c,by){for(let y=0;y<10;y++)for(let x=0;x<9;x++)if(side(b[y][x])===by&&pseudo(b,y,x).some(([a,z])=>a===r&&z===c))return true;return false}
function check(b,s){let k;for(let y=0;y<10;y++)for(let x=0;x<9;x++)if(b[y][x]===piece('k',s))k=[y,x];return !k||attacked(b,...k,s==='r'?'b':'r')}
function moves(b,s){let o=[];for(let r=0;r<10;r++)for(let c=0;c<9;c++)if(side(b[r][c])===s)for(const [y,x] of pseudo(b,r,c)){let n=b.map(row=>row.slice());n[y][x]=n[r][c];n[r][c]=null;if(!check(n,s))o.push({from:[r,c],to:[y,x],capture:b[y][x]})}return o}
function apply(b,m){let n=b.map(x=>x.slice());n[m.to[0]][m.to[1]]=n[m.from[0]][m.from[1]];n[m.from[0]][m.from[1]]=null;return n}
function render(){
  boardEl.innerHTML='<div class="river">楚　河　　　　漢　界</div>';
  for(let r=0;r<10;r++) for(let c=0;c<9;c++) {
    const el=document.createElement('div');
    el.className='cell'; el.style.left=`${c*12.5}%`; el.style.top=`${r*100/9}%`;
    el.setAttribute('role','gridcell');
    const p=board[r][c];
    if(p){const q=document.createElement('span');q.className='piece '+(side(p)==='r'?'red':'');q.textContent=names[p[1]];el.append(q)}
    if(selected&&selected[0]===r&&selected[1]===c)el.classList.add('selected');
    if(legal.some(m=>m.to[0]===r&&m.to[1]===c)){el.classList.add('legal');if(p)el.classList.add('capture')}
    if(lastMove&&[lastMove.from,lastMove.to].some(a=>a[0]===r&&a[1]===c))el.classList.add('last');
    if(hintMove&&[hintMove.from,hintMove.to].some(a=>a[0]===r&&a[1]===c))el.classList.add('last');
    el.onclick=()=>click(r,c);boardEl.append(el);
  }
  document.querySelector('#human-side').textContent=human==='r'?'Quân Đỏ':'Quân Đen';
  document.querySelector('#machine-side').textContent=human==='r'?'Quân Đen':'Quân Đỏ';
  document.querySelector('#red-side').classList.toggle('active',human==='r');
  document.querySelector('#black-side').classList.toggle('active',human==='b');
  document.querySelector('#move-count').textContent=`${history.length} nước`;
  historyEl.innerHTML=history.length
    ? history.map((x,i)=>i%2===0?`<div class="move-row"><span>${Math.floor(i/2)+1}.</span><span class="${i===history.length-1?'active-move':''}">${x}</span><span>${history[i+1]||''}</span></div>`:'').join('')
    : '<div class="empty">Các nước đi sẽ xuất hiện ở đây.</div>';
}function click(r,c){if(busy||ended||turn!==human)return;if(selected&&legal.some(m=>m.to[0]===r&&m.to[1]===c)){play(legal.find(m=>m.to[0]===r&&m.to[1]===c),true);return}if(side(board[r][c])===human){selected=[r,c];legal=moves(board,turn).filter(m=>m.from[0]===r&&m.from[1]===c)}else{selected=null;legal=[]}hintMove=null;render()}
function notation(m,p){return `${names[p[1]]}${String.fromCharCode(65+m.from[1])}${m.capture?'×':'→'}${String.fromCharCode(65+m.to[1])}${10-m.to[0]}`}
function play(m,isHuman){if(!m)return;snapshots.push({board:board.map(x=>x.slice()),turn,history:history.slice(),lastMove});let p=board[m.from[0]][m.from[1]];history.push(notation(m,p));board=apply(board,m);lastMove=m;turn=turn==='r'?'b':'r';selected=null;legal=[];hintMove=null;render();if(moves(board,turn).length===0){ended=true;document.querySelector('#status').textContent=check(board,turn)?(turn===human?'Bạn bị chiếu bí':'Bạn thắng!'):'Hòa cờ';document.querySelector('#status-sub').textContent='Ván đấu đã kết thúc.';return}updateStatus();if(turn!==human)scheduleAi(180)}
function evalBoard(b,forSide){let v=0;for(let r=0;r<10;r++)for(let c=0;c<9;c++){let p=b[r][c];if(!p)continue;let s=side(p),t=p[1],advance=t==='p'?(s==='r'?9-r:r):0;let n=values[t]+(t==='p'?advance*8:0);v+=s===forSide?n:-n}return v}
function orderMoves(ms){return ms.sort((a,b)=>(values[b.capture?.[1]]||0)-(values[a.capture?.[1]]||0))}
function search(b,s,depth,alpha,beta,rootSide){let ms=moves(b,s);if(!ms.length)return s===rootSide?-999999:999999;if(!depth)return evalBoard(b,rootSide);let maximizing=s===rootSide,best=maximizing?-Infinity:Infinity;for(let m of orderMoves(ms)){let v=search(apply(b,m),s==='r'?'b':'r',depth-1,alpha,beta,rootSide);if(maximizing){best=Math.max(best,v);alpha=Math.max(alpha,best)}else{best=Math.min(best,v);beta=Math.min(beta,best)}if(beta<=alpha)break}return best}
function bestMove(s,depth){let ms=orderMoves(moves(board,s));if(!ms.length)return null;let best=-Infinity,choice=ms[0];for(const m of ms){let v=search(apply(board,m),s==='r'?'b':'r',depth-1,-Infinity,Infinity,s);if(v>best){best=v;choice=m}}return choice}
function scheduleAi(delay){const id=gameId;setTimeout(()=>{if(id===gameId&&!ended)aiMove()},delay)}
function aiMove(){if(ended||busy||turn===human)return;const id=gameId;busy=true;updateStatus();setTimeout(()=>{if(id!==gameId)return;let depth=Number(document.querySelector('#level').value);play(bestMove(turn,depth+1),false);busy=false;updateStatus()},40)}
function updateStatus(){let checkNow=check(board,turn);let humanTurn=turn===human;document.querySelector('#status').textContent=busy?'Máy đang suy nghĩ…':checkNow?(humanTurn?'Bạn đang bị chiếu!':'Máy đang bị chiếu!'):(humanTurn?'Lượt của bạn':'Đến lượt máy');document.querySelector('#status-sub').textContent=checkNow?'Hãy đưa Tướng ra khỏi thế chiếu.':humanTurn?'Chọn một quân rồi chọn điểm đến.':'Máy đang tính nước đi.';document.querySelector('#human-turn').textContent=humanTurn&&!busy?'LƯỢT CỦA BẠN':'';document.querySelector('#machine-turn').textContent=!humanTurn||busy?'ĐANG ĐI':''}
document.querySelector('#new-game').onclick=start;document.querySelector('#red-side').onclick=()=>{human='r';start()};document.querySelector('#black-side').onclick=()=>{human='b';start()};document.querySelector('#undo').onclick=()=>{if(busy||!snapshots.length)return;let n=Math.min(2,snapshots.length);while(n--&&snapshots.length){let s=snapshots.pop();board=s.board;turn=s.turn;history=s.history;lastMove=s.lastMove}gameId++;ended=false;selected=null;legal=[];hintMove=null;render();updateStatus();if(turn!==human)scheduleAi(180)};document.querySelector('#hint').onclick=()=>{if(turn!==human||busy||ended)return;hintMove=bestMove(turn,Number(document.querySelector('#level').value));render();document.querySelector('#status').textContent='Gợi ý nước đi';document.querySelector('#status-sub').textContent='Nước gợi ý được đánh dấu trên bàn cờ.'};start();

