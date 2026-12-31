// Máy chủ online để chạy thử trên máy này, không cần cài gói: node server/local.mjs
// Bàn cờ chỉ nằm trong bộ nhớ, tắt là mất. Bản thật là worker.mjs.
import http from 'node:http';
import {createHash} from 'node:crypto';
import {Room,CODE_PATTERN,parseMessage} from './room.mjs';
const PORT=8787,tables=new Map();

function frame(text,opcode=1){
  const data=Buffer.from(text),head=data.length<126?Buffer.from([0x80|opcode,data.length]):Buffer.from([0x80|opcode,126,data.length>>8,data.length&255]);
  return Buffer.concat([head,data]);
}
// Tách các khung WebSocket từ trình duyệt; tin của trò chơi luôn ngắn nên không nhận khung dài hoặc bị chia nhỏ.
function readFrames(socket,onText){
  let buffer=Buffer.alloc(0);
  socket.on('data',chunk=>{
    buffer=Buffer.concat([buffer,chunk]);
    while(buffer.length>=6){
      const opcode=buffer[0]&15;let length=buffer[1]&127,at=2;
      if(length===127)return socket.destroy();
      if(length===126){if(buffer.length<8)return;length=buffer.readUInt16BE(2);at=4}
      if(buffer.length<at+4+length)return;
      const mask=buffer.subarray(at,at+4),data=Buffer.from(buffer.subarray(at+4,at+4+length));
      for(let i=0;i<length;i++)data[i]^=mask[i&3];
      buffer=buffer.subarray(at+4+length);
      if(opcode===8)return socket.end(frame('',8));
      if(opcode===9)socket.write(frame(data,10));
      if(opcode===1)onText(data.toString());
    }
  });
}
function publish(code,say){
  const table=tables.get(code);if(!table)return;
  const {room,sockets}=table;clearTimeout(table.timer);
  if(!room.state){tables.delete(code);for(const socket of sockets.keys())socket.end(frame('',8));return}
  room.tick(Date.now());
  const present=new Set(sockets.values());
  for(const [socket,token] of sockets)socket.write(frame(JSON.stringify(room.view(token,present,say))));
  const deadline=room.deadline();if(deadline)table.timer=setTimeout(publish,Math.max(0,deadline-Date.now())+5,code);
}
const server=http.createServer((request,response)=>{response.writeHead(426);response.end()});
server.on('upgrade',(request,socket)=>{
  const code=request.url.match(/^\/ban\/(\w+)$/)?.[1],origin=request.headers.origin||'';
  if(!code||!CODE_PATTERN.test(code)||!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))return socket.destroy();
  const accept=createHash('sha1').update(request.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  readFrames(socket,text=>{
    const message=parseMessage(text);if(!message)return;
    let table=tables.get(code),say;
    if(message.type==='enter'){
      table??={room:new Room(),sockets:new Map()};
      const error=table.room.enter(message,Date.now());
      if(error){socket.write(frame(JSON.stringify({type:'error',error})));socket.end(frame('',8));return}
      tables.set(code,table);table.sockets.set(socket,message.token);
    }else if(table?.sockets.has(socket))say=table.room.act(table.sockets.get(socket),message,Date.now());
    else return;
    publish(code,say);
  });
  socket.on('error',()=>{});
  socket.on('close',()=>{const table=tables.get(code);if(table?.sockets.delete(socket))publish(code)});
});
server.listen(PORT,'127.0.0.1',()=>console.log(`Máy chủ thử: ws://127.0.0.1:${PORT}`));
