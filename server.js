// Servidor do BlocoVerse: entrega o jogo, faz o multiplayer (salas) e salva os dados. Sem dependências.
const http=require('http'),fs=require('fs'),path=require('path');
const PORT=process.env.PORT||3000,DIR=process.env.DATA_DIR||__dirname,ARQ=path.join(DIR,'dados.json');
let db=Object.create(null);try{Object.assign(db,JSON.parse(fs.readFileSync(ARQ,'utf8')))}catch(e){}
let gravar=null;const salvar=()=>{if(gravar)return;gravar=setTimeout(()=>{gravar=null;try{fs.writeFileSync(ARQ+'.tmp',JSON.stringify(db));fs.renameSync(ARQ+'.tmp',ARQ)}catch(e){console.error('Falha ao salvar',e.message)}},500)};
const salas=new Map(),ouvintes=new Set(),travas=new Map(),pend=new Set();
const envia=(res,o)=>res.write('data: '+JSON.stringify(o)+'\n\n');
const sala=n=>{if(!salas.has(n))salas.set(n,new Map());return salas.get(n)};
const lista=s=>[...s].map(([peer,p])=>({peer,presence:p.presence}));
function avisaPeers(n){if(pend.has(n))return;pend.add(n);setTimeout(()=>{pend.delete(n);const s=salas.get(n);if(!s)return;const l=lista(s);s.forEach(p=>envia(p.res,{peers:l}));if(!s.size)salas.delete(n)},60)}
const colecao=c=>Object.keys(db).filter(k=>k.startsWith(c+'/')&&k.indexOf('/',c.length+1)<0).map(k=>({id:k.slice(c.length+1),data:db[k]}));
function mudou(k){const c=k.slice(0,k.lastIndexOf('/'));let docs;ouvintes.forEach(o=>{if(o.cols.has(c))envia(o.res,{c,docs:docs||(docs=colecao(c))})})}
const sse=res=>{res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive','X-Accel-Buffering':'no'});res.write(':ok\n\n')};
setInterval(()=>{salas.forEach(s=>s.forEach(p=>p.res.write(':\n\n')));ouvintes.forEach(o=>o.res.write(':\n\n'))},20000);
http.createServer((req,res)=>{const u=new URL(req.url,'http://x'),q=u.searchParams;
if(u.pathname==='/sala'){const n=String(q.get('n')).slice(0,60),id=String(q.get('p')).slice(0,40),s=sala(n);sse(res);const eu={res,presence:{}};s.set(id,eu);avisaPeers(n);req.on('close',()=>{if(s.get(id)===eu){s.delete(id);avisaPeers(n)}});return}
if(u.pathname==='/db'){sse(res);const o={res,cols:new Set(String(q.get('c')||'').split(',').filter(Boolean))};ouvintes.add(o);o.cols.forEach(c=>envia(res,{c,docs:colecao(c)}));req.on('close',()=>ouvintes.delete(o));return}
if(req.method==='POST'&&u.pathname==='/api'){let b='';req.on('data',d=>{b+=d;if(b.length>400000)req.destroy()});req.on('end',()=>{let m,r={ok:true};try{m=JSON.parse(b)}catch(e){res.writeHead(400);return res.end()}
const k=String(m.path||''),ruim=k&&!/^[^/]+\/.+/.test(k);
if(ruim){res.writeHead(400);return res.end()}
if(m.op==='get')r={exists:k in db,data:db[k]||null};
else if(m.op==='set'){db[k]=m.data;salvar();mudou(k)}
else if(m.op==='del'){delete db[k];salvar();mudou(k)}
else if(m.op==='lock'){const t=travas.get(k),agora=Date.now();if(t&&t.fim>agora&&t.holder!==m.holder)r={acquired:false};else{travas.set(k,{holder:m.holder,fim:agora+(m.ttl||4000)});r={acquired:true}}}
else{const s=salas.get(m.room),eu=s&&s.get(m.peer);if(!eu)r={ok:false};else if(m.op==='presence'){Object.assign(eu.presence,m.data);avisaPeers(m.room)}else if(m.op==='emit')s.forEach((p,id)=>{if(id!==m.peer)envia(p.res,{type:m.type,data:m.data,peer:m.peer})})}
res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(r))});return}
const arq={'/':'index.html','/index.html':'index.html','/shim.js':'shim.js'}[u.pathname];if(!arq){res.writeHead(404);return res.end('Não encontrado')}
res.writeHead(200,{'Content-Type':(arq.endsWith('.js')?'text/javascript':'text/html')+'; charset=utf-8','Cache-Control':'no-cache'});fs.createReadStream(path.join(__dirname,arq)).pipe(res)
}).listen(PORT,()=>console.log('BlocoVerse no ar na porta '+PORT));
