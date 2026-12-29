/*! Crownwinter. Copyright (c) 2026 Drewsaffur14. All rights reserved. Not open source: see LICENSE. */
/* The game, once called Aldermarch, now lives at crownwinter.github.io. On the old addresses only: people with nothing saved go straight there (invite links included);
   people with progress in this browser are told how to bring it along, and can stay as long as they need. Does nothing anywhere else. */
(() => {
const NEW='https://crownwinter.github.io', OLD=['drewsaffur14.github.io','aldermarch.github.io'];
const at=window.AM_HOST||location.hostname; if (!OLD.includes(at)) return;
const to=NEW+(location.pathname.replace(/^\/aldermarch(?=\/|$)/,'')||'/')+location.search+location.hash, get=k=>{ try { return JSON.parse(localStorage.getItem(k)||'null'); } catch(e) { return null; } }, raw=k=>{ try { return localStorage.getItem(k); } catch(e) { return null; } };
let stay=false; try { stay=sessionStorage.getItem('aldermarch-stay')==='1'; } catch(e){}
const me=get('aldermarch-account2'), r=get('aldermarch-renown')||{}, has=!!(me||raw('aldermarch-save-1')||r.crowns>0||r.games>0||r.wins>0);
if (!has) { location.replace(to); return; }
if (stay) return;
addEventListener('DOMContentLoaded',()=>{ const d=document.createElement('div'); d.id='moved'; d.setAttribute('role','dialog'); d.setAttribute('aria-modal','true'); d.setAttribute('aria-labelledby','moved-h');
  d.innerHTML='<style>#moved{position:fixed;inset:0;z-index:99999;overflow:auto;padding:16px;display:grid;place-items:center;background:rgba(30,18,24,.78);touch-action:auto}#moved>div{box-sizing:border-box;width:min(440px,100%);padding:24px;border-radius:18px;background:#fbf7ec;color:#2b2420;border:3px solid #2b2420;font:500 18px/1.4 "Alegreya Sans",system-ui,sans-serif;display:grid;gap:14px}#moved h2{margin:0;font:800 34px/1 "Grenze Gotisch","Alegreya Sans",serif;color:#a92c24}#moved p{margin:0;overflow-wrap:anywhere}#moved a,#moved button{box-sizing:border-box;display:block;width:100%;min-height:50px;padding:13px 16px;border-radius:12px;border:3px solid #2b2420;font:800 18px/1.2 "Alegreya Sans",system-ui,sans-serif;text-align:center;text-decoration:none;cursor:pointer}#moved .go{background:#c4382f;color:#fff}#moved .st{background:#fff;color:#2b2420}</style><div><h2 id="moved-h">Aldermarch is now Crownwinter</h2><p>The game now lives at <b>crownwinter.github.io</b>.</p><p class="t"></p><a class="go"></a><button class="st"></button></div>';
  const q=s=>d.querySelector(s); q('.go').href=to;
  if (me) { q('.t').textContent='Sign in there as '+(me.email||'your account')+' with the same password, and your level and saved match come with you.'; q('.go').textContent='Go to the new address'; q('.st').textContent='Stay here for now'; }
  else { q('.t').textContent='You have progress in this browser, but no account. To keep it, stay here, make a free account from the menu, then sign in at the new address.'; q('.go').textContent='Leave it and start fresh'; q('.st').textContent='Stay and make an account'; const a=q('.go'), b=q('.st'); b.className='go'; a.className='st'; a.before(b); }
  const s=q('button'); s.onclick=()=>{ try { sessionStorage.setItem('aldermarch-stay','1'); } catch(e){} d.remove(); }; document.body.append(d); (me?q('a'):s).focus(); });
})();
