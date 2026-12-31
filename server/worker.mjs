// Máy chủ online chạy trên Cloudflare: mỗi mã bàn là một Durable Object riêng.
import {DurableObject} from 'cloudflare:workers';
import {Room,CODE_PATTERN,parseMessage} from './room.mjs';
const KEEP_MS=24*3600*1000;

export default {
  async fetch(request,env){
    const code=new URL(request.url).pathname.match(/^\/ban\/(\w+)$/)?.[1];
    if(!code||!CODE_PATTERN.test(code))return new Response('Không có bàn này',{status:404});
    if(request.headers.get('Upgrade')!=='websocket')return new Response('Cần WebSocket',{status:426});
    // Chỉ nhận kết nối từ trang chơi của mình.
    if(!env.ALLOWED_ORIGINS.split(',').includes(request.headers.get('Origin')))return new Response('Không được phép',{status:403});
    return env.TABLES.get(env.TABLES.idFromName(code)).fetch(request);
  }
};

export class Table extends DurableObject{
  constructor(ctx,env){
    super(ctx,env);
    ctx.blockConcurrencyWhile(async()=>{this.room=new Room(await ctx.storage.get('state')??null)});
  }

  fetch(){
    if(this.ctx.getWebSockets().length>=50)return new Response('Bàn đã đông',{status:503});
    const pair=new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null,{status:101,webSocket:pair[0]});
  }

  async webSocketMessage(socket,text){
    const message=parseMessage(text),now=Date.now();if(!message)return;
    const token=socket.deserializeAttachment();let say;
    if(message.type==='enter'){
      const error=this.room.enter(message,now);
      if(error){socket.send(JSON.stringify({type:'error',error}));socket.close(1000);return}
      socket.serializeAttachment(message.token);
    }else if(token&&this.room.state)say=this.room.act(token,message,now);
    else return;
    await this.publish(now,null,say);
  }

  async webSocketClose(socket){await this.publish(Date.now(),socket)}
  async webSocketError(socket){await this.publish(Date.now(),socket)}

  async alarm(){
    const now=Date.now(),{state}=this.room;if(!state)return;
    if(now-state.at>=KEEP_MS){this.room.state=null;for(const socket of this.ctx.getWebSockets())socket.close(1000);await this.ctx.storage.deleteAll();return}
    this.room.tick(now);await this.publish(now);
  }

  async publish(now,leaving,say){
    const sockets=this.ctx.getWebSockets().filter(x=>x!==leaving&&x.deserializeAttachment()),{state}=this.room;
    if(!state){await this.ctx.storage.deleteAll();for(const socket of sockets)socket.close(1000);return}
    if(!leaving)this.room.tick(now);
    await this.ctx.storage.put('state',state);
    await this.ctx.storage.setAlarm(Math.min(this.room.deadline()??Infinity,state.at+KEEP_MS));
    const present=new Set(sockets.map(x=>x.deserializeAttachment()));
    for(const socket of sockets){try{socket.send(JSON.stringify(this.room.view(socket.deserializeAttachment(),present,say)))}catch{/* Kết nối vừa đứt, sẽ có sự kiện đóng riêng. */}}
  }
}
