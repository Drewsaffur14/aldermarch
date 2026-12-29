/*! Crownwinter. Copyright (c) 2026 Drewsaffur14. All rights reserved. Not open source: see LICENSE. */
/* Crownwinter multiplayer. Every device runs the same rules on the same orders ("lockstep"):
   the host collects orders and sends numbered turns, five a second; nobody sends the battlefield itself.
   Links: on a normal website, a direct browser-to-browser link (PeerJS), falling back to a public message relay
   (MQTT over a secure websocket) on networks that block direct links; inside Claude, the page's live room.
   Lost messages are asked for again, and a device that drifts or reconnects is sent a fresh copy of the match. */
const Net = (() => {
const TURN=4, PRE='aldermarch-v26-', rnd=n=>{ const a='ABCDEFGHJKMNPQRSTUVWXYZ23456789', r=crypto.getRandomValues(new Uint32Array(n)); return [...r].map(v=>a[v%a.length]).join(''); };
let TOK; try { TOK=sessionStorage.getItem('aldermarch-tok')||rnd(16); sessionStorage.setItem('aldermarch-tok',TOK); } catch(e) { TOK=rnd(16); }

/* ---- links: open(code,host) -> {send(msg,to), close()}; to undefined = everyone ---- */
async function link(code,host,on){
  if (window.AM_LINK==='tabs') { const id=rnd(6), bc=new BroadcastChannel(PRE+code), loss=window.AM_LOSS||0; bc.onmessage=e=>{ const m=e.data; if (m.from!==id&&(!m.to||m.to===id)&&Math.random()>=loss) on.msg(m.d,m.from); }; return {send:(d,to)=>bc.postMessage({from:id,to,d}),close:()=>bc.close()}; }
  if (window.claude&&window.claude.use) { const room=await Promise.race([window.claude.use('room'),new Promise(r=>setTimeout(()=>r(null),12000))]); if (!room) throw Error('Multiplayer needs you to be signed in to Claude on this page.');
    let R; try { R=await room.join('am-'+code.toLowerCase()); } catch(e) { throw Error('Could not open a match room here.'); } let denied=false;
    R.on('m',m=>{ if (m.sameTab||m.kind!=='viewer') return; const d=m.data; if (d&&(!d.to||d.to===me())) on.msg(d.d,m.peer); }); const me=()=>{ const p=R.peers().find(p=>p.sameTab); return p&&p.peer; }; R.onPeers(c=>c.left.forEach(p=>on.gone(p.peer)));
    return {send:(d,to)=>R.emit('m',{to,d}).catch(e=>{ if (e&&e.code==='not_permitted'&&!denied) { denied=true; on.fail('Ask the owner to share this page with you as a Contributor to play together.'); } }),close:()=>R.leave().catch(()=>{}),slow:1}; }
  return host?hostLinks(code,on):guestLink(code,on);
}
/* the host listens everywhere; ids carry a prefix so replies go back the way they came */
async function hostLinks(code,on){ const ls=[], add=(k,l)=>{ ls.push([k,l]); }, sub=k=>({msg:(d,f)=>on.msg(d,k+f),gone:f=>on.gone(k+f),fail:on.fail}); let taken=false;
  const all=[p2p(code,true,sub('p:')).then(l=>add('p:',l),e=>{ if (e.message==='taken') taken=true; throw e; }),...RELAYS().map((u,i)=>relay(u,code,true,sub('r'+i+':')).then(l=>add('r'+i+':',l)))]; all.forEach(p=>p.catch(()=>{}));
  try { await Promise.any(all); } catch(e) { throw Error(taken?'taken':'Could not connect. Check your internet connection.'); } await Promise.race([Promise.allSettled(all),new Promise(r=>setTimeout(r,2500))]); if (taken) { ls.forEach(([,l])=>l.close()); throw Error('taken'); }
  return {send:(d,to)=>{ for (const [k,l] of ls) if (!to) l.send(d); else if (to.startsWith(k)) l.send(d,to.slice(k.length)); },close:()=>ls.forEach(([,l])=>l.close())}; }
async function guestLink(code,on){ try { return await p2p(code,false,on); } catch(e) {} let up=0, won=null; const all=RELAYS().map(u=>relay(u,code,false,{msg:(d,f)=>{ if (won===u) on.msg(d,f); },gone:on.gone,fail:on.fail}).then(l=>{ if (won) { l.close(); return l; } won=u; return l; },e=>{ if (e.message==='silent') up++; throw e; })); try { return await Promise.any(all); } catch(e) {} throw Error(up?'No match found with that code.':'Could not connect. Check your internet connection.'); }

/* ---- a very small MQTT 3.1.1 client: connect, subscribe, publish, keep alive ---- */
const RELAYS=()=>window.AM_RELAYS||['wss://mqtt.eclipseprojects.io:443/mqtt','wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt'];
function relay(url,code,host,on){ return new Promise((ok,no)=>{ const E=new TextEncoder(), D=new TextDecoder(), base='aldermarch/v26/'+code+'/', id=rnd(10); let ws, up=false, dead=false, buf=new Uint8Array(0), beat=0;
  const st=t=>{ const b=E.encode(t); return [b.length>>8,b.length&255,...b]; }, pk=(h,body)=>{ let n=body.length; const l=[]; do { let b=n%128; n=n>>7; l.push(n?b|128:b); } while (n); const o=new Uint8Array(1+l.length+body.length); o[0]=h; o.set(l,1); o.set(body,1+l.length); if (ws.readyState===1) ws.send(o); };
  const pub=(t,m)=>{ const T=st(base+t), P=E.encode(JSON.stringify(m)), o=new Uint8Array(T.length+P.length); o.set(T); o.set(P,T.length); pk(0x30,o); }, mine=host?['h']:['g/'+id,'all'];
  const api={send:(d,to)=>host?pub(to?'g/'+to:'all',{f:'host',d}):pub('h',{f:id,d}),close:()=>{ dead=true; clearInterval(beat); setTimeout(()=>{ try { ws.close(); } catch(e){} },300); }};
  const got=(h,b)=>{ const t=h>>4; if (t===2) { if (b[1]) { ws.close(); return; } mine.forEach((q,i)=>pk(0x82,new Uint8Array([0,i+1,...st(base+q),0]))); } else if (t===9) { if (host) { if (!up) { up=true; ok(api); } } else if (!up) pub('h',{f:id,hi:1}); }
    else if (t===3) { const n=b[0]<<8|b[1], at=2+n+(h&6?2:0); let m; try { m=JSON.parse(D.decode(b.subarray(at))); } catch(e) { return; } if (!m||typeof m.f!=='string'||m.f.length>12) return; if (m.hi) { if (host) pub('g/'+m.f,{f:'host',yo:1}); else return; } else if (m.yo) { if (!up&&!host) { up=true; ok(api); } } else if (up) on.msg(m.d,m.f); } };
  const open=()=>{ if (dead) return; try { ws=new WebSocket(url,'mqtt'); } catch(e) { no(e); return; } ws.binaryType='arraybuffer'; buf=new Uint8Array(0); ws.onopen=()=>pk(0x10,new Uint8Array([...st('MQTT'),4,2,0,60,...st('am'+id)]));
    ws.onmessage=e=>{ const a=new Uint8Array(e.data), j=new Uint8Array(buf.length+a.length); j.set(buf); j.set(a,buf.length); buf=j; for (;;) { if (buf.length<2) return; let n=0,m=1,i=1,b; do { if (i>=buf.length) return; b=buf[i++]; n+=(b&127)*m; m*=128; } while (b&128); if (buf.length<i+n) return; const h=buf[0], body=buf.slice(i,i+n); buf=buf.slice(i+n); got(h,body); } }; ws.onclose=()=>{ if (up&&!dead) setTimeout(open,1500); else if (!up) { dead=true; no(Error('down')); } }; };
  open(); beat=setInterval(()=>pk(0xC0,new Uint8Array(0)),25000); setTimeout(()=>{ if (!up) { const live=ws&&ws.readyState===1; api.close(); no(Error(live?'silent':'down')); } },6000); }); }

/* ---- direct browser-to-browser link ---- */
async function p2p(code,host,on){
  if (window.AM_NOP2P) throw Error('off');
  if (!window.Peer) await new Promise((ok,no)=>{ const s=document.createElement('script'); s.src=(document.querySelector('script[src*="net.js"]').src.replace(/net\.js.*$/,''))+'peerjs.min.js'; s.onload=ok; s.onerror=()=>no(Error('Could not load multiplayer. Check your connection.')); document.head.append(s); });
  return new Promise((ok,no)=>{ const cs=new Map(), id=PRE+code, P=host?new Peer(id,window.AM_PEER||{}):new Peer(window.AM_PEER||{}); let up=false; const api={send:(d,to)=>{ for (const [k,c] of cs) if ((!to||to===k)&&c.open) c.send(d); },close:()=>P.destroy()};
    const wire=c=>{ cs.set(c.peer,c); c.on('data',d=>on.msg(d,c.peer)); c.on('close',()=>{ if (cs.get(c.peer)===c) { cs.delete(c.peer); on.gone(c.peer); } }); c.on('error',()=>{}); };
    P.on('open',()=>{ if (host) { up=true; ok(api); } else { const c=P.connect(id,{reliable:true,serialization:'json'}); wire(c); c.on('open',()=>{ up=true; ok(api); }); } }); P.on('connection',c=>{ if (host) wire(c); else c.close(); });
    P.on('disconnected',()=>{ if (!P.destroyed) setTimeout(()=>{ try { P.reconnect(); } catch(e){} },1500); }); P.on('error',e=>{ if (up) return; P.destroy(); no(Error(e.type==='peer-unavailable'?'No match found with that code.':e.type==='unavailable-id'?'taken':'Could not connect. Check your internet connection.')); });
    setTimeout(()=>{ if (!up) { P.destroy(); no(Error('Could not reach the host. Some school and work networks block direct connections.')); } },host?9000:7000); }); }

let L=null, H=false, ui=null, S=null;
const send=(d,to)=>{ if (L) try { L.send(d,to); } catch(e){} };
const str=(v,n)=>typeof v==='string'?v.replace(/[^\p{L}\p{N} _.'-]/gu,'').trim().slice(0,n):'';
const fresh=()=>({code:'',slots:[],opt:{map:'mixed',size:'medium',mode:'ffa',diff:'medium',sky:1,wild:1,vip:0},slot:0,on:false,world:null,turns:new Map(),made:0,need:0,t0:0,q:[],seq:0,out:[],hashes:new Map(),seenHost:0,parts:null,partId:'',lastSnap:{},timer:0,tN:0,cfg:null,host:null,warned:0});

/* the banner and bonus a player brings along */
const perk=o=>({lv:o&&Number.isInteger(o.lv)&&o.lv>0&&o.lv<100?o.lv:undefined,bn:o&&Number.isInteger(o.bn)&&o.bn>0&&o.bn<17?o.bn:undefined,alt:o&&o.alt?1:undefined,hr:o&&Array.isArray(o.hr)&&o.hr.length===3&&o.hr.every((v,i)=>Number.isInteger(v)&&v>=0&&v<[8,10,7][i])?o.hr:undefined});
/* army colours: the first to ask keeps it for this match, and nobody else can have it. Computer players make room */
const want=(s,k)=>{ const used=new Set(S.slots.filter(q=>q!==s&&!q.ai&&q.co>=0).map(q=>q.co)); if (used.has(k)) return false; s.co=k; return true; };
const coat=s=>{ if (s.ai) return; if (!(s.co>=0)&&!want(s,s.hr?s.hr[0]:0)) s.co=Herald.spare(new Set(S.slots.filter(q=>q!==s&&!q.ai&&q.co>=0).map(q=>q.co))); const h=s.hr||[0,8,0]; s.hr=[s.co,h[1]===s.co?8:h[1],h[2]]; };
const setCo=k=>{ if (!S||!(k>=0&&k<8)) return; if (H) { want(S.slots[0],k|0); lobby(); } else send({k:'co',v:k|0},S.host||undefined); };
async function host(U,nm,kd,pk){ stop(); ui=U; S=fresh(); H=true; for (let i=0;i<4;i++) { S.code=rnd(5); try { L=await link(S.code,true,{msg:hostMsg,gone:hostGone,fail:m=>ui.fail(m)}); break; } catch(e) { if (e.message!=='taken'||i===3) { stop(); throw e; } } }
  S.slots=[{nm,kd,me:1,...perk(pk)}]; S.timer=setInterval(tick,50); lobby(); return S.code; }
async function join(U,code,nm,kd,pk){ stop(); ui=U; S=fresh(); H=false; S.code=code; S.hello={k:'hello',nm,kd,...perk(pk),tok:TOK,sid:rnd(8)}; L=await link(code,false,{msg:guestMsg,gone:p=>{ if (p===S.host) S.lost=1; },fail:m=>ui.fail(m)});
  S.seenHost=performance.now(); S.timer=setInterval(tick,50); send(S.hello); }
function stop(){ if (S) { clearInterval(S.timer); send({k:'bye'},S.host||undefined); const l=L; setTimeout(()=>{ try { l&&l.close(); } catch(e){} },150); } L=null; S=null; H=false; }

/* ---- host ---- */
function lobby(){ S.slots.forEach(coat); const m={k:'lobby',opt:S.opt,slots:S.slots.map((s,i)=>({nm:s.nm,kd:s.kd,ai:s.ai||0,lv:s.lv,hr:s.hr,tm:s.tm??i}))}; S.slots.forEach((s,i)=>{ if (s.peer) send({...m,you:i},s.peer); }); ui.lobby({code:S.code,host:true,you:0,opt:S.opt,slots:m.slots}); }
const setTeam=(i,t)=>{ if (H&&S.slots[i]) { S.slots[i].tm=t&3; lobby(); } };
function setOpt(o){ Object.assign(S.opt,o); lobby(); }
const setKd=(kd,pk)=>{ if (H) { Object.assign(S.slots[0],{kd,...perk(pk)}); lobby(); } else { if (S.hello) Object.assign(S.hello,{kd,...perk(pk)}); send({k:'kd',kd,...perk(pk)},S.host||undefined); } };
const addAI=()=>{ if (S.slots.length<4) { S.slots.push({nm:['Rival','Baron','Warlord'][S.slots.filter(s=>s.ai).length],kd:Object.keys(Sim.KD)[Math.random()*Object.keys(Sim.KD).length|0],ai:1}); lobby(); } }, kick=i=>{ const s=S.slots[i]; if (!s||s.me) return; if (s.peer) send({k:'no',why:'The host removed you from the match.'},s.peer); S.slots.splice(i,1); lobby(); };
function begin(){ if (S.slots.length<2) return; const coop=S.opt.mode==='coop'; const sl=S.slots; if (coop&&(!sl.some(s=>s.ai))) return 'Add a computer player to fight against.'; const tms=S.opt.mode==='teams'; if (tms&&new Set(sl.map((s,i)=>s.tm??i)).size<2) return 'Put players on at least two teams.'; const cfg={map:S.opt.map,size:S.opt.size,sky:S.opt.sky===2?2:S.opt.sky?1:0,wild:S.opt.wild?1:0,players:sl.map((s,i)=>({nm:s.nm,kd:s.kd,ai:s.ai?S.opt.diff:null,bn:s.bn,hr:s.hr,alt:s.alt,team:tms?(s.tm??i):coop?(s.ai?1:0):i}))}; if (S.opt.mode==='surv') cfg.surv={waves:20,diff:S.opt.diff}; else { if (S.opt.vip) cfg.vip=1; if (S.opt.cath) cfg.cath=1; }
  S.cfg={seed:Math.random()*1e9|0,cfg}; S.mid=rnd(6); S.slow=cfg.size==='giant'; if (cfg.size==='giant'||cfg.size==='large') goAll(); ui.making(cfg.size,()=>{ if (!S) return; S.world=Sim.World.create(S.cfg.seed,cfg); S.on=true; S.t0=performance.now()+600; S.slot=0; sl.forEach(s=>{ s.seen=performance.now(); s.got=0; }); goAll(); ui.start(S.world,0); }); }
const goAll=()=>S.slots.forEach((s,i)=>{ if (s.peer&&!s.rdy) send({k:'go',mid:S.mid,you:i,...S.cfg},s.peer); });
function hostMsg(m,from){ if (!S||!m||typeof m!=='object') return; const i=S.slots.findIndex(s=>s.peer===from), s=S.slots[i]; if (s) s.seen=performance.now();
  if (m.k==='hello') { const tok=str(m.tok,20); if (S.on) { const j=S.slots.findIndex(q=>q.tok&&q.tok===tok); if (j<0) { send({k:'no',why:'That match has already started.'},from); return; } const q=S.slots[j], again=q.gone||q.peer!==from||q.sid!==m.sid; if (q.sid!==m.sid) q.got=0; q.sid=m.sid; q.peer=from; q.seen=performance.now(); q.rdy=1; if (q.gone) { q.gone=0; S.q.push({p:j,t:'sys',ai:null}); ui.note(q.nm+' is back'); } if (again) { S.lastSnap[j]=-1e9; snap(j); } return; }
    if (s) { lobby(); return; } const old=S.slots.find(q=>q.tok===tok); if (old) { old.peer=from; old.sid=m.sid; } else if (S.slots.length>=4) { send({k:'no',why:'That match is full.'},from); return; } else S.slots.push({nm:str(m.nm,14)||'Player',kd:Object.hasOwn(Sim.KD,m.kd)?m.kd:'harrow',...perk(m),tok,sid:m.sid,peer:from,seen:performance.now()}); lobby(); return; }
  if (!s) return; if (m.k==='bye') { hostGone(from,true); return; } if (m.k==='co'&&!S.on&&Number.isInteger(m.v)&&m.v>=0&&m.v<8) { want(s,m.v); lobby(); return; } if (m.k==='kd'&&!S.on&&Object.hasOwn(Sim.KD,m.kd)) { Object.assign(s,{kd:m.kd,...perk(m)}); lobby(); }
  if (m.k==='rdy'&&m.mid===S.mid) s.rdy=1; if (!S.on) return;
  if (m.k==='cmd'&&Array.isArray(m.q)) for (const e of m.q.slice(0,40)) { if (!Array.isArray(e)||!Number.isInteger(e[0])||e[0]!==(s.got||0)+1) continue; s.got=e[0]; const c=Sim.clean(e[1],i); if (c&&!s.gone) S.q.push(c); }
  if (m.k==='need'&&Number.isInteger(m.n)) { if (!S.turns.has(m.n)&&m.n<S.made) snap(i); else for (let n=m.n;n<Math.min(S.made,m.n+20);n+=5) turnsTo(i,n,5); }
  if (m.k==='hash'&&S.hashes.has(m.n)&&S.hashes.get(m.n)!==m.h) snap(i); if (m.k==='miss'&&s.big&&m.id===s.big.id&&Array.isArray(m.l)) for (const x of m.l.slice(0,12)) if (s.big.p[x]!==undefined) send({k:'part',id:s.big.id,i:x,of:s.big.p.length,d:s.big.p[x]},from); }
function hostGone(peer,bye){ if (!S||!H) return; const i=S.slots.findIndex(s=>s.peer===peer), s=S.slots[i]; if (!s) return; if (!S.on) { S.slots.splice(i,1); lobby(); return; } drop(i); }
function drop(i){ const s=S.slots[i]; if (s.gone) return; s.gone=1; s.peer=null; S.q.push({p:i,t:'sys',ai:'medium'}); ui.note(s.nm+' left. The computer has taken over'); }
function turnsTo(i,n,k){ const l=[]; for (let j=n;j<n+k&&S.turns.has(j);j++) l.push(S.turns.get(j)); const s=S.slots[i]; if (l.length&&s.peer) send({k:'t',mid:S.mid,n,l,ack:s.got||0,top:S.made},s.peer); }
function snap(i){ const s=S.slots[i], now=performance.now(); if (now-(S.lastSnap[i]||-1e9)<4000) return; S.lastSnap[i]=now; s.want=1; }
function sendSnap(i){ const s=S.slots[i]; s.want=0; if (!s.peer) return; const d=JSON.stringify({s:Sim.pack(S.world.s),n:S.world.s.tick/TURN,you:i,mid:S.mid}), p=[]; const n=L.slow?2400:12000; for (let j=0;j<d.length;j+=n) p.push(d.slice(j,j+n)); s.big={id:rnd(6),p,at:0}; }

/* ---- guest ---- */
function guestMsg(m,from){ if (!S||!m||typeof m!=='object') return; if (S.host&&from!==S.host) return; if (!S.host) { if (!['lobby','no','go','part'].includes(m.k)) return; S.host=from; } S.seenHost=performance.now(); S.lost=0; S.warned=0;
  if (m.k==='no') { const w=str(m.why,80); stop(); ui.fail(w); return; } if (m.k==='bye') { S.lost=2; return; }
  if (m.k==='lobby'&&!S.on&&Array.isArray(m.slots)&&m.opt) { S.in=1; ui.lobby({code:S.code,host:false,you:m.you,opt:{map:Object.hasOwn(Sim.MAPS,m.opt.map)?m.opt.map:'mixed',size:Object.hasOwn(Sim.SIZES,m.opt.size)?m.opt.size:'medium',mode:['coop','surv','teams'].includes(m.opt.mode)?m.opt.mode:'ffa',diff:Object.hasOwn(Sim.DIFF,m.opt.diff)?m.opt.diff:'medium',sky:m.opt.sky===2?2:m.opt.sky?1:0,wild:m.opt.wild?1:0,vip:m.opt.vip?1:0,cath:m.opt.cath?1:0},slots:m.slots.slice(0,4).map(s=>({nm:str(s.nm,16),kd:Object.hasOwn(Sim.KD,s.kd)?s.kd:'harrow',ai:s.ai?1:0,lv:Number.isInteger(s.lv)&&s.lv>0&&s.lv<100?s.lv:0,hr:perk(s).hr,tm:s.tm&3}))}); }
  if (m.k==='go') { send({k:'rdy',mid:m.mid},S.host); if (S.on||S.making) return; S.making=1; S.slow=m.cfg&&m.cfg.size==='giant'; ui.making(m.cfg&&m.cfg.size,()=>{ if (!S) return; S.making=0; try { S.world=Sim.World.create(m.seed,m.cfg); } catch(e) { return; } S.seenHost=performance.now(); S.mid=m.mid; S.slot=m.you|0; S.on=true; S.need=0; ui.start(S.world,S.slot); }); }
  if (m.k==='t'&&S.on&&m.mid===S.mid&&Array.isArray(m.l)) { m.l.forEach((c,j)=>{ const n=m.n+j; if (n>=S.need&&!S.turns.has(n)&&Array.isArray(c)) S.turns.set(n,c); }); S.top=Math.max(S.top||0,m.top|0); S.out=S.out.filter(e=>e[0]>m.ack); }
  if (m.k==='part'&&typeof m.d==='string'&&m.of>0&&m.of<900) { if (S.partId!==m.id) { S.partId=m.id; S.parts=new Array(m.of).fill(null); } if (S.parts&&S.parts[m.i]===null) { S.parts[m.i]=m.d; S.partT=performance.now(); } if (S.parts&&S.parts.every(x=>x!==null)) { const d=S.parts.join(''); S.parts=null; try { const q=JSON.parse(d); S.world=Sim.World.load(q.s); S.mid=q.mid; S.slot=q.you; S.need=q.n; for (const n of [...S.turns.keys()]) if (n<q.n) S.turns.delete(n); const was=S.on; S.on=true; was?ui.swap(S.world,S.slot):ui.start(S.world,S.slot); } catch(e){} } } }

/* ---- clock, both sides ---- */
function tick(){ if (!S) return; const now=performance.now(), k=S.tN++;
  if (H) { if (!S.on) { S.slots.forEach(s=>{ if (s.peer&&now-s.seen>12000) hostGone(s.peer); }); if (S&&k%40===0) lobby(); return; }
    if (k%14===0) goAll(); const want=Math.floor((now-S.t0)/(TURN*50)); let n=0; while (S.made<want&&n++<40) { S.turns.set(S.made++,S.q); S.q=[]; } if (want-S.made>40) S.t0+=(want-S.made)*TURN*50; for (const j of [...S.turns.keys()]) { if (j>=S.made-900) break; S.turns.delete(j); }
    if (n) S.slots.forEach((s,i)=>{ if (s.peer&&s.rdy) turnsTo(i,Math.max(0,S.made-Math.max(3,n)),Math.max(3,n)); }); S.slots.forEach((s,i)=>{ if (s.peer&&now-s.seen>(S.slow?60000:14000)) { s.peer=null; drop(i); } if (s.big&&s.peer&&s.big.at<s.big.p.length&&(!L.slow||k%2===0)) { send({k:'part',id:s.big.id,i:s.big.at,of:s.big.p.length,d:s.big.p[s.big.at]},s.peer); s.big.at++; } }); return; }
  if (!S.host||!S.on) { if (k%30===29) send(S.hello,S.host||undefined); if (!S.host&&now-S.seenHost>12000) { stop(); ui.fail('No match found with that code.'); return; } if (S.host&&(S.lost===2||now-S.seenHost>(S.slow?60000:15000))) { stop(); ui.fail('The host closed the match.'); } if (k%4||!S||!S.on) return; }
  if (k%4===0&&S.out.length) send({k:'cmd',q:S.out.slice(0,12)},S.host); if (k%20===0) send({k:'ping'},S.host); if (k%6===0&&!S.parts&&S.on&&!S.turns.has(S.need)&&(S.top||0)>S.need) send({k:'need',n:S.need},S.host);
  if (S.parts&&now-S.partT>900) { S.partT=now; send({k:'miss',id:S.partId,l:S.parts.map((x,i)=>x===null?i:-1).filter(i=>i>=0).slice(0,12)},S.host); }
  const quiet=now-S.seenHost; if (quiet>3500&&!S.warned) { S.warned=1; ui.wait(true); } else if (quiet<1000) ui.wait(false); if (S.warned&&k%30===0) send(S.hello,S.host); if (S.lost===2||(S.lost===1&&quiet>4000)||quiet>25000) { const w=S.world, sl=S.slot; stop(); ui.hostLost(w,sl); } }
/* the game asks for the next rules step; false means the turn has not arrived yet */
function step(){ const w=S.world; if (w.s.tick%TURN||w.s.over) { w.step(); return true; } const n=w.s.tick/TURN; if (H) S.slots.forEach((s,i)=>{ if (s.want) sendSnap(i); }); if (!S.turns.has(n)) return false; if (n%25===0) { const h=w.hash(); if (H) { S.hashes.set(n,h); S.hashes.delete(n-1000); } else send({k:'hash',n,h},S.host); }
  const cs=S.turns.get(n); if (!H) S.turns.delete(n); S.need=n+1; w.step(cs.map(c=>c&&c.t==='sys'?{p:c.p,t:'sys',ai:c.ai}:Sim.clean(c,c.p)).filter(Boolean)); return true; }
function order(c){ if (H) { const q=Sim.clean(c,0); if (q) S.q.push(q); } else S.out.push([++S.seq,c]); }
const behind=()=>S?(H?S.made:Math.max(S.top||0,S.need))-S.world.s.tick/TURN:0;
return {host,join,stop,setTeam,setOpt,setKd,setCo,addAI,kick,begin,step,order,behind,get live(){return !!(S&&S.on);},get isHost(){return H;},get S(){return S;}};
})();
