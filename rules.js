// Luật cờ dùng chung cho trang chơi và máy chủ online (server/), nên không đụng tới giao diện.
const names={r:{k:'帥',a:'仕',e:'相',h:'馬',r:'車',c:'炮',p:'兵'},b:{k:'將',a:'士',e:'象',h:'馬',r:'車',c:'炮',p:'卒'}};
// Cờ úp: trên bàn, 's?' là quân còn úp; quân thật nằm riêng trong hidden để máy và gợi ý không nhìn trộm được.
// 'su' chỉ có trong lúc máy tính trước: quân úp vừa đi, chưa biết lật ra là gì.
const BACK_ROW='rheakaehr',SHUFFLED='aaeehhrrccppppp';
let mode='standard';
const homeType=(r,c)=>r===0||r===9?BACK_ROW[c]:r===2||r===7?'c':'p';
const landed=p=>p[1]==='?'?p[0]+'u':p;
const key=(r,c)=>`${r},${c}`, inside=(r,c)=>r>=0&&r<10&&c>=0&&c<9, side=p=>p&&p[0], piece=(t,s)=>s+t;
function shuffle(list){for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}return list}
// Chia ngẫu nhiên các quân cho những ô còn úp của từng bên.
function dealHidden(board,hidden,pools){
  for(const s of ['r','b']){const pool=shuffle(pools[s]);for(let r=0;r<10;r++)for(let c=0;c<9;c++)if(board[r][c]===s+'?')hidden[r][c]=pool.pop()}
}
// Thế mở đầu theo kiểu chơi đang chọn.
function openingBoard(){
  let board=Array.from({length:10},()=>Array(9).fill(null));const hidden=board.map(row=>row.slice());
  for(const [s,rows] of [['b',[0,2,3]],['r',[9,7,6]]])for(let c=0;c<9;c++){
    board[rows[0]][c]=s+BACK_ROW[c];
    if(c===1||c===7)board[rows[1]][c]=s+'c';
    if(c%2===0)board[rows[2]][c]=s+'p';
  }
  if(mode==='hidden'){
    board=board.map(row=>row.map(p=>p&&p[1]!=='k'?p[0]+'?':p));
    dealHidden(board,hidden,{r:[...SHUFFLED],b:[...SHUFFLED]});
  }
  return{board,hidden};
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
function notation(m,p,type){const glyph=p[1]==='?'?'Úp ':names[p[0]][p[1]];return `${glyph}${String.fromCharCode(65+m.from[1])}${m.capture?'×':'→'}${String.fromCharCode(65+m.to[1])}${10-m.to[0]}${p[1]==='?'?' = '+names[p[0]][type]:''}`}
const boardKey=b=>b.map(row=>row.map(p=>p||'..').join('')).join('');
// Lặp thế cờ. track là các thế từ lần ăn quân hoặc lật quân gần nhất: key là thế cờ, check là nước vừa đi có chiếu không.
// Trả về số lần thế hiện tại đã xuất hiện và bên chiếu liên tục suốt vòng lặp: 'mover' là bên vừa đi, 'other' là bên kia.
function repetition(track){
  const last=track.length-1,same=[];
  for(let i=last;i>=0;i-=2)if(track[i].key===track[last].key)same.push(i);
  if(same.length<2)return{count:same.length,checker:null};
  const first=same[Math.min(same.length,3)-1],always=from=>{for(let i=from;i>first;i-=2)if(!track[i].check)return false;return true};
  const mover=always(last),other=always(last-1);
  return{count:same.length,checker:mover===other?null:mover?'mover':'other'};
}
// Máy chủ nạp file này như một module nên lấy luật qua đây; setMode phải gọi trước mỗi lần tính vì một máy chủ giữ nhiều bàn.
globalThis.CoTuong={openingBoard,moves,check,notation,boardKey,repetition,setMode(value){mode=value}};
