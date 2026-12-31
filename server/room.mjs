// Một bàn cờ online: giữ thế cờ, kiểm tra luật và quyết định mỗi người được thấy gì.
// Không phụ thuộc nền tảng: worker.mjs (Cloudflare) và local.mjs (chạy thử trên máy) cùng dùng lớp này.
import '../rules.js';
const {openingBoard,moves,check,notation,setMode}=globalThis.CoTuong;
const other=s=>s==='r'?'b':'r';
export const CODE_PATTERN=/^[A-HJ-NP-Z2-9]{6}$/;
const TOKEN_PATTERN=/^[0-9a-f]{32}$/;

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
      this.state={mode,limit,seats:{r:null,b:null,[seat]:token},round:0};this.deal(now);
      return null;
    }
    if(!this.state)return'missing';
    if(!this.seatOf(token)){const free=['r','b'].find(s=>!this.state.seats[s]);if(free)this.state.seats[free]=token}
    return null;
  }

  deal(now){
    const s=this.state;setMode(s.mode);
    Object.assign(s,openingBoard(),{turn:'r',history:[],captured:[],lastMove:null,clock:{r:s.limit*60000,b:s.limit*60000},at:now,result:null,draw:null,again:[],round:s.round+1});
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
  finish(winner,reason){Object.assign(this.state,{result:{winner,reason},draw:null,again:[]})}

  // Nhận một thao tác của người đang ngồi bàn; thao tác không hợp lệ thì bỏ qua.
  act(token,message,now){
    const s=this.state,seat=this.seatOf(token);if(!seat)return;
    this.tick(now);
    if(message.type==='move'&&this.running&&seat===s.turn)this.move(message,now);
    if(message.type==='resign'&&this.running)this.finish(other(seat),'resign');
    if(message.type==='draw'&&this.running){if(s.draw===other(seat))this.finish(null,'draw');else s.draw=seat}
    if(message.type==='again'&&s.result&&!s.again.includes(seat)){
      s.again.push(seat);
      // Cả hai cùng muốn chơi lại thì đổi bên cho công bằng.
      if(s.again.length===2){s.seats={r:s.seats.b,b:s.seats.r};this.deal(now)}
    }
    if(message.type==='cancel'&&!(s.seats.r&&s.seats.b))this.state=null;
  }

  move({from,to},now){
    const s=this.state;setMode(s.mode);
    const m=moves(s.board,s.turn).find(x=>String([x.from,x.to])===String([from,to]));if(!m)return;
    const [r,c]=m.from,[y,x]=m.to,p=s.board[r][c],target=s.board[y][x],type=p[1]==='?'?s.hidden[r][c]:p[1];
    if(target){const dark=target[1]==='?';s.captured.push({side:target[0],type:dark?s.hidden[y][x]:target[1],dark})}
    s.history.push(notation(m,p,type));
    s.board[y][x]=p[0]+type;s.board[r][c]=null;s.hidden[r][c]=s.hidden[y][x]=null;
    s.lastMove={from:m.from,to:m.to,capture:m.capture,type,flipped:p[1]==='?'};
    s.turn=other(s.turn);s.draw=null;s.at=now;
    if(!moves(s.board,s.turn).length)this.finish(other(s.turn),check(s.board,s.turn)?'mate':'stuck');
  }

  // Những gì một người được thấy: không gửi mặt quân úp; quân úp bị ăn thì chỉ người ăn biết.
  view(token,present){
    const s=this.state,you=this.seatOf(token);
    return{type:'state',you,mode:s.mode,limit:s.limit,round:s.round,board:s.board,turn:s.turn,history:s.history,lastMove:s.lastMove,clock:s.clock,result:s.result,draw:s.draw,again:s.again,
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
