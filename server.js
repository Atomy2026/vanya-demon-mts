const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { WebSocketServer, WebSocket } = require('ws');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS = 4;
const SAVE_FILE = path.join(ROOT, 'world-state.json');
const MIME = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon'};
const players = new Map();
let changes = {};
try { changes = JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8')); } catch {}
let saveTimer;
function saveWorld(){ clearTimeout(saveTimer); saveTimer=setTimeout(()=>fs.writeFile(SAVE_FILE,JSON.stringify(changes),err=>{if(err)console.error('World save failed:',err.message)}),350); }
const server = http.createServer((req,res)=>{
  let pathname;
  try { pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname); } catch { res.writeHead(400); return res.end('Bad request'); }
  if(pathname==='/health'){res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify({ok:true,players:players.size,maxPlayers:MAX_PLAYERS}));}
  if(pathname==='/') pathname='/atomycraft/';
  const file=path.resolve(ROOT,'.'+pathname);
  if(!file.startsWith(ROOT+path.sep)){res.writeHead(403);return res.end('Forbidden');}
  fs.stat(file,(err,st)=>{const target=!err&&st.isDirectory()?path.join(file,'index.html'):file;fs.readFile(target,(e,data)=>{if(e){res.writeHead(404);return res.end('Not found');}res.writeHead(200,{'content-type':MIME[path.extname(target)]||'application/octet-stream','cache-control':'no-store'});res.end(data);});});
});
const wss = new WebSocketServer({server,path:'/ws'});
function send(ws,data){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data));}
function broadcast(data,except){const raw=JSON.stringify(data);for(const p of players.values())if(p.ws!==except&&p.ws.readyState===WebSocket.OPEN)p.ws.send(raw);}
function cleanName(value){return String(value||'Игрок').replace(/[<>\\u0000-\\u001f]/g,'').trim().slice(0,18)||'Игрок';}
wss.on('connection',ws=>{
  let id=null;
  ws.on('message',raw=>{
    let msg;try{msg=JSON.parse(raw.toString())}catch{return;}
    if(msg.type==='join'){
      if(id)return;
      if(players.size>=MAX_PLAYERS){send(ws,{type:'error',message:'Комната заполнена: максимум 4 игрока.'});ws.close();return;}
      id=Math.random().toString(36).slice(2,10);
      const n=players.size, spawn=[{x:0,z:0},{x:3,z:0},{x:0,z:3},{x:-3,z:0}][n];
      const p={id,name:cleanName(msg.name),x:spawn.x,y:10,z:spawn.z,yaw:0,hp:100,food:100,ws,color:[0x4c8db8,0x9b6653,0x648d58,0x9470ad][n]};
      players.set(id,p);
      send(ws,{type:'welcome',id,spawn,players:[...players.values()].filter(x=>x.id!==id).map(({ws,...v})=>v),changes:Object.entries(changes).map(([k,type])=>{const [x,y,z]=k.split(',').map(Number);return{x,y,z,type}}),count:players.size});
      broadcast({type:'player:join',player:{id:p.id,name:p.name,x:p.x,y:p.y,z:p.z,yaw:p.yaw,color:p.color},count:players.size},ws);
      console.log(p.name+' joined ('+players.size+'/'+MAX_PLAYERS+')');return;
    }
    if(!id||!players.has(id))return;
    const p=players.get(id);
    if(msg.type==='state'&&msg.player){const v=msg.player;p.x=Math.max(-95,Math.min(95,Number(v.x)||0));p.y=Math.max(-10,Math.min(100,Number(v.y)||8));p.z=Math.max(-95,Math.min(95,Number(v.z)||0));p.yaw=Number(v.yaw)||0;p.hp=Math.max(0,Math.min(100,Number(v.hp)||100));p.food=Math.max(0,Math.min(100,Number(v.food)||100));broadcast({type:'player:update',player:{id:p.id,name:p.name,x:p.x,y:p.y,z:p.z,yaw:p.yaw,hp:p.hp,food:p.food,color:p.color}},ws);}
    if(msg.type==='block'&&msg.block){const b=msg.block,x=Math.trunc(Number(b.x)),y=Math.trunc(Number(b.y)),z=Math.trunc(Number(b.z));if(![x,y,z].every(Number.isFinite)||Math.abs(x)>100||y<0||y>32||Math.abs(z)>100)return;const type=b.type===null?null:['grass','dirt','stone','wood','leaves','sand','ore','glow','bedrock','water'].includes(b.type)?b.type:undefined;if(type===undefined)return;const k=x+','+y+','+z;if(type===null)delete changes[k];else changes[k]=type;saveWorld();broadcast({type:'block',block:{x,y,z,type}});}
  });
  ws.on('close',()=>{if(id&&players.has(id)){const p=players.get(id);players.delete(id);broadcast({type:'player:leave',id,count:players.size});console.log(p.name+' left ('+players.size+'/'+MAX_PLAYERS+')');}});
});
server.listen(PORT,'0.0.0.0',()=>console.log('\nATOMYCRAFT LAN server\nOpen on this PC: http://localhost:'+PORT+'/atomycraft/\nOther players: http://<THIS-PC-LAN-IP>:'+PORT+'/atomycraft/\nMaximum players: '+MAX_PLAYERS+'\n'));
