let hidden=[],revealed={r:[],b:[]},captured=[];
const spokenNames={k:'Tướng',a:'Sĩ',e:'Tượng',h:'Mã',r:'Xe',c:'Pháo',p:'Tốt'};
const values={k:100000,a:120,e:120,h:400,r:900,c:450,p:100};
const styleNames={balanced:'Lối cân bằng',attack:'Lối tấn công',defense:'Lối phòng thủ'};
// Âm thanh tạo trực tiếp bằng Web Audio nên không cần tải file.
let audio=null,soundOn=true;
try{soundOn=localStorage.getItem('sound')!=='off'}catch{/* Trình duyệt chặn lưu trữ thì dùng mặc định. */}
// Đầu ra chung: thêm độ vang căn phòng nhỏ và bộ nén để nhiều tiếng chồng nhau không bị vỡ.
let mixer=null;
function getMixer(){
  if(mixer?.context===audio)return mixer;
  const input=audio.createGain(),limiter=audio.createDynamicsCompressor(),room=audio.createConvolver(),wet=audio.createGain(),output=audio.createGain(),softClip=audio.createWaveShaper();
  room.buffer=renderBuffer(.45,(t,noise)=>noise*Math.exp(-t*13)*.5,2);
  limiter.threshold.value=-9;limiter.ratio.value=12;limiter.attack.value=.004;wet.gain.value=.22;output.gain.value=.5;
  // Bo tròn đỉnh sóng thay vì cắt cụt, nên tiếng dập mạnh vẫn dày mà không rè.
  softClip.curve=Float32Array.from({length:1025},(_,i)=>Math.tanh((i/512-1)*1.5)*1.03);
  input.connect(limiter);input.connect(room).connect(wet).connect(limiter);limiter.connect(output).connect(softClip).connect(audio.destination);
  return mixer={context:audio,input,buffers:new Map()};
}
function renderBuffer(seconds,sample,channels=1){
  const rate=audio.sampleRate,buffer=audio.createBuffer(channels,Math.ceil(rate*seconds),rate);
  for(let c=0;c<channels;c++){const data=buffer.getChannelData(c);for(let i=0;i<data.length;i++)data[i]=sample(i/rate,Math.random()*2-1)}
  return buffer;
}
// Mỗi chất liệu chỉ dựng một lần; khi phát thì đổi nhẹ cao độ và độ mạnh để không tiếng nào giống hệt tiếng nào.
function playBuffer(name,render,{volume=1,rate=1,delay=0,vary=.05}={}){
  const {input,buffers}=getMixer();if(!buffers.has(name))buffers.set(name,render());
  const source=audio.createBufferSource(),gain=audio.createGain();
  source.buffer=buffers.get(name);source.playbackRate.value=rate*(1+(Math.random()*2-1)*vary);
  gain.gain.value=volume*(1-Math.random()*vary*2);
  source.connect(gain).connect(input);source.start(audio.currentTime+delay);
}
// Cộng các dao động riêng [tần số, độ mạnh, tốc độ tắt]; tanh làm tiếng dập đanh hơn mà không vỡ.
const ring=(modes,t)=>modes.reduce((sum,[frequency,level,decay])=>sum+level*Math.sin(2*Math.PI*frequency*t)*Math.exp(-t*decay),0);
// Quân gỗ cứng: tắt rất nhanh nên nghe "cạch" chứ không ngân như chuông.
const PIECE_MODES=[[780,1,75],[1340,.8,105],[2150,.6,150],[3380,.4,210],[4900,.22,300]];
const wood=options=>playBuffer('wood',()=>renderBuffer(.12,(t,noise)=>Math.tanh((ring(PIECE_MODES,t)*.7+noise*.9*Math.exp(-t*650))*1.3)*.75),options);
// Mặt bàn gỗ dày: tiếng "cộp" trầm và chắc.
const BOARD_MODES=[[112,.8,24],[196,1,30],[273,.8,38],[388,.6,48],[561,.42,62],[815,.25,85]];
const boardThud=options=>playBuffer('board',()=>renderBuffer(.35,(t,noise)=>Math.tanh((ring(BOARD_MODES,t)*.75+noise*.35*Math.exp(-t*160))*1.4)*.8*(1-Math.exp(-t*3500))),options);
// Tiếng quân trượt trên mặt gỗ: nhiễu đã lọc bớt âm chói.
const scrape=options=>playBuffer('scrape',()=>{let smooth=0,slow=0;return renderBuffer(.16,(t,noise)=>{smooth+=(noise-smooth)*.35;slow+=(smooth-slow)*.05;return (smooth-slow)*Math.sin(Math.PI*t/.16)**2*(.75+.25*Math.sin(t*520))})},options);
const drum=options=>playBuffer('drum',()=>renderBuffer(.9,(t,noise)=>{
  const phase=2*Math.PI*(92*t+3.4*(1-Math.exp(-t*24)));
  return (Math.sin(phase)*Math.exp(-t*6.5)+.45*Math.sin(phase*1.59)*Math.exp(-t*11)+.25*Math.sin(phase*2.3)*Math.exp(-t*16)+noise*.4*Math.exp(-t*110))*.6;
}),options);
// Dây đàn gảy (Karplus-Strong): một nhịp nhiễu chạy vòng qua bộ lọc nên tắt dần giống dây thật.
function pluck(frequency,options){
  playBuffer(`pluck${frequency}`,()=>{
    const period=Math.round(audio.sampleRate/frequency),line=Float32Array.from({length:period},()=>Math.random()*2-1);let k=0;
    for(let n=0;n<2;n++)for(let i=0;i<period;i++)line[i]=(line[i]+line[(i+1)%period])/2;
    return renderBuffer(1.6,t=>{const value=line[k],next=(k+1)%period;line[k]=(value*.5+line[next]*.5)*.9965;k=next;return value*.9*Math.min(1,(1.6-t)*8)});
  },{vary:.002,...options});
}
// Đặt quân: cạnh quân chạm trước, mặt quân úp xuống ngay sau, rồi mặt bàn dội lại. force càng lớn càng dập mạnh.
function place(force,delay=0,rate=1){
  wood({volume:force*.55,delay,rate:rate*1.18});
  wood({volume:force*.8,delay:delay+.009+Math.random()*.006,rate});
  boardThud({volume:force,delay:delay+.009,rate:rate*(1.04-force*.08)});
}
// Dập mạnh làm các quân đứng gần nảy lách cách.
function rattle(force,delay){
  for(let n=0;n<6;n++)wood({volume:force*(.16-n*.02),delay:delay+.05+n*.028+Math.random()*.018,rate:1.25+Math.random()*.5});
}
// Đá va thành ly thủy tinh.
const ice=options=>playBuffer('ice',()=>renderBuffer(.3,(t,noise)=>ring([[2380,.5,26],[3710,.4,34],[5240,.22,48]],t)*.5+noise*.3*Math.exp(-t*900)),{vary:.12,...options});
// Rót trà: tiếng nước cao dần khi ly đầy lên.
const pour=options=>playBuffer('pour',()=>{let y1=0,y2=0;return renderBuffer(1.3,(t,noise)=>{
  const w=2*Math.PI*(700+t*900+Math.sin(t*61)*90)/audio.sampleRate,y=2*.985*Math.cos(w)*y1-.985*.985*y2+noise*.05;y2=y1;y1=y;
  return y*Math.min(1,t*9)*Math.min(1,(1.3-t)*6);
})},options);
const sounds={
  sip:()=>{ice({volume:.6});ice({volume:.45,delay:.07,rate:1.15});ice({volume:.2,delay:.16,rate:.92})},
  refill:()=>{pour({volume:.26});ice({volume:.32,delay:.25});ice({volume:.25,delay:.6,rate:1.1});ice({volume:.3,delay:1.25,rate:1.2})},
  // Tích tắc trong mười giây cuối.
  tick:()=>wood({volume:.3,rate:1.9}),
  tap:()=>wood({volume:.22,rate:1.3}),
  // Nhấc quân khỏi bàn.
  select:()=>{scrape({volume:.4,rate:1.2});wood({volume:.32,delay:.035,rate:1.4})},
  move:(delay=0)=>{scrape({volume:.35,delay:Math.max(0,delay-.09)});place(.95,delay+(delay?0:.05))},
  // Gạt quân bị ăn ra rồi dập quân mình xuống, cả bàn rung.
  capture:(delay=0)=>{
    wood({volume:.8,delay,rate:1.25});wood({volume:.55,delay:delay+.026,rate:1.5});scrape({volume:.6,delay:delay+.02});
    const slam=delay+.15;place(1.5,slam,.88);drum({volume:.4,delay:slam,rate:1.5});rattle(1.3,slam);
  },
  flip:(delay=0)=>{scrape({volume:.45,delay,rate:1.3});wood({volume:.45,delay:delay+.08,rate:1.35});place(1.1,delay+.2,.96);rattle(.5,delay+.2)},
  // Trống dồn ba nhịp, nhịp cuối nặng nhất.
  check:(delay=0)=>{drum({volume:.6,delay:delay+.24,rate:1.15});drum({volume:.75,delay:delay+.4,rate:1.1});drum({volume:1.25,delay:delay+.6,rate:.92});boardThud({volume:.6,delay:delay+.6,rate:.8})},
  undo:()=>{scrape({volume:.6,rate:.85});place(.55,.13,1.08)},
  // Gõ nhẹ hai ngón tay lên bàn.
  hint:()=>{boardThud({volume:.42,rate:1.5});wood({volume:.2});boardThud({volume:.5,rate:1.7,delay:.13});wood({volume:.24,delay:.13,rate:1.1})},
  // Xếp nhanh các quân lên bàn, quân cuối đặt dứt khoát.
  start:()=>{for(let n=0;n<7;n++)place(.35+Math.random()*.25,n*.07+Math.random()*.025,1.05+Math.random()*.2);place(1.1,.6,.95)},
  // Trống dồn nhanh dần rồi bùng lên cùng tiếng đàn.
  win:()=>{
    let at=0;for(let n=0;n<9;n++){drum({volume:.3+n*.07,delay:at,rate:1.25});at+=.17-n*.012}
    drum({volume:1.3,delay:at+.05,rate:.9});place(1.2,at+.05,.85);
    [523,659,784,1047].forEach((f,n)=>pluck(f,{volume:.42,delay:at+.12+n*.09}));
  },
  // Quân cuối dập xuống, rồi ba tiếng trống chậm và nặng.
  lose:()=>{place(1.3,0,.82);[.45,1.05,1.75].forEach((at,n)=>drum({volume:.9+n*.12,delay:at,rate:.85-n*.07}));[330,262,220].forEach((f,n)=>pluck(f,{volume:.36,delay:.45+n*.6}))}
};
function playSound(name,delay=0){if(soundOn&&audio)sounds[name](delay)}
const periodAt=hour=>hour>=5&&hour<10?'morning':hour>=10&&hour<16?'noon':hour>=16&&hour<19?'evening':'night';
let period='';
// Cảnh quán đổi theo giờ thật trên máy người chơi.
function updateScene(){
  const now=periodAt(new Date().getHours());if(now===period)return;
  period=now;document.querySelector('#scene').className=`scene ${period}`;
}
// Trình duyệt chỉ cho phát tiếng sau khi người dùng chạm vào trang.
function unlockAudio(){
  const Context=window.AudioContext||window.webkitAudioContext;
  // Dựng sẵn bộ trộn để tiếng đầu tiên không bị hụt.
  if(!audio&&Context){audio=new Context();getMixer()}
  if(audio&&audio.state!=='running')audio.resume();
}
// Cờ thế: [số nước phải thắng, thế cờ]. Chữ hoa là Đỏ, chữ thường là Đen, số là số ô trống; mỗi hàng cách nhau bằng "/".
// Mọi thế đều đã giải kiểm chứng: Đỏ đi trước, chiếu liên tục và thắng trong đúng số nước ghi.
const PUZZLES=[
  [1,'4ka2H/3Pa4/8e/9/7c1/9/9/8E/1h7/4K4'],
  [1,'3a1a3/3k5/8e/1c7/3C5/4H4/9/9/5c3/3A1K3'],
  [1,'2ek1ar2/9/8e/3P3c1/4C4/9/9/9/1h7/2E1K4'],
  [1,'c2a1ae2/1RP1k4/r2He4/9/9/9/4p4/9/9/3K5'],
  [2,'5ae2/4k4/5P3/9/1H7/9/5rp2/9/9/1R1K5'],
  [2,'4k4/9/e7e/4P4/8C/9/7R1/1r5h1/9/5K3'],
  [2,'2e2ae2/4k4/9/1r7/9/9/4h4/6R2/5R3/5K3'],
  [2,'3k5/R1P1a1h2/4e3e/9/9/9/6r2/5p3/4A4/5K3'],
  [2,'1R1a4H/4k4/4e3e/9/9/7r1/6c2/8E/4p4/5K3'],
  [2,'2eak4/9/4P3H/5P3/6C2/2r6/9/9/9/3K1hE2'],
  [2,'3a1k3/r5HH1/e7e/9/7c1/9/3h5/9/9/3KR1E2'],
  [2,'2e1k4/4a4/1C7/5R1H1/9/3C5/2r6/9/r2cA4/3K5'],
  [2,'3a1a3/4k4/3P2P2/1H7/6r1R/9/7p1/9/1r2A4/4K4'],
  [2,'2Hak1e2/4aR3/9/3C5/6c2/9/9/9/1p1hA4/2E1KA3'],
  [3,'9/H3k1r2/e8/3P5/9/9/7p1/1R7/4A4/4K4'],
  [3,'5he2/4k2P1/9/9/9/5RH2/9/R1rp5/9/3K5'],
  [3,'3aka3/9/1C5re/9/2R6/1R7/1c7/8r/9/3K5'],
  [3,'3a5/3ka4/e8/1h7/1c7/2H6/6C2/9/2c1R4/3AK4'],
  [3,'3a2eH1/4k4/4e4/7H1/9/9/5C3/4E4/2p1r4/3K1A3'],
  [3,'c1e5R/1H3k3/e3r4/3R5/9/r4C3/9/9/2c6/3A1K3'],
  [3,'2e6/3ka4/8h/c3C4/2H1R4/9/4C4/9/4Ar3/3AK4'],
  [3,'2eak1e2/r2Pa4/9/9/6H2/9/7p1/8E/1p1C5/3K1R3'],
  [3,'3ak4/7H1/1R6e/9/1H2C4/9/cc4r2/8E/4A4/3AK4'],
  [3,'2H2ae2/5k2H/1R1P5/9/3c5/3h5/9/4Er3/4K4/4cA3']
];
// puzzle là số thứ tự thế đang giải (0 là không chơi cờ thế); failed là đã đi hết số nước mà chưa thắng.
let puzzle=0,failed=false;
// Thế mỗi ngày (daily.js) dùng số riêng; dailyDay là ngày của thế đang giải, tính theo giờ trên máy người chơi.
const DAILY=1000,DAILY_KEY='co-tuong-moi-ngay';
const today=()=>Math.floor((Date.now()-new Date().getTimezoneOffset()*60000)/864e5);
let dailyDay=today();
const dailyPuzzle=day=>DAILY_PUZZLES[day%DAILY_PUZZLES.length];
const currentPuzzle=()=>puzzle===DAILY?dailyPuzzle(dailyDay):PUZZLES[puzzle-1];
const puzzleName=()=>puzzle!==DAILY?`Cờ thế ${puzzle}`:dailyDay===today()?'Thế hôm nay':`Thế ngày ${new Date(dailyDay*864e5).toLocaleDateString('vi-VN',{day:'numeric',month:'numeric',timeZone:'UTC'})}`;
const puzzleMoves=()=>currentPuzzle()[0],movesLeft=()=>puzzleMoves()-Math.ceil(history.length/2);
// Đồng hồ cờ: clockLimit là số phút mỗi bên (0 là không dùng), clock là số mili giây còn lại.
let clockLimit=0,clock={r:0,b:0},clockAt=0,clockTimer=0,timedOut=false;
const boardEl=document.querySelector('#board'),historyEl=document.querySelector('#history');
let board,turn='r',human='r',selected=null,legal=[],lastMove=null,history=[],snapshots=[],busy=false,ended=false,hintMove=null,gameId=0,level=2,style='balanced',duo=false;
// duo: hai người chơi chung một máy; human khi đó chỉ là bên ngồi phía dưới màn hình.
// online: bàn đang chơi qua mạng (xem online.js), null là chơi trên máy này.
let online=null;
// review: đang xem lại ván đã xong (xem review.js), null là không.
let review=null;
const playerTurn=()=>online?online.state?.you===turn&&online.state.players.r!=='empty'&&online.state.players.b!=='empty':duo||turn===human,sideName=s=>s==='r'?'Quân Đỏ':'Quân Đen';
function start(){
  review=null;thinkingHard=false;gameId++;style=Object.keys(styleNames)[Math.floor(Math.random()*3)];
  ({board,hidden}=openingBoard());
  if(puzzle)board=currentPuzzle()[1].split('/').map(row=>[...row].flatMap(x=>x>'0'&&x<='9'?Array(Number(x)).fill(null):[(x<'a'?'r':'b')+x.toLowerCase()]));
  turn='r';selected=null;legal=[];lastMove=null;history=[];snapshots=[];busy=false;ended=false;hintMove=null;revealed={r:[],b:[]};captured=[];
  timedOut=failed=false;clock={r:clockLimit*60000,b:clockLimit*60000};clockAt=performance.now();
  render();updateStatus();recorded=0;saveGame();if(!playerTurn())scheduleAi(250);
}
const $=s=>document.querySelector(s);
// Mức Dễ: chỉ rõ nước máy vừa đi bằng quân trượt, mũi tên và dòng mô tả.
function showsMachineMove(){return !duo&&!online&&!review&&(puzzle>0||level===1)&&lastMove!==null&&turn===human}
function drawArrow(m,flipped){
  const point=([r,c])=>[(flipped?8-c:c)*10,(flipped?9-r:r)*10],[x1,y1]=point(m.from),[x2,y2]=point(m.to);
  const length=Math.hypot(x2-x1,y2-y1),ux=(x2-x1)/length,uy=(y2-y1)/length;
  // Dừng ở mép quân để không che chữ.
  const ex=x2-ux*4.7,ey=y2-uy*4.7,bx=ex-ux*1.7,by=ey-uy*1.7;
  boardEl.insertAdjacentHTML('beforeend',`<svg class="move-arrow" viewBox="0 0 80 90" preserveAspectRatio="none" aria-hidden="true"><circle cx="${x1}" cy="${y1}" r=".8"/><line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}"/><path d="M${ex} ${ey}L${bx-uy} ${by+ux}L${bx+uy} ${by-ux}Z"/></svg>`);
}
function slideLastMove(){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const cells=boardEl.querySelectorAll('.cell'),cellAt=([r,c])=>cells[r*9+c];
  const from=cellAt(lastMove.from).getBoundingClientRect(),target=cellAt(lastMove.to),to=target.getBoundingClientRect();
  target.style.zIndex=4;
  target.querySelector('.piece').animate([{translate:`${from.left-to.left}px ${from.top-to.top}px`},{translate:'0 0'}],{duration:450,easing:'ease-in-out'});
}
function describeMachineMove(){
  const {type,flipped,capture}=lastMove;
  return `Máy vừa đi ${flipped?'quân úp, lật ra ':''}${spokenNames[type]}${capture?`, ăn ${capture[1]==='?'?'quân úp':spokenNames[capture[1]]}`:''}.`;
}
// Lưới vẽ bằng SVG cùng hệ tọa độ với quân: đường dọc bên trong ngắt ở sông, hai biên chạy suốt.
const GRID=(()=>{
  let straight='';
  for(let r=0;r<10;r++)straight+=`M0 ${r*10}H80`;
  for(let c=0;c<9;c++)straight+=c===0||c===8?`M${c*10} 0V90`:`M${c*10} 0V40M${c*10} 50V90`;
  return `<svg class="grid" viewBox="0 0 80 90" preserveAspectRatio="none" aria-hidden="true"><path d="${straight}"/><path d="M30 0L50 20M50 0L30 20M30 70L50 90M50 70L30 90"/></svg>`;
})();
function render(){
  updateScene();
  boardEl.innerHTML=GRID+'<div class="river">楚　河　　　　漢　界</div>';
  const flipped=human==='b',has=(m,r,c)=>m&&[m.from,m.to].some(a=>a[0]===r&&a[1]===c);
  const checked=check(board,turn)?piece('k',turn):null;
  for(let r=0;r<10;r++) for(let c=0;c<9;c++) {
    const el=document.createElement('div');
    // Cầm quân Đen thì xoay bàn để quân mình luôn ở phía dưới.
    el.className='cell'; el.style.left=`${(flipped?8-c:c)*12.5}%`; el.style.top=`${(flipped?9-r:r)*100/9}%`;
    el.setAttribute('role','gridcell');
    const p=board[r][c];
    if(p){const q=document.createElement('span');q.className='piece '+(side(p)==='r'?'red':'')+(p[1]==='?'?' dark':'');const glyph=p[1]==='?'?'':names[side(p)][p[1]];if(duo&&glyph&&side(p)!==human){
      // Chỉ quay chữ, không quay cả quân, để bóng đổ của mọi quân vẫn cùng một hướng.
      const turned=document.createElement('span');turned.className='turned';turned.textContent=glyph;q.append(turned);
    }else q.textContent=glyph;if(p[1]==='?')q.setAttribute('aria-label',side(p)==='r'?'Quân Đỏ úp':'Quân Đen úp');el.append(q)}
    if(selected&&selected[0]===r&&selected[1]===c)el.classList.add('selected');
    if(legal.some(m=>m.to[0]===r&&m.to[1]===c)){el.classList.add('legal');if(p)el.classList.add('capture')}
    if(has(lastMove,r,c))el.classList.add('last');
    if(has(hintMove,r,c))el.classList.add('hinted');
    if(p&&p===checked)el.classList.add('checked');
    el.onclick=()=>click(r,c);boardEl.append(el);
  }
  if(showsMachineMove()&&!hintMove)drawArrow(lastMove,flipped);
  if(review?.arrow)drawArrow(review.arrow,flipped);
  for(const [id,s] of [['#human-avatar',human],['#machine-avatar',human==='r'?'b':'r']]){$(id).textContent=names[s].k;$(id).classList.toggle('red',s==='r')}
  $('.app').classList.toggle('duo',duo);$('.app').classList.toggle('online',Boolean(online));$('.app').classList.toggle('review',Boolean(review));
  for(const id of ['#standard-mode','#hidden-mode'])$(id).disabled=Boolean(online);
  $('#machine-level').textContent=duo?'':{1:'Dễ',2:'Vừa',3:'Khó'}[level];$('#machine-level').className=`level level-${level}`;
  // Chế độ hai người thì updateStatus ghi lượt đi của người ngồi đối diện vào đây.
  $('#new-label').textContent=puzzle?'Làm lại':'Ván mới';
  $('.app').classList.toggle('puzzle',puzzle>0);renderPuzzles();
  if(puzzle){
    $('#machine-name').textContent=`${puzzleName()} · `;$('#machine-level').textContent=`${puzzleMoves()} nước`;$('#machine-level').className=`level level-${puzzleMoves()}`;
    $('#machine-side').textContent=`Đỏ đi trước, thắng trong ${puzzleMoves()} nước`;
  }else if(!duo&&!online){$('#machine-name').textContent='Máy · ';$('#machine-side').textContent=`${sideName(human==='r'?'b':'r')} · ${styleNames[style]}`}
  for(const [id,s] of [['#red-side','r'],['#black-side','b']]){$(id).classList.toggle('active',human===s);$(id).setAttribute('aria-pressed',human===s)}
  for(const [id,s] of [['#standard-mode','standard'],['#hidden-mode','hidden']]){$(id).classList.toggle('active',mode===s);$(id).setAttribute('aria-pressed',mode===s)}
  for(const [id,value] of [['#solo-mode','solo'],['#duo-mode','duo'],['#puzzle-mode','puzzle'],['#online-mode','online']]){$(id).classList.toggle('active',opponent()===value);$(id).setAttribute('aria-pressed',opponent()===value)}
  renderCaptured();
  $('#move-count').textContent=`${history.length} nước`;
  const current=review?review.index-1:history.length-1;
  const cell=i=>`<span data-ply="${i+1}" class="${i===current?'active-move':''}">${history[i]||''}</span>`;
  historyEl.innerHTML=history.length
    ? history.map((_,i)=>i%2===0?`<div class="move-row"><span>${i/2+1}.</span>${cell(i)}${cell(i+1)}</div>`:'').join('')
    : '<div class="empty">Chưa có nước đi nào.</div>';
  historyEl.scrollTop=historyEl.scrollHeight;
  if(review)historyEl.scrollTop=Math.max(0,Math.floor(current/2)-1)*33;
}
// Quân đã ăn hiện thành quân thu nhỏ, cùng loại thì gộp lại kèm số lượng, quân mạnh xếp trước.
// Cờ úp: quân úp mình ăn được thì biết mặt nên hiện tối màu; quân úp bị máy ăn thì để úp, xếp cuối, không lộ loại.
// Hai người chung màn hình thì mọi quân úp bị ăn đều giữ kín, vì bên kia cũng nhìn thấy.
function renderCaptured(){
  for(const [id,s] of [['#captured-human',human==='r'?'b':'r'],['#captured-machine',human]]){
    const counts={};
    for(const x of captured)if(x.side===s){const k=!x.dark?x.type:duo||s===human||x.type==='?'?'?':x.type+'*';counts[k]=(counts[k]||0)+1}
    const groups=[...'rcheap'].flatMap(t=>[t,t+'*']).concat('?').filter(k=>counts[k]);
    $(id).innerHTML=groups.map(k=>{
      const unknown=k==='?',known=k[1]==='*',label=unknown?'Quân úp':spokenNames[k[0]]+(known?' (ăn khi còn úp)':'');
      return `<span class="piece ${s==='r'?'red':''} ${unknown?'dark':known?'was-dark':''}" style="--n:${groups.length}" role="img" aria-label="${label}, ${counts[k]} quân">${unknown?'':names[s][k[0]]}${counts[k]>1?`<b>${counts[k]}</b>`:''}</span>`;
    }).join('');
  }
}
function click(r,c){if(busy||ended||!playerTurn())return;if(selected&&legal.some(m=>m.to[0]===r&&m.to[1]===c)){play(legal.find(m=>m.to[0]===r&&m.to[1]===c));return}if(side(board[r][c])===turn){playSound('select');selected=[r,c];legal=moves(board,turn).filter(m=>m.from[0]===r&&m.from[1]===c)}else{selected=null;legal=[]}hintMove=null;render()}
function play(m){
  // Chơi online thì máy chủ mới là nơi thực hiện nước đi.
  if(online){sendOnline({type:'move',from:m.from,to:m.to});selected=null;legal=[];render();return}
  // Tính nốt giờ của bên đang đi; hết giờ đúng lúc này thì nước đi không còn hiệu lực.
  tickClock();if(!m||ended)return;
  snapshots.push({board:board.map(x=>x.slice()),hidden:hidden.map(x=>x.slice()),revealed:{r:revealed.r.slice(),b:revealed.b.slice()},captured:captured.slice(),turn,history:history.slice(),lastMove,clock:{...clock}});
  const [r,c]=m.from,[y,x]=m.to,p=board[r][c],target=board[y][x],type=p[1]==='?'?hidden[r][c]:p[1];
  if(target){const dark=target[1]==='?';captured.push({side:target[0],type:dark?hidden[y][x]:target[1],dark})}
  if(p[1]==='?')revealed[p[0]].push(type);
  history.push(notation(m,p,type));
  board[y][x]=p[0]+type;board[r][c]=null;hidden[r][c]=hidden[y][x]=null;
  lastMove={...m,type,flipped:p[1]==='?'};turn=turn==='r'?'b':'r';selected=null;legal=[];hintMove=null;ended=isOver();
  render();updateStatus();if(showsMachineMove())slideLastMove();
  // Mức Dễ có quân trượt nên tiếng chạm bàn chờ đến lúc quân tới nơi.
  const landing=showsMachineMove()?.4:0;
  playSound(target?'capture':p[1]==='?'?'flip':'move',landing);
  if(!ended&&check(board,turn))playSound('check',landing);
  if(ended)recordGame();
  saveGame();
  if(ended)scheduleResult();
  else if(!playerTurn())scheduleAi(180);
}
// Hết nước đi là xong ván; cờ thế còn xong khi Đỏ đã dùng hết số nước mà chưa thắng.
function isOver(){
  const stuck=moves(board,turn).length===0;
  failed=puzzle>0&&!stuck&&turn==='b'&&movesLeft()<=0;
  return stuck||failed;
}
const playerLost=()=>failed||turn===human;
// Tìm nước Đỏ chiếu liên tục để thắng trong tối đa n nước; không có thì trả về null.
function mateIn(b,n){
  for(const m of moves(b,'r')){
    const next=apply(b,m);if(!check(next,'b'))continue;
    const replies=moves(next,'b');
    if(!replies.length||(n>1&&replies.every(r=>mateIn(apply(next,r),n-1))))return m;
  }
  return null;
}
// Đen trong cờ thế: có nước thoát thì đi nước thoát, không thì kéo dài được lâu nhất.
function defend(){
  const left=movesLeft(),options=shuffle(moves(board,'b')).map(move=>{
    const next=apply(board,move);let length=1;while(length<=left&&!mateIn(next,length))length++;
    return{move,length};
  });
  const longest=Math.max(...options.map(x=>x.length)),best=options.filter(x=>x.length===longest).map(x=>x.move);
  if(longest<=left)return best[0];
  const strong=bestMove('b',3);
  return best.find(m=>String([m.from,m.to])===String([strong.from,strong.to]))||best[0];
}
// Giờ chỉ chạy sau nước đầu tiên của ván và dừng khi trang bị ẩn (có cuộc gọi, chuyển ứng dụng).
function tickClock(){
  const now=performance.now(),elapsed=now-clockAt;clockAt=now;
  if(!clockLimit||ended||!history.length||document.hidden)return;
  const before=clock[turn],left=clock[turn]=Math.max(0,before-elapsed);
  if(left&&left<=10000&&Math.ceil(left/1000)!==Math.ceil(before/1000)&&playerTurn())playSound('tick');
  renderClock();
  // Online thì máy chủ quyết định hết giờ, ở đây chỉ đếm để hiển thị.
  if(online)return;
  if(!left){timedOut=ended=true;selected=null;legal=[];hintMove=null;render();updateStatus();recordGame();saveGame();scheduleResult()}
}
function renderClock(){
  $('.app').classList.toggle('timed',clockLimit>0);
  for(const [id,s] of [['#human-clock',human],['#machine-clock',human==='r'?'b':'r']]){
    const seconds=Math.ceil(clock[s]/1000),el=$(id);
    el.textContent=clockLimit?`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`:'';
    el.classList.toggle('running',s===turn&&!ended&&history.length>0);el.classList.toggle('low',seconds<=30);
  }
}
// Lý do thua của bên đang tới lượt.
const lossReason=()=>failed?`chưa thắng được sau ${puzzleMoves()} nước`:timedOut?'hết giờ':check(board,turn)?'bị chiếu bí':'hết nước đi';
// Dữ liệu lưu ngay trong trình duyệt của người chơi; bị chặn hoặc hết chỗ thì vẫn chơi được, chỉ là không lưu.
const SAVE_KEY='co-tuong-van',GAMES_KEY='co-tuong-thanh-tich',MAX_GAMES=1000;
let recorded=0;
function readStore(key){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
function writeStore(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{/* Không lưu được thì bỏ qua. */}}
const packGrid=(grid,empty)=>grid.map(row=>row.map(p=>p||empty).join('')).join('');
const unpackGrid=(text,size)=>Array.from({length:10},(_,r)=>Array.from({length:9},(_,c)=>{const p=text.substr((r*9+c)*size,size);return p[0]==='.'?null:p}));
// Lịch sử, quân đã lật và quân đã ăn chỉ dài thêm sau mỗi nước, nên mỗi bước cũ chỉ cần nhớ độ dài.
function packStep(s){return{b:packGrid(s.board,'..'),h:packGrid(s.hidden,'.'),t:s.turn,m:s.lastMove,k:s.clock,n:[s.history.length,s.captured.length,s.revealed.r.length,s.revealed.b.length]}}
function saveGame(){
  // Ván online nằm trên máy chủ; giữ nguyên ván đang dở trên máy này.
  // Đang xem lại thì bàn cờ là một thế cũ, còn ván thật đã lưu từ lúc xong.
  if(online||review)return;
  writeStore(SAVE_KEY,{v:1,mode,human,duo,puzzle,dailyDay,level,style,clockLimit,timedOut,recorded,history,captured,revealed,
    now:packStep({board,hidden,turn,lastMove,clock,history,captured,revealed}),steps:snapshots.map(packStep)});
}
// Dữ liệu có thể hỏng hoặc bị sửa tay, nên kiểm tra kỹ trước khi dùng; sai thì mở ván mới.
function validSave(d){
  const types=list=>Array.isArray(list)&&list.every(t=>typeof t==='string'&&/^[rcheap]$/.test(t));
  const square=a=>Array.isArray(a)&&a.length===2&&a.every(Number.isInteger)&&inside(...a);
  const step=s=>/^(\.\.|[rb][kaehrcp?]){90}$/.test(s.b)&&/^[.aehrcp]{90}$/.test(s.h)&&/^[rb]$/.test(s.t)&&s.b.includes('rk')&&s.b.includes('bk')
    &&(s.m===null||(square(s.m.from)&&square(s.m.to)&&/^[kaehrcp]$/.test(s.m.type)))&&Number.isFinite(s.k.r)&&Number.isFinite(s.k.b)
    &&s.n.length===4&&s.n.every(Number.isInteger);
  return d?.v===1&&['standard','hidden'].includes(d.mode)&&['r','b'].includes(d.human)&&[1,2,3].includes(d.level)&&d.style in styleNames&&[0,5,10,15].includes(d.clockLimit)
    &&(d.puzzle===undefined||(Number.isInteger(d.puzzle)&&d.puzzle>=0&&d.puzzle<=PUZZLES.length)||(d.puzzle===DAILY&&Number.isInteger(d.dailyDay)&&d.dailyDay>=0))
    &&Array.isArray(d.history)&&d.history.every(x=>typeof x==='string'&&!/[<&]/.test(x))&&types(d.revealed.r)&&types(d.revealed.b)
    &&Array.isArray(d.captured)&&d.captured.every(x=>/^[rb]$/.test(x.side)&&/^[rcheap]$/.test(x.type))&&d.steps.length===d.history.length&&[d.now,...d.steps].every(step);
}
function restoreGame(){
  const d=readStore(SAVE_KEY);
  try{if(!validSave(d))return false}catch{return false}
  const unpack=s=>({board:unpackGrid(s.b,2),hidden:unpackGrid(s.h,1),turn:s.t,lastMove:s.m,clock:s.k,history:d.history.slice(0,s.n[0]),captured:d.captured.slice(0,s.n[1]),revealed:{r:d.revealed.r.slice(0,s.n[2]),b:d.revealed.b.slice(0,s.n[3])}});
  ({mode,human,style}=d);duo=d.duo===true;puzzle=d.puzzle||0;review=null;if(puzzle===DAILY)dailyDay=d.dailyDay;timedOut=d.timedOut===true;recorded=Number(d.recorded)||0;
  ({board,hidden,turn,lastMove,clock,history,captured,revealed}=unpack(d.now));snapshots=d.steps.map(unpack);
  gameId++;setLevel(d.level);setClock(d.clockLimit);clockAt=performance.now();
  ended=isOver()||timedOut;
  render();updateStatus();if(!ended&&!playerTurn())scheduleAi(250);
  return true;
}
// Sổ thành tích: mỗi ván xong là một dòng, bảng thắng thua tính lại từ đó. winner là bên thắng.
function readGames(){
  const list=readStore(GAMES_KEY);
  return Array.isArray(list)?list.filter(g=>g&&Number.isFinite(g.id)&&['standard','hidden'].includes(g.mode)&&[0,1,2,3].includes(g.level)&&['w','l','r','b'].includes(g.result)&&Number.isInteger(g.moves)):[];
}
function recordGame(){
  // Cờ thế có sổ riêng, không tính vào thắng thua với máy.
  if(puzzle===DAILY){
    // Chỉ giải đúng trong ngày mới được tính vào chuỗi.
    if(!playerLost()&&dailyDay===today())writeStore(DAILY_KEY,[...new Set([...solvedDays(),dailyDay])].slice(-400));
    renderPuzzles();return;
  }
  if(puzzle){if(!playerLost())writeStore(PUZZLE_KEY,[...new Set([...solvedPuzzles(),puzzle])]);renderPuzzles();return}
  const winner=turn==='r'?'b':'r';recorded=Date.now();
  writeStore(GAMES_KEY,[...readGames(),{id:recorded,mode,level:duo?0:level,result:duo?winner:winner===human?'w':'l',moves:history.length}].slice(-MAX_GAMES));
}
function openStats(){
  const games=readGames(),solo=games.filter(g=>g.level),levels={1:'Dễ',2:'Vừa',3:'Khó'},modes={standard:'Cờ tướng',hidden:'Cờ úp'};
  const count=(m,l,result)=>solo.filter(g=>g.mode===m&&g.level===l&&g.result===result).length;
  let streak=0,best=0;for(const g of solo){streak=g.result==='w'?streak+1:0;best=Math.max(best,streak)}
  const wins=solo.filter(g=>g.result==='w').length;
  $('#stats-summary').textContent=solo.length?`Thắng ${wins}/${solo.length} ván với máy · Chuỗi thắng ${streak}, dài nhất ${best}`:'Chưa có ván nào với máy.';
  $('#stats-table').innerHTML='<tr><th></th><th>Cờ tướng</th><th>Cờ úp</th></tr>'+[1,2,3].map(l=>`<tr><th class="level-${l}">${levels[l]}</th>${['standard','hidden'].map(m=>`<td><b>${count(m,l,'w')}</b> thắng · ${count(m,l,'l')} thua</td>`).join('')}</tr>`).join('');
  const results={w:'Thắng',l:'Thua',r:'Đỏ thắng',b:'Đen thắng'};
  $('#stats-recent').innerHTML=games.slice(-20).reverse().map(g=>`<div class="game-row"><span>${new Date(g.id).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit'})}</span><span>${modes[g.mode]} · ${g.level?levels[g.level]:'2 người'}</span><span>${g.moves} nước</span><b class="${g.result}">${results[g.result]}</b></div>`).join('')||'<div class="empty">Chơi xong một ván là có ở đây.</div>';
  $('#stats-clear').disabled=!games.length;
  if(!$('#stats').open){togglePanel(false);$('#stats').showModal()}
}
// Chờ một nhịp để người chơi kịp thấy nước cuối rồi mới hiện bảng kết quả.
function scheduleResult(){const id=gameId;setTimeout(()=>{if(id===gameId&&ended)openResult()},900)}
function openResult(){
  const lost=!duo&&playerLost(),winner=turn==='r'?'b':'r',reason=lossReason();
  $('#result').classList.toggle('lost',lost);
  $('#result-piece').textContent=names[winner].k;$('#result-piece').classList.toggle('red',winner==='r');
  $('#result-title').textContent=duo?`${sideName(winner)} thắng!`:lost?'Bạn đã thua!':'Bạn đã thắng!';
  $('#result-reason').textContent=`${duo?sideName(turn):lost?'Bạn':'Máy'} ${reason}${failed?'':` sau ${history.length} nước`}.`;
  if(puzzle){
    if(failed){$('#result-piece').textContent=names.b.k;$('#result-piece').classList.remove('red')}
    $('#result-title').textContent=lost?'Chưa giải được':'Giải được rồi!';
    if(!lost)$('#result-reason').textContent=`${puzzleName()}: chiếu bí sau ${Math.ceil(history.length/2)} nước. ${puzzle===DAILY?`Chuỗi ${dailyStreak()} ngày, mai có thế mới.`:`Đã giải ${solvedPuzzles().length}/${PUZZLES.length} thế.`}`;
  }
  $('#result-new').textContent=!puzzle?'Chơi ván mới':lost?'Thử lại':puzzle===DAILY?'Chơi thế khác':'Thế tiếp theo';
  $('#result-review').hidden=puzzle>0;
  togglePanel(false);$('#result').showModal();playSound(lost?'lose':'win');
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
  let choices=[roots[0]],changes=0;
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
      if(d>1&&choices[0]!==roots[0])changes++;
      if(best>=MATE)break;
      roots.splice(roots.indexOf(choices[0]),1);roots.unshift(choices[0]);
    }
  }catch(e){if(e!==TIMEOUT)throw e}
  if(varied)difficulty={legal:ms.length,close:choices.length,changes,captures:ms.filter(m=>m.capture).length};
  return choices[varied?Math.floor(Math.random()*choices.length):0].move;
}
// Độ khó của thế cờ máy vừa tính: số nước đi được, số nước ngang điểm, số lần đổi ý khi nhìn sâu hơn, số nước ăn quân.
let difficulty=null,thinkingHard=false;
// Máy chờ như người thật (mili giây): nước hiển nhiên đi nhanh, thế rối thì nghĩ lâu.
function thinkTime(m){
  const vary=(low,high)=>(low+Math.random()*(high-low))*1000;
  if(puzzle)return vary(.5,1.1);
  const {legal:count,close,changes,captures}=difficulty,checked=check(board,turn);
  const recapture=m.capture&&lastMove?.capture&&String(m.to)===String(lastMove.to);
  let time;
  if(count===1)time=vary(.4,.9);
  else if(recapture)time=vary(.7,1.5);
  else if(history.length<6)time=vary(.8,2);
  else{
    const hard=.3*Math.min(close-1,3)/3+.35*Math.min(changes,2)/2+.15*Math.min(captures,4)/4+(checked?.2:0);
    time=(1.2+hard*6)*vary(.75,1.3)*{1:.8,2:1,3:1.2}[level];
    // Thỉnh thoảng gặp thế khó thì ngồi nghĩ rất lâu.
    if(hard>.45&&Math.random()<.2)time+=vary(2,4);
  }
  // Có đồng hồ thì chia giờ còn lại cho khoảng 25 nước nữa, sắp hết giờ thì đi nhanh.
  return clockLimit?Math.min(time,Math.max(250,clock[turn]/25)):time;
}
function scheduleAi(delay){const id=gameId;setTimeout(()=>{if(id===gameId&&!ended)aiMove()},delay)}
function aiMove(){if(ended||busy||playerTurn())return;const id=gameId;busy=true;updateStatus();setTimeout(()=>{
  if(id!==gameId)return;
  const began=performance.now(),m=puzzle?defend():bestMove(turn,level+1,true),total=thinkTime(m);
  thinkingHard=total>4500;if(thinkingHard)updateStatus();
  // Thời gian tính thật cũng nằm trong thời gian chờ.
  setTimeout(()=>{
    if(id!==gameId)return;
    busy=thinkingHard=false;if(!ended)play(m);updateStatus();
  },Math.max(0,total-(performance.now()-began)));
},40)}
// Theo luật cờ tướng, bên hết nước đi là thua, kể cả khi không bị chiếu; hết giờ cũng thua.
function showResult(){
  const lost=playerLost(),reason=lossReason();
  $('#status').textContent=puzzle?(lost?'Chưa giải được':'Giải được rồi!'):lost?'Bạn đã thua!':'Bạn đã thắng!';
  const summary=failed?`Hết ${puzzleMoves()} nước mà chưa thắng`:`${lost?'Bạn':'Máy'} ${reason}`;
  $('#status-sub').textContent=`${summary}. ${puzzle?'Bấm Làm lại để thử lại':'Bấm Ván mới để chơi tiếp'}.`;
  $('#machine-turn').textContent='';
}
// Mỗi người đọc thông báo ở phía mình; dòng của người ngồi đối diện được quay ngược bằng CSS.
function updateDuoStatus(){
  const checked=check(board,turn);
  $('#machine-turn').textContent='';
  for(const [title,sub,s] of [['#status','#status-sub',human],['#machine-name','#machine-side',human==='r'?'b':'r']]){
    const mine=s===turn;
    $(title).textContent=ended?(mine?'Bạn đã thua!':'Bạn đã thắng!'):mine?(checked?'Bạn đang bị chiếu!':'Lượt của bạn'):'Chờ đối thủ đi';
    $(sub).textContent=sideName(s)+(ended?` · ${mine?'Bạn':'Đối thủ'} ${lossReason()}`:mine?(checked?' · Hãy cứu Tướng':''):checked?' · Đang chiếu Tướng':'');
  }
}
function updateStatus(){
  const humanTurn=turn===human;
  renderClock();
  if(review){updateReviewStatus();return}
  // Ván đã xong thì gợi ý không còn dùng, nhường chỗ cho xem lại ván.
  const replay=ended&&!puzzle&&!online&&history.length>0;
  $('#hint-label').textContent=replay?'Xem lại':'Gợi ý';
  // Cầm quân Đen mà mới có nước của máy thì chưa có gì để đi lại.
  $('#undo').disabled=busy||snapshots.length<(!duo&&human==='b'?2:1);
  $('#hint').disabled=!replay&&(busy||ended||!playerTurn());
  $('#human-player').classList.toggle('active',humanTurn&&!ended);
  $('#machine-player').classList.toggle('active',!humanTurn&&!ended);
  if(online){updateOnlineStatus();return}
  if(duo){updateDuoStatus();return}
  if(ended){showResult();return}
  const checkNow=check(board,turn);
  $('#machine-turn').textContent=humanTurn?'':'Đang nghĩ…';
  $('#status').textContent=humanTurn?(checkNow?'Bạn đang bị chiếu!':'Lượt của bạn'):'Chờ máy đi';
  $('#status-sub').textContent=humanTurn?(showsMachineMove()?describeMachineMove():checkNow?'Hãy cứu Tướng.':mode==='hidden'&&history.length<2?'Quân úp đi theo vị trí đang đứng.':'Chạm quân, rồi chạm điểm đến.'):(checkNow?'Máy đang bị chiếu.':thinkingHard?'Thế này khó, máy đang nghĩ kỹ.':'Máy đang tính nước đi.');
  if(puzzle&&humanTurn)$('#status-sub').textContent=`${history.length?describeMachineMove()+' ':'Chiếu bí tướng Đen. '}Còn ${movesLeft()} nước.`;
}
function confirmRestart(){return ended||puzzle>0||history.length<2||confirm('Bỏ ván đang chơi và bắt đầu ván mới?')}
// Trên điện thoại, phần tùy chọn là bảng trượt lên để màn hình chơi không phải cuộn.
function togglePanel(open){
  $('#panel').classList.toggle('open',open);$('#backdrop').classList.toggle('open',open);
  $('#open-panel').setAttribute('aria-expanded',open);
}
function chooseSide(s){if(human===s||!confirmRestart())return;human=s;togglePanel(false);start()}
function chooseMode(value){if(mode===value||!confirmRestart())return;puzzle=0;mode=value;togglePanel(false);start()}
const opponent=()=>online?'online':puzzle?'puzzle':duo?'duo':'solo';
function chooseOpponent(value){
  if(value==='online'){showOnlineBox();return}
  if(online&&!askLeaveOnline())return;
  if(opponent()===value||!confirmRestart())return;
  if(value==='puzzle'){
    // Mở thế hôm nay nếu chưa giải; để bảng mở để người chơi chọn thế khác nếu muốn.
    choosePuzzle(solvedDays().includes(today())?firstUnsolved():DAILY);return;
  }
  puzzle=0;duo=value==='duo';togglePanel(false);start();
}
// Cờ thế luôn là cờ tướng, người chơi cầm Đỏ và đi trước.
function choosePuzzle(n){puzzle=n;if(n===DAILY)dailyDay=today();duo=false;mode='standard';human='r';start()}
const PUZZLE_KEY='co-tuong-co-the';
function solvedPuzzles(){const list=readStore(PUZZLE_KEY);return Array.isArray(list)?list.filter(n=>Number.isInteger(n)&&n>0&&n<=PUZZLES.length):[]}
const firstUnsolved=()=>{const solved=solvedPuzzles();return PUZZLES.findIndex((_,i)=>!solved.includes(i+1))+1||1};
function solvedDays(){const list=readStore(DAILY_KEY);return Array.isArray(list)?list.filter(n=>Number.isInteger(n)&&n>0):[]}
// Số ngày giải liên tiếp tính tới hôm nay; hôm nay chưa giải thì chuỗi tới hôm qua vẫn còn.
function dailyStreak(){
  const days=new Set(solvedDays());let day=today(),count=0;if(!days.has(day))day--;
  while(days.has(day)){count++;day--}
  return count;
}
function renderPuzzles(){
  if(!puzzle)return;
  const done=solvedDays().includes(today()),streak=dailyStreak();
  $('#daily').classList.toggle('active',puzzle===DAILY);$('#daily').classList.toggle('solved',done);
  $('#daily').textContent=`Thế hôm nay · ${dailyPuzzle(today())[0]} nước${done?' · đã giải':''}${streak?` · chuỗi ${streak} ngày`:''}`;
  const solved=solvedPuzzles();
  $('#puzzle-count').textContent=`đã giải ${solved.length}/${PUZZLES.length}`;
  $('#puzzle-list').innerHTML=PUZZLES.map(([n],i)=>`<button data-puzzle="${i+1}" class="level-${n} ${i+1===puzzle?'active':''} ${solved.includes(i+1)?'solved':''}" aria-label="Cờ thế ${i+1}, thắng trong ${n} nước${solved.includes(i+1)?', đã giải':''}">${i+1}</button>`).join('');
}
function undo(){
  if(busy||!snapshots.length)return;
  // Lùi đến lượt gần nhất của người chơi; hai người thì lùi đúng một nước.
  do{const s=snapshots.pop();board=s.board;turn=s.turn;history=s.history;lastMove=s.lastMove;hidden=s.hidden;revealed=s.revealed;captured=s.captured;clock=s.clock}while(!playerTurn()&&snapshots.length);
  // Xáo lại các quân còn úp để không thể đi lại nhằm xem trước mặt quân.
  if(mode==='hidden'){const pools={r:[],b:[]};board.forEach((row,r)=>row.forEach((p,c)=>{if(p?.[1]==='?')pools[p[0]].push(hidden[r][c])}));dealHidden(board,hidden,pools)}
  // Đi lại sau khi ván đã kết thúc thì ván đó chưa tính vào thành tích.
  if(recorded){writeStore(GAMES_KEY,readGames().filter(g=>g.id!==recorded));recorded=0}
  gameId++;ended=timedOut=failed=false;clockAt=performance.now();selected=null;legal=[];hintMove=null;render();updateStatus();saveGame();
  if(!playerTurn())scheduleAi(180);
}
function showHint(){
  if(!playerTurn()||busy||ended)return;
  selected=null;legal=[];
  const winning=puzzle?mateIn(board,movesLeft()):null;hintMove=winning||bestMove(turn,puzzle?3:level+1);render();
  const [title,sub]=turn===human?['#status','#status-sub']:['#machine-name','#machine-side'];
  $(title).textContent='Gợi ý nước đi';$(sub).textContent=puzzle&&!winning?'Hết cách thắng đúng số nước, thử Đi lại.':'Đi theo hai ô viền xanh trên bàn cờ.';
}
const levelButtons=document.querySelectorAll('[data-level]');
function setLevel(value){level=value;levelButtons.forEach(el=>{const on=Number(el.dataset.level)===value;el.classList.toggle('active',on);el.setAttribute('aria-pressed',on)})}
levelButtons.forEach(el=>{el.onclick=()=>{setLevel(Number(el.dataset.level));render();updateStatus();saveGame()}});
// Đổi giờ thì bắt đầu ván mới để hai bên có thời gian bằng nhau.
const clockButtons=document.querySelectorAll('[data-clock]');
function showClockChoice(){clockButtons.forEach(el=>{el.disabled=Boolean(online);const on=Number(el.dataset.clock)===clockLimit;el.classList.toggle('active',on);el.setAttribute('aria-pressed',on)})}
clockButtons.forEach(el=>{el.onclick=()=>{
  const value=Number(el.dataset.clock);if(value===clockLimit||!confirmRestart())return;
  setClock(value);togglePanel(false);start();
}});
function setClock(value){
  clockLimit=value;clearInterval(clockTimer);if(clockLimit)clockTimer=setInterval(tickClock,200);
  showClockChoice();
}
$('#new-game').onclick=()=>{if(confirmRestart())start()};
$('#red-side').onclick=()=>chooseSide('r');
$('#black-side').onclick=()=>chooseSide('b');
$('#solo-mode').onclick=()=>chooseOpponent('solo');
$('#duo-mode').onclick=()=>chooseOpponent('duo');
$('#puzzle-mode').onclick=()=>chooseOpponent('puzzle');
$('#online-mode').onclick=()=>chooseOpponent('online');
$('#puzzle-list').onclick=e=>{const button=e.target.closest('[data-puzzle]');if(button){choosePuzzle(Number(button.dataset.puzzle));togglePanel(false)}};
$('#daily').onclick=()=>{choosePuzzle(DAILY);togglePanel(false)};
$('#standard-mode').onclick=()=>chooseMode('standard');
$('#hidden-mode').onclick=()=>chooseMode('hidden');
$('#open-panel').onclick=()=>togglePanel(true);
$('#close-panel').onclick=$('#backdrop').onclick=()=>togglePanel(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape')togglePanel(false)});
$('#undo').onclick=undo;
function setSound(on){
  soundOn=on;try{localStorage.setItem('sound',on?'on':'off')}catch{/* Không lưu được thì chỉ áp dụng cho lần này. */}
  for(const [id,value] of [['#sound-on',true],['#sound-off',false]]){$(id).classList.toggle('active',on===value);$(id).setAttribute('aria-pressed',on===value)}
}
$('#sound-on').onclick=()=>setSound(true);
$('#sound-off').onclick=()=>setSound(false);
setSound(soundOn);
let sips=0;
$('#tea').onclick=()=>{sips=(sips+1)%5;$('#tea').className=`tea sip-${sips}`;playSound(sips?'sip':'refill')};
document.addEventListener('visibilitychange',()=>{
  clockAt=performance.now();updateScene();
  // Lưu cả số giờ còn lại, vì trang bị ẩn có thể bị đóng luôn.
  if(document.hidden)saveGame();
});
for(const type of ['pointerdown','pointerup','click','keydown'])document.addEventListener(type,unlockAudio,true);
// Chạy sau onclick của từng nút, nên vừa bật tiếng là nghe được ngay.
const buttonSounds={undo:'undo','result-undo':'undo',hint:'hint','new-game':'start','result-new':'start'};
document.addEventListener('click',e=>{const button=e.target.closest('button');if(button&&button.id!=='tea')playSound(buttonSounds[button.id]||'tap')});
$('#result-new').onclick=()=>{
  if(online){sendOnline({type:'again'});return}
  $('#result').close();if(puzzle&&!playerLost())choosePuzzle(puzzle===DAILY?firstUnsolved():puzzle%PUZZLES.length+1);else start()};
$('#result-undo').onclick=()=>{$('#result').close();undo()};
$('#result-close').onclick=()=>$('#result').close();
$('#hint').onclick=()=>{if(ended)openReview();else showHint()};
$('#open-stats').onclick=openStats;
$('#stats-close').onclick=()=>$('#stats').close();
$('#stats-clear').onclick=()=>{if(confirm('Xóa toàn bộ thành tích đã lưu? Không lấy lại được.')){writeStore(GAMES_KEY,[]);openStats()}};
if(!restoreGame())start();
