// Liga o jogo ao server.js (salas multiplayer, banco de dados e identificação)
(()=>{const novo=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36);
const api=m=>fetch('/api',{method:'POST',body:JSON.stringify(m)}).then(r=>{if(!r.ok)throw new Error('servidor '+r.status);return r.json()});
function criaSala(nome){const peer=novo(),ev={},ouv=[];let peers=[],minha={},es,aberta=false,ocupado=false,fila=null,saiu=false;
const manda=()=>{if(ocupado||!aberta||!fila)return;const d=fila;fila=null;ocupado=true;api({op:'presence',room:nome,peer,data:d}).catch(()=>{}).then(()=>{ocupado=false;manda()})};
es=new EventSource('/sala?n='+encodeURIComponent(nome)+'&p='+peer);
es.onopen=()=>{aberta=true;fila=Object.assign({},minha);manda()};es.onerror=()=>{aberta=false};
es.onmessage=e=>{const m=JSON.parse(e.data);if(m.peers){peers=m.peers.map(p=>({peer:p.peer,presence:p.presence,isMe:p.peer===peer}));ouv.forEach(f=>f({peers}))}else(ev[m.type]||[]).forEach(f=>f({data:m.data,peer:m.peer,isMe:false}))};
return{presence(d){Object.assign(minha,d);fila=Object.assign(fila||{},d);manda();return Promise.resolve()},on(t,f){(ev[t]=ev[t]||[]).push(f)},onPeers(f){ouv.push(f);if(peers.length)f({peers})},
emit(t,d){return api({op:'emit',room:nome,peer,type:t,data:d})},join(n){return Promise.resolve(criaSala(n))},leave(){if(saiu)return;saiu=true;es.close()}}}
const cols={},ouvCol={};let fluxo=null,espera=null;
const snap=c=>({docs:(cols[c]||[]).map(d=>({id:d.id,data:()=>d.data}))});
const religa=()=>{clearTimeout(espera);espera=setTimeout(()=>{if(fluxo)fluxo.close();fluxo=new EventSource('/db?c='+encodeURIComponent(Object.keys(ouvCol).join(',')));fluxo.onmessage=e=>{const m=JSON.parse(e.data);cols[m.c]=m.docs;(ouvCol[m.c]||[]).forEach(f=>f(snap(m.c)))}},80)};
const db={doc:p=>({get:()=>api({op:'get',path:p}).then(r=>({exists:r.exists,data:()=>r.data})),set:d=>api({op:'set',path:p,data:d}),delete:()=>api({op:'del',path:p}),acquire:o=>api({op:'lock',path:p,holder:o.holder,ttl:o.ttlMs})}),
collection:c=>({onSnapshot(f){const nova=!ouvCol[c];(ouvCol[c]=ouvCol[c]||[]).push(f);if(nova)religa();else if(cols[c])f(snap(c))}})};
let lobby=null,uid;try{uid=localStorage.getItem('bv_uid')||novo();localStorage.setItem('bv_uid',uid)}catch(e){uid=novo()}
window.claude={use:async n=>n==='room'?(lobby=lobby||criaSala('lobby')):n==='db'?db:n==='user'?{id:async()=>uid}:null};
})();
