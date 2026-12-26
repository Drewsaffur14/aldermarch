/* Small drawn symbols for buttons (upgrades, orders, goods). The 3D models are in models.js. */
const Art = (() => {
const INK='#2b2420';
const TEAM=[{m:'#3f74e0',l:'#3f74e0'},{m:'#d83f3a',l:'#d83f3a'},{m:'#9a55e0',l:'#9a55e0'},{m:'#f0862a',l:'#f0862a'}];
const mk=(w,h)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; };
const P=(g,pts,f,s=INK,w=.045)=>{ g.beginPath(); pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y)); g.closePath(); if (f) { g.fillStyle=f; g.fill(); } if (s) { g.strokeStyle=s; g.lineWidth=w; g.lineJoin='round'; g.stroke(); } };
const R=(g,x,y,w,h,f,s,lw)=>P(g,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],f,s,lw);
const C=(g,x,y,rx,ry,f,s=INK,w=.045)=>{ g.beginPath(); g.ellipse(x,y,rx,ry,0,0,7); if (f) { g.fillStyle=f; g.fill(); } if (s) { g.strokeStyle=s; g.lineWidth=w; g.stroke(); } };
const L=(g,pts,s=INK,w=.05)=>{ g.beginPath(); pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y)); g.strokeStyle=s; g.lineWidth=w; g.lineCap=g.lineJoin='round'; g.stroke(); };

const icons={food:g=>{ C(g,0,-.18,.33,.35,'#ff5a4f'); L(g,[[0,-.5],[.06,-.68]],'#5a3422',.07); C(g,.17,-.62,.13,.07,'#6fd44f'); },wood:g=>{ for (const [x,y] of [[-.2,.02],[.2,.02],[0,-.32]]) { C(g,x,y,.2,.2,'#b8733a'); C(g,x,y,.11,.11,'#f0c48a',null); } },stone:g=>{ P(g,[[-.4,.15],[-.3,-.3],[0,-.45],[.35,-.15],[.4,.15]],'#c3cad2'); P(g,[[-.3,-.3],[0,-.45],[.05,-.15],[-.15,-.05]],'#eef2f5',null); },age:g=>P(g,[[-.35,.1],[-.42,-.4],[-.18,-.2],[0,-.55],[.18,-.2],[.42,-.4],[.35,.1]],'#ffcf3d'),
 tools:g=>{ L(g,[[-.3,.2],[.2,-.45]],'#7d4f25',.1); L(g,[[-.05,-.55],[.22,-.45],[.4,-.2]],'#9aa5b1',.13); }, blades:g=>{ L(g,[[-.3,.2],[.35,-.55]],INK,.2); L(g,[[-.3,.2],[.35,-.55]],'#9aa5b1',.12); L(g,[[-.32,-.12],[-.02,.18]],'#ffcf3d',.09); },
 arrows:g=>{ for (const d of [-.16,.16]) { L(g,[[-.35+d,.2+d*.6],[.22+d,-.4+d*.6]],'#7d4f25',.07); P(g,[[.16+d,-.5+d*.6],[.4+d,-.58+d*.6],[.32+d,-.32+d*.6]],'#9aa5b1'); } }, armour:g=>{ P(g,[[-.4,-.5],[-.15,-.55],[0,-.42],[.15,-.55],[.4,-.5],[.3,-.2],[.27,.2],[-.27,.2],[-.3,-.2]],'#9aa5b1'); L(g,[[0,-.4],[0,.18]],INK,.04); },
 stop:g=>R(g,-.28,-.45,.56,.56,'#e5484d'), charge:g=>{ L(g,[[-.35,.15],[.3,-.5]],'#9aa5b1',.12); L(g,[[.35,.15],[-.3,-.5]],'#9aa5b1',.12); }, raze:g=>{ P(g,[[-.3,.15],[-.32,-.15],[-.12,-.3],[-.05,-.62],[.18,-.3],[.32,-.12],[.28,.15]],'#ff8a2b'); P(g,[[-.12,.15],[0,-.22],[.14,.15]],'#ffcf3d',null); } };
function icon(cv,key){ const g=cv.getContext('2d'), w=cv.width; g.setTransform(1,0,0,1,0,0); g.clearRect(0,0,w,w); if (icons[key]) { g.translate(w/2,w*.68); g.scale(w*.92,w*.92); icons[key](g); } return cv; }
return {icon,TEAM,mk};
})();
