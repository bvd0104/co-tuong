// Một bàn cờ online: giữ thế cờ, kiểm tra luật và quyết định mỗi người được thấy gì.
// Không phụ thuộc nền tảng: worker.mjs (Cloudflare) và local.mjs (chạy thử trên máy) cùng dùng lớp này.
import '../rules.js';
const {openingBoard,moves,check,notation,boardKey,repetition,setMode}=globalThis.CoTuong;
const other=s=>s==='r'?'b':'r';
export const CODE_PATTERN=/^[A-HJ-NP-Z2-9]{6}$/;
const TOKEN_PATTERN=/^[0-9a-f]{32}$/;
// Số câu nói nhanh có sẵn (nội dung nằm ở online.js) và khoảng cách tối thiểu giữa hai câu.
const PHRASES=8,SAY_GAP_MS=1500;
// Tên chỉ là chữ thuần: bỏ ký tự điều khiển, gộp khoảng trắng, tối đa 16 ký tự.
const cleanName=v=>typeof v==='string'?[...v.normalize('NFC').replace(/[\p{C}<>]/gu,'').replace(/\s+/g,' ').trim()].slice(0,16).join(''):'';
const swap=x=>x&&{...x,r:x.b,b:x.r};

export class Room{
  constructor(state=null){this.state=state}

  seatOf(token){const seats=this.state?.seats;return seats?.r===token?'r':seats?.b===token?'b':null}

  // Trả về mã lỗi nếu không vào được, null nếu được. Người thứ ba trở đi là người xem.
  enter(message,now){
    const {token,create}=message;
    if(!TOKEN_PATTERN.test(token))return'bad-request';
    if(create){
      if(this.state)return this.seatOf(token)?null:'exists';
      const {mode,limit,side}=create;
      if(!['standard','hidden'].includes(mode)||![0,5,10,15].includes(limit)||!['r','b','x'].includes(side))return'bad-request';
      const seat=side==='x'?(Math.random()<.5?'r':'b'):side;
      this.state={mode,limit,seats:{r:null,b:null,[seat]:token},round:0};this.deal(now);this.rename(token,message.name);
      return null;
    }
    if(!this.state)return'missing';
    if(!this.seatOf(token)){const free=['r','b'].find(s=>!this.state.seats[s]);if(free)this.state.seats[free]=token}
    this.rename(token,message.name);
    return null;
  }

  // Trang bản cũ không gửi tên, khi đó giữ nguyên tên đang có.
  rename(token,name){
    const seat=this.seatOf(token);if(!seat||name===undefined)return;
    this.state.names={r:'',b:'',...this.state.names,[seat]:cleanName(name)};
  }

  deal(now){
    const s=this.state;setMode(s.mode);
    Object.assign(s,openingBoard(),{turn:'r',history:[],captured:[],lastMove:null,clock:{r:s.limit*60000,b:s.limit*60000},at:now,result:null,draw:null,again:[],round:s.round+1,moves:[]});
    s.track=[{key:boardKey(s.board),check:false}];
  }

  get running(){const s=this.state;return Boolean(s&&s.seats.r&&s.seats.b&&!s.result)}

  // Giờ chỉ chạy sau nước đầu tiên, giống khi chơi trên một máy.
  tick(now){
    const s=this.state;if(!s)return;
    if(this.running&&s.limit&&s.history.length){
      s.clock[s.turn]=Math.max(0,s.clock[s.turn]-(now-s.at));
      if(!s.clock[s.turn])this.finish(other(s.turn),'time');
    }
    s.at=now;
  }

  deadline(){const s=this.state;return this.running&&s.limit&&s.history.length?s.at+s.clock[s.turn]:null}

  // winner null là hòa.
  finish(winner,reason){
    const s=this.state;
    Object.assign(s,{result:{winner,reason},draw:null,again:[]});
    s.score={r:0,b:0,d:0,...s.score};s.score[winner||'d']++;
  }

  // Nhận một thao tác của người đang ngồi bàn; thao tác không hợp lệ thì bỏ qua.
  // Trả về câu nói nhanh cần phát cho cả bàn, nếu có.
  act(token,message,now){
    const s=this.state,seat=this.seatOf(token);if(!seat)return;
    this.tick(now);
    if(message.type==='move'&&this.running&&seat===s.turn)this.move(message,now);
    if(message.type==='name')this.rename(token,message.name);
    if(message.type==='resign'&&this.running)this.finish(other(seat),'resign');
    if(message.type==='draw'&&this.running){if(s.draw===other(seat))this.finish(null,'draw');else s.draw=seat}
    if(message.type==='again'&&s.result&&!s.again.includes(seat)){
      s.again.push(seat);
      // Cả hai cùng muốn chơi lại thì đổi bên cho công bằng.
      if(s.again.length===2){s.seats=swap(s.seats);s.names=swap(s.names);s.score=swap(s.score);this.deal(now)}
    }
    if(message.type==='cancel'&&!(s.seats.r&&s.seats.b))this.state=null;
    if(message.type==='say'&&Number.isInteger(message.id)&&message.id>=0&&message.id<PHRASES&&now-(s.said?.[seat]||0)>=SAY_GAP_MS){
      s.said={...s.said,[seat]:now};return{from:seat,id:message.id};
    }
  }

  move({from,to},now){
    const s=this.state;setMode(s.mode);
    const m=moves(s.board,s.turn).find(x=>String([x.from,x.to])===String([from,to]));if(!m)return;
    const [r,c]=m.from,[y,x]=m.to,p=s.board[r][c],target=s.board[y][x],type=p[1]==='?'?s.hidden[r][c]:p[1];
    if(target){const dark=target[1]==='?';s.captured.push({side:target[0],type:dark?s.hidden[y][x]:target[1],dark})}
    s.history.push(notation(m,p,type));s.moves?.push(`${r}${c}${y}${x}${type}`);
    s.board[y][x]=p[0]+type;s.board[r][c]=null;s.hidden[r][c]=s.hidden[y][x]=null;
    s.lastMove={from:m.from,to:m.to,capture:m.capture,type,flipped:p[1]==='?'};
    s.turn=other(s.turn);s.draw=null;s.at=now;
    const checked=check(s.board,s.turn);
    if(!moves(s.board,s.turn).length)return this.finish(other(s.turn),checked?'mate':'stuck');
    // Ăn quân hoặc lật quân rồi thì các thế trước đó không thể lặp lại nữa.
    if(target||p[1]==='?'||!s.track)s.track=[];
    s.track.push({key:boardKey(s.board),check:checked});
    // Thế lặp lại ba lần: bên chiếu mãi thua, còn lại là hòa.
    const {count,checker}=repetition(s.track);
    if(count>=3){if(checker)this.finish(checker==='mover'?s.turn:other(s.turn),'perpetual');else this.finish(null,'repeat')}
  }

  // Những gì một người được thấy: không gửi mặt quân úp; quân úp bị ăn thì chỉ người ăn biết.
  // say là câu nói nhanh vừa phát, chỉ đi kèm đúng một lần gửi.
  view(token,present,say){
    const s=this.state,you=this.seatOf(token);
    const repeated=s.track?.length&&!s.result?repetition(s.track):{count:0};
    return{type:'state',you,say,names:s.names,score:s.score,
      // Báo trước khi thế cờ đã lặp lần hai; checker là bên đang chiếu mãi.
      repeat:repeated.count===2?{checker:repeated.checker&&(repeated.checker==='mover'?other(s.turn):s.turn)}:null,
      // Xong ván mới gửi các nước đi để xem lại; bàn mở từ bản cũ thì có thể thiếu.
      moves:s.result&&s.moves?.length===s.history.length?s.moves:null,
      mode:s.mode,limit:s.limit,round:s.round,board:s.board,turn:s.turn,history:s.history,lastMove:s.lastMove,clock:s.clock,result:s.result,draw:s.draw,again:s.again,
      captured:s.captured.map(x=>x.dark&&(!you||x.side===you)?{...x,type:'?'}:x),
      players:Object.fromEntries(['r','b'].map(side=>[side,!s.seats[side]?'empty':present.has(s.seats[side])?'here':'away'])),
      watchers:[...present].filter(t=>!this.seatOf(t)).length};
  }
}

// Đọc một tin nhắn từ trình duyệt; tin quá dài hoặc sai dạng thì trả về null.
export function parseMessage(text){
  if(typeof text!=='string'||text.length>500)return null;
  try{const m=JSON.parse(text);return m&&typeof m==='object'&&typeof m.type==='string'?m:null}catch{return null}
}
