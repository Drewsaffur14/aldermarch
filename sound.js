/*! Crownwinter. Copyright (c) 2026 Drewsaffur14. All rights reserved. Not open source: see LICENSE. */
/* Crownwinter sound: every effect and the lute music are synthesised here, so there are no audio files. */
const Snd = (() => {
let A=null, fxG, muG, noise, on={fx:true,music:true}, last={}, timer=0, deg=7, beat=0;
try { Object.assign(on, JSON.parse(localStorage.getItem('aldermarch-sound')||'{}')); } catch(e){}
function wake(){ try { if (!A) { A=new (window.AudioContext||window.webkitAudioContext)(); fxG=A.createGain(); muG=A.createGain(); fxG.gain.value=.5; muG.gain.value=.16; fxG.connect(A.destination); muG.connect(A.destination);
    noise=A.createBuffer(1,A.sampleRate,A.sampleRate); const d=noise.getChannelData(0); for (let i=0;i<d.length;i++) d[i]=Math.random()*2-1; timer=setInterval(lute,420); }
  if (A.state!=='running') A.resume(); } catch(e){} }
for (const t of ['pointerdown','pointerup','touchend','click','keydown']) addEventListener(t,wake,true);
document.addEventListener('visibilitychange',()=>{ if (A) (document.hidden?A.suspend():A.resume())?.catch?.(()=>{}); });
const tone=(f,t,v,type='triangle',f2,at=0,out=fxG)=>{ const o=A.createOscillator(), g=A.createGain(), s=A.currentTime+at; o.type=type; o.frequency.setValueAtTime(f,s); if (f2) o.frequency.exponentialRampToValueAtTime(f2,s+t); g.gain.setValueAtTime(.0001,s); g.gain.exponentialRampToValueAtTime(v,s+.008); g.gain.exponentialRampToValueAtTime(.0001,s+t); o.connect(g).connect(out); o.start(s); o.stop(s+t+.02); };
const hiss=(t,v,f,q=1,type='bandpass',at=0)=>{ const b=A.createBufferSource(), F=A.createBiquadFilter(), g=A.createGain(), s=A.currentTime+at; b.buffer=noise; F.type=type; F.frequency.value=f; F.Q.value=q; g.gain.setValueAtTime(v,s); g.gain.exponentialRampToValueAtTime(.0001,s+t); b.connect(F).connect(g).connect(fxG); b.start(s,Math.random()*.6,t+.02); };
const S={ select:()=>tone(520,.07,.16), order:()=>{ tone(330,.08,.18); tone(440,.09,.16,'triangle',0,.06); }, click:()=>tone(700,.04,.1), error:()=>tone(170,.16,.16,'square',120),
  clash:()=>{ hiss(.07,.22,3600,4); tone(1500+Math.random()*700,.09,.05,'square',900); }, thud:()=>{ hiss(.09,.3,420,1,'lowpass'); tone(120,.1,.2,'sine',60); }, bow:()=>hiss(.09,.13,2400,2), chop:()=>{ hiss(.05,.11,900,3); tone(190+Math.random()*50,.06,.07,'triangle',120); }, pick:()=>{ tone(1750+Math.random()*500,.1,.035,'triangle',1400); hiss(.04,.08,2600,3); }, tap:()=>{ tone(300+Math.random()*60,.05,.06,'triangle',200); hiss(.03,.05,1500,2); }, dig:()=>hiss(.09,.05,520,1), plop:()=>{ tone(520,.09,.05,'sine',190); hiss(.08,.04,1200,1); }, splash:()=>{ hiss(.28,.11,1500,.8); tone(420,.12,.05,'sine',150); }, creak:()=>{ tone(150,.5,.05,'sawtooth',70); hiss(.5,.05,700,2); }, thump:()=>{ hiss(.35,.24,260,1,'lowpass'); hiss(.4,.07,1800,1); tone(85,.22,.2,'sine',45); },
  boom:()=>{ hiss(.5,.6,220,1,'lowpass'); tone(80,.45,.45,'sine',35); }, fall:()=>{ hiss(1.1,.6,300,1,'lowpass'); hiss(.5,.2,1400,1,'bandpass',.1); }, build:()=>{ tone(392,.12,.18); tone(523,.2,.18,'triangle',0,.1); }, born:()=>tone(440,.1,.09,'triangle',560),
  bell:()=>{ for (let i=0;i<4;i++) { tone(660,.7,.16,'sine',0,i*.34); tone(1320,.4,.05,'sine',0,i*.34); } }, howl:()=>{ tone(300,1.2,.13,'triangle',560); tone(560,.9,.1,'triangle',330,1.1); }, horn:()=>{ for (const [f,a] of [[196,0],[196,.28],[294,.5]]) { tone(f,.4,.17,'sawtooth',0,a); tone(f*2,.4,.05,'triangle',0,a); } }, fanfare:()=>[392,494,587,784].forEach((f,i)=>{ tone(f,.5,.15,'sawtooth',0,i*.13); tone(f/2,.5,.12,'triangle',0,i*.13); }), lose:()=>[392,349,311,233].forEach((f,i)=>tone(f,.7,.17,'sawtooth',0,i*.28)) };
const GAP={clash:.07,thud:.09,bow:.06,chop:.16,pick:.14,tap:.12,dig:.3,plop:.4,splash:.4,creak:.4,thump:.3,born:.2,horn:3,select:.05};
function play(n,v){ if (!A||!on.fx||A.state!=='running') return; const t=A.currentTime; if (t-(last[n]||-9)<(GAP[n]||.05)) return; last[n]=t; try { S[n](); } catch(e){} }
/* a wandering melody in D dorian over a slow drone */
const SC=[0,2,3,5,7,9,10], hz=d=>146.83*Math.pow(2,(Math.floor(d/7)*12+SC[((d%7)+7)%7])/12);
function pluck(f,v,at=0){ tone(f,1.3,v,'triangle',0,at,muG); tone(f*2,.5,v*.35,'triangle',0,at,muG); }
function lute(){ if (!on.music||!A||A.state!=='running'||document.hidden) return; const b=beat++%32; if (b%8===0) { const r=[0,-3,-2,0][b/8]; pluck(hz(r),.5); pluck(hz(r+4),.3,.05); } if (b>27) return; if (b%2===0||Math.random()<.35) { deg+=[-2,-1,-1,1,1,2][Math.random()*6|0]; if (deg>13) deg-=3; if (deg<4) deg+=3; if (b%8===0) deg=[7,11,9,7][b/8]; pluck(hz(deg),.42); } }
const set=(k,v)=>{ on[k]=v; try { localStorage.setItem('aldermarch-sound',JSON.stringify(on)); } catch(e){} };
return {play,set,on};
})();
