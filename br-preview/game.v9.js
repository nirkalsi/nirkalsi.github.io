(function(){
const ME=MathEngine, P=ME.prepare(ME.CFG), C=ME.CFG, R=P.reels, ROWS=P.rows;
const $=id=>document.getElementById(id), stage=$('stage');
let DY=0;
function fit(){const s=Math.min(innerWidth/720,innerHeight/1280);
 let H=Math.round(innerHeight/s);if(H<1280)H=1280;if(H>2400)H=2400;
 const satPx=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sat-top'))||0;
 DY=H>1280?Math.min(H-1280,Math.max((H-1280)/2,satPx/s+6)):0;
 const cv2=$('cv');if(cv2){cv2.height=H;cv2.style.height=H+'px';}stage.style.height=H+'px';
 stage.style.transform=`scale(${s})`;stage.style.marginLeft=`${-360*s}px`;}
addEventListener('resize',fit);fit();
const store={get(k,d){try{const v=localStorage.getItem('br_'+k);return v===null?d:JSON.parse(v);}catch(e){return d;}},set(k,v){try{localStorage.setItem('br_'+k,JSON.stringify(v));}catch(e){}}};
const sleep=ms=>new Promise(r=>setTimeout(r,turbo?ms/3:ms));
const fmt=n=>Math.round(n).toLocaleString('en-US');
let balance=store.get('bal',10000), betIdx=store.get('bet',1), turbo=false, sound=true, busy=false;
const BETS=[10,20,50,100,200,500];
// ---------- audio (synthesized, original) ----------
let ac; function A(){if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)();}catch(e){}}return ac;}
function tone(f,d=.15,type='sine',v=.15,when=0){if(!sound)return;const a=A();if(!a)return;const t=a.currentTime+when,o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+d);}
const sfx={click:()=>tone(300,.05,'square',.06),stop:()=>tone(180,.08,'triangle',.18),
 ding:n=>{const f=520*Math.pow(1.0595,Math.min(n,24));tone(f,.5,'sine',.2);tone(f*2,.4,'sine',.07);},
 win:()=>[523,659,784,1047].forEach((f,i)=>tone(f,.25,'triangle',.15,i*.09)),
 near:()=>{tone(220,.4,'sawtooth',.08);tone(215,.4,'sawtooth',.08);},
 reset:()=>{tone(880,.12,'square',.08);tone(1175,.2,'square',.08,.1);},
 jp:()=>[392,523,659,784,1047,1319].forEach((f,i)=>tone(f,.4,'triangle',.18,i*.12)),
 coin:n=>tone(900+n*30,.06,'square',.05)};
// ---------- state ----------
let grid=null, baseGrid=null, cellState={}, winFx=null, spinning=[false,false,false,false,false], reelOff=[0,0,0,0,0], reelBounce=[0,0,0,0,0], strips=[[],[],[],[],[]];
let win=0, dispWin=0, winLabel='WIN', featureOn=false, lamps=3, bellCount=0, bannerT=0, banner='', shake=0, particles=[], floaters=[], rings=[], winPulse=0, flash=0, emptySpin={};
const SYMS=P.symIds.filter(s=>s!=='BELL').concat(['BELL','WILD']);
const rnd=n=>Math.floor(Math.random()*n);
const cv=$('cv'), g=cv.getContext('2d');
const CW=136, CH=176, GX=20, GY=300, GW=CW*R, GH=CH*ROWS;
const now=()=>performance.now();
const fmtS=n=>Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,'\u2009');
// ---------- drawing helpers ----------
const PAL={gold:['#6e3500','#d98a00','#ffe680','#fffbd0','#ffd24a','#c47a00','#5a2a00'],blue:['#0a0f6e','#2a3cff','#9ab0ff','#e8eeff','#5a7cff','#1a28b0','#060a4a'],purple:['#3a0a6e','#8a2aff','#d0a0ff','#f5e8ff','#a05aff','#5a1ab0','#25064a'],amber:['#6e3a00','#ff9d20','#ffd9a0','#fff4e0','#ffb040','#a05e10','#3a2004'],red:['#6e0010','#e02030','#ff9aa0','#ffe8ea','#ff5a60','#a01020','#4a0008'],green:['#064a1a','#1ab04a','#9affb0','#e8fff0','#4aff80','#0a7a2a','#032a0e']};
function palFor(bv){if(!bv||!bv.jackpot)return PAL.gold;return {MINI:PAL.amber,MINOR:PAL.blue,MAJOR:PAL.red,GRAND:PAL.green}[bv.jackpot];}
function bellPath(x,y,w,h){ // crown, shoulders, flared skirt
 g.beginPath();g.moveTo(x-w*.09,y-h*.5);g.quadraticCurveTo(x,y-h*.58,x+w*.09,y-h*.5);
 g.bezierCurveTo(x+w*.3,y-h*.46,x+w*.36,y-h*.12,x+w*.4,y+h*.14);
 g.bezierCurveTo(x+w*.42,y+h*.26,x+w*.5,y+h*.3,x+w*.52,y+h*.38);
 g.lineTo(x-w*.52,y+h*.38);g.bezierCurveTo(x-w*.5,y+h*.3,x-w*.42,y+h*.26,x-w*.4,y+h*.14);
 g.bezierCurveTo(x-w*.36,y-h*.12,x-w*.3,y-h*.46,x-w*.09,y-h*.5);g.closePath();}
function drawBell(x,y,s,bv,o={}){
 const w=s*.95,h=s*1.0,p=palFor(bv),t=o.t||0;
 g.save();g.translate(x,y);if(o.rot){g.translate(0,-h*.5);g.rotate(o.rot);g.translate(0,h*.5);}x=0;y=0;
 if(o.glow){g.shadowColor=bv&&bv.jackpot?p[1]:'#ffc21a';g.shadowBlur=o.glow;}
 const gr=g.createLinearGradient(-w*.52,0,w*.52,0);[0,.14,.32,.46,.62,.82,1].forEach((st,i)=>gr.addColorStop(st,[p[6],p[0],p[1],p[3],p[4],p[5],p[6]][i]));
 bellPath(x,y,w,h);g.fillStyle=gr;g.fill();g.shadowBlur=0;
 g.save();bellPath(x,y,w,h);g.clip();
 const vg=g.createLinearGradient(0,-h*.5,0,h*.4);vg.addColorStop(0,'rgba(255,255,255,.28)');vg.addColorStop(.4,'rgba(255,255,255,0)');vg.addColorStop(1,'rgba(40,10,0,.45)');g.fillStyle=vg;g.fillRect(-w,-h,w*2,h*2);
 g.fillStyle='rgba(255,255,255,.5)';g.beginPath();g.ellipse(-w*.2,-h*.18,w*.05,h*.22,.12,0,7);g.fill();
 g.fillStyle='rgba(255,255,255,.22)';g.beginPath();g.ellipse(w*.24,h*.02,w*.025,h*.14,-.1,0,7);g.fill();
 // band ring
 g.strokeStyle='rgba(90,40,0,.45)';g.lineWidth=2;g.beginPath();g.ellipse(0,-h*.27,w*.33,h*.05,0,0,Math.PI);g.stroke();
 if(o.shine!==undefined&&o.shine>0&&o.shine<1){const sx=-w*.7+o.shine*w*1.5;g.fillStyle='rgba(255,255,255,.75)';g.save();g.translate(sx,0);g.rotate(.4);g.fillRect(-w*.07,-h,w*.14,h*2);g.restore();}
 g.restore();
 g.lineWidth=2.5;g.strokeStyle=p[6];bellPath(x,y,w,h);g.stroke();
 // lip
 g.beginPath();g.ellipse(0,h*.38,w*.52,h*.065,0,0,7);const lg=g.createLinearGradient(-w*.5,0,w*.5,0);lg.addColorStop(0,p[6]);lg.addColorStop(.5,p[2]);lg.addColorStop(1,p[6]);g.fillStyle=lg;g.fill();g.strokeStyle=p[6];g.stroke();
 g.beginPath();g.ellipse(0,h*.385,w*.4,h*.035,0,0,7);g.fillStyle='#1a0a00';g.fill();
 // clapper
 const cg=g.createRadialGradient(-w*.03,h*.43,1,0,h*.45,w*.1);cg.addColorStop(0,p[3]);cg.addColorStop(1,p[0]);const cx2=(o.clap||0)*w*.16;g.strokeStyle=p[6];g.lineWidth=3;g.beginPath();g.moveTo(0,h*.36);g.lineTo(cx2,h*.45);g.stroke();g.beginPath();g.arc(cx2,h*.45,w*.095,0,7);g.fillStyle=cg;g.fill();g.strokeStyle=p[6];g.lineWidth=2;g.stroke();
 // crown knob
 g.beginPath();g.arc(0,-h*.53,w*.06,0,7);g.fillStyle=p[2];g.fill();g.stroke();
 // value plate
 if(bv){const jp=bv.jackpot,label=jp||(o.mult?String(bv.value):fmtS(bv.value*BETS[betIdx])),pw=w*(jp?.7:.74),ph=h*.22,py=h*.06;
  g.beginPath();g.roundRect?g.roundRect(-pw/2,py-ph/2,pw,ph,ph*.45):g.rect(-pw/2,py-ph/2,pw,ph);
  const pg=g.createLinearGradient(0,py-ph/2,0,py+ph/2);pg.addColorStop(0,'#3a4aa8');pg.addColorStop(.5,'#141c6a');pg.addColorStop(1,'#080c3a');g.fillStyle=pg;g.fill();g.strokeStyle='#c9d4ff';g.lineWidth=2;g.stroke();
  {const fs0=ph*(jp?.52:.72);g.font=`900 ${fs0}px system-ui,Arial`;const mw=g.measureText(label).width,mx=pw*.9,fs=mw>mx?fs0*mx/mw:fs0;g.font=`900 ${fs}px system-ui,Arial`;}g.textAlign='center';g.textBaseline='middle';g.lineWidth=3;g.strokeStyle='#000a40';g.strokeText(label,0,py+1);g.fillStyle='#fff';g.fillText(label,0,py+1);}
 if(o.sub){g.font=`900 ${h*.15}px system-ui,Arial`;g.textAlign='center';g.textBaseline='middle';g.lineWidth=4;g.strokeStyle='rgba(20,5,0,.9)';g.strokeText(o.sub,0,h*.255);g.fillStyle='#fff8c0';g.fillText(o.sub,0,h*.255);}
 g.restore();}
function sphere(x,y,r,c,o={}){ // c=[light,mid,dark,rim]
 g.save();g.shadowColor='rgba(0,0,0,.45)';g.shadowBlur=r*.3;g.shadowOffsetY=r*.16;
 const gr=g.createRadialGradient(x-r*.32,y-r*.38,r*.04,x,y,r*1.08);gr.addColorStop(0,c[0]);gr.addColorStop(.38,c[1]);gr.addColorStop(.82,c[2]);gr.addColorStop(1,'rgba(0,0,0,.55)');g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=gr;g.fill();g.restore();
 g.save();g.beginPath();g.arc(x,y,r,0,7);g.clip();
 // ambient occlusion crescent lower-right
 const ao=g.createRadialGradient(x+r*.25,y+r*.4,r*.25,x+r*.25,y+r*.4,r*1.15);ao.addColorStop(0,'rgba(0,0,0,0)');ao.addColorStop(.75,'rgba(10,0,10,.28)');ao.addColorStop(1,'rgba(8,0,8,.5)');g.fillStyle=ao;g.fillRect(x-r,y-r,r*2,r*2);
 // bounce light from below (rim color)
 const rl=g.createRadialGradient(x+r*.05,y+r*1.05,r*.15,x+r*.05,y+r*.85,r*.85);rl.addColorStop(0,c[3]||'rgba(255,255,255,.35)');rl.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=rl;g.fillRect(x-r,y-r,r*2,r*2);
 // fresnel rim: bright edge upper-left, thin dark edge lower-right
 g.lineWidth=Math.max(1.2,r*.1);g.strokeStyle='rgba(255,255,255,.55)';g.beginPath();g.arc(x,y,r*.87,-2.65,-1.15);g.stroke();
 g.lineWidth=Math.max(1,r*.07);g.strokeStyle='rgba(0,0,0,.35)';g.beginPath();g.arc(x,y,r*.9,.35,1.5);g.stroke();
 g.restore();
 g.lineWidth=Math.max(1.5,r*.05);g.strokeStyle='rgba(20,0,8,.55)';g.beginPath();g.arc(x,y,r,0,7);g.stroke();
 if(!o.nospec){const t=typeof bgT!=='undefined'?bgT:0,dx=Math.sin(t*.9+x*.013)*r*.06,dy=Math.cos(t*.7+y*.017)*r*.04;
  g.save();g.translate(x-r*.36+dx,y-r*.45+dy);g.rotate(-.7);const sp=g.createRadialGradient(0,0,0,0,0,r*.38);sp.addColorStop(0,'rgba(255,255,255,.98)');sp.addColorStop(.55,'rgba(255,255,255,.55)');sp.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=sp;g.beginPath();g.ellipse(0,0,r*.38,r*.22,0,0,7);g.fill();g.restore();
  g.fillStyle='#fff';g.beginPath();g.arc(x-r*.13+dx,y-r*.68+dy,r*.075,0,7);g.fill();
  g.fillStyle='rgba(255,255,255,.5)';g.beginPath();g.arc(x+r*.42,y+r*.3,r*.05,0,7);g.fill();}}
function droplet(x,y,r){g.save();const dg=g.createRadialGradient(x-r*.3,y-r*.35,r*.05,x,y,r);dg.addColorStop(0,'rgba(255,255,255,.85)');dg.addColorStop(.4,'rgba(255,255,255,.25)');dg.addColorStop(1,'rgba(200,220,255,.12)');g.fillStyle=dg;g.beginPath();g.ellipse(x,y,r*.72,r,0,0,7);g.fill();g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.arc(x-r*.22,y-r*.32,r*.16,0,7);g.fill();g.restore();}
function leaf(x,y,len,ang,c1='#7ae04a',c2='#1f7a22'){g.save();g.translate(x,y);g.rotate(ang);g.beginPath();g.moveTo(0,0);g.bezierCurveTo(len*.3,-len*.32,len*.75,-len*.28,len,0);g.bezierCurveTo(len*.75,len*.28,len*.3,len*.32,0,0);const lg=g.createLinearGradient(0,-len*.3,0,len*.3);lg.addColorStop(0,c1);lg.addColorStop(1,c2);g.fillStyle=lg;g.fill();g.strokeStyle='#0f4a14';g.lineWidth=2;g.stroke();g.strokeStyle='rgba(255,255,255,.4)';g.lineWidth=1.5;g.beginPath();g.moveTo(len*.05,0);g.lineTo(len*.9,0);g.stroke();g.restore();}
function stem(x1,y1,cx,cy,x2,y2,w=6){g.save();g.lineCap='round';g.strokeStyle='#3a2208';g.lineWidth=w+2;g.beginPath();g.moveTo(x1,y1);g.quadraticCurveTo(cx,cy,x2,y2);g.stroke();g.strokeStyle='#8aa83a';g.lineWidth=w;g.beginPath();g.moveTo(x1,y1);g.quadraticCurveTo(cx,cy,x2,y2);g.stroke();g.strokeStyle='rgba(255,255,255,.35)';g.lineWidth=w*.3;g.beginPath();g.moveTo(x1-1,y1);g.quadraticCurveTo(cx-1,cy,x2-1,y2);g.stroke();g.restore();}
function groundShadow(x,y,rx){g.save();g.fillStyle='rgba(0,0,0,.35)';g.beginPath();g.ellipse(x,y,rx,rx*.16,0,0,7);g.fill();g.restore();}
function bevelText(t,x,y,size,c,font){g.font=`900 ${size}px ${font}`;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=size*.2;g.strokeStyle=c.out;g.strokeText(t,x,y+size*.04);g.lineWidth=size*.12;g.strokeStyle=c.rim;g.strokeText(t,x,y);const gr=g.createLinearGradient(0,y-size*.5,0,y+size*.5);c.fill.forEach((st,i)=>gr.addColorStop(i/(c.fill.length-1),st));g.fillStyle=gr;g.fillText(t,x,y);g.save();g.beginPath();g.rect(x-size*2,y-size*.5,size*4,size*.45);g.clip();g.fillStyle='rgba(255,255,255,.35)';g.fillText(t,x,y);g.restore();}
function flatBall(x,y,r,base,dark,light){
 g.beginPath();g.arc(x,y,r,0,7);g.fillStyle='#fff';g.fill();
 const r2=r*.86,gr=g.createRadialGradient(x-r2*.3,y-r2*.36,r2*.1,x,y,r2*1.06);
 gr.addColorStop(0,light);gr.addColorStop(.52,base);gr.addColorStop(1,dark);
 g.beginPath();g.arc(x,y,r2,0,7);g.fillStyle=gr;g.fill();
 g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.ellipse(x-r2*.36,y-r2*.44,r2*.3,r2*.16,-.55,0,7);g.fill();}
function flatLeaf(x,y,len,ang){
 const p=()=>{g.beginPath();g.moveTo(0,0);g.bezierCurveTo(len*.3,-len*.34,len*.78,-len*.28,len,0);g.bezierCurveTo(len*.78,len*.28,len*.3,len*.34,0,0);g.closePath();};
 g.save();g.translate(x,y);g.rotate(ang);
 g.save();g.scale(1.16,1.22);p();g.fillStyle='#fff';g.fill();g.restore();
 p();const lg=g.createLinearGradient(0,-len*.3,0,len*.3);lg.addColorStop(0,'#5ac83a');lg.addColorStop(1,'#1a6a1a');g.fillStyle=lg;g.fill();
 g.strokeStyle='#0c4a12';g.lineWidth=2;g.stroke();
 g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=1.5;g.beginPath();g.moveTo(len*.08,0);g.lineTo(len*.88,0);g.stroke();g.restore();}
function flatStem(x1,y1,cx,cy,x2,y2,w=6){
 g.save();g.lineCap='round';
 g.strokeStyle='#fff';g.lineWidth=w+6;g.beginPath();g.moveTo(x1,y1);g.quadraticCurveTo(cx,cy,x2,y2);g.stroke();
 g.strokeStyle='#2e8a2e';g.lineWidth=w;g.beginPath();g.moveTo(x1,y1);g.quadraticCurveTo(cx,cy,x2,y2);g.stroke();g.restore();}
function drawSym(sym,x,y,s,bv,o={}){
 g.save();g.lineJoin='round';
 switch(sym){
 case 'CHERRY':{
  flatStem(x-s*.2,y+s*.12,x-s*.14,y-s*.3,x+s*.06,y-s*.44,6);
  flatStem(x+s*.22,y+s*.18,x+s*.26,y-s*.24,x+s*.06,y-s*.44,6);
  flatLeaf(x+s*.06,y-s*.44,s*.36,-.5);
  flatBall(x-s*.2,y+s*.2,s*.25,'#f01838','#7a000c','#ff7a8a');
  flatBall(x+s*.22,y+s*.26,s*.25,'#f01838','#7a000c','#ff7a8a');break;}
 case 'LEMON':{g.save();g.translate(x,y+s*.02);g.rotate(-.32);
  const lp=()=>{g.beginPath();g.moveTo(-s*.48,0);g.quadraticCurveTo(-s*.42,-s*.08,-s*.34,-s*.16);g.bezierCurveTo(-s*.18,-s*.34,s*.18,-s*.34,s*.34,-s*.16);g.quadraticCurveTo(s*.42,-s*.08,s*.48,0);g.quadraticCurveTo(s*.42,s*.08,s*.34,s*.16);g.bezierCurveTo(s*.18,s*.34,-s*.18,s*.34,-s*.34,s*.16);g.quadraticCurveTo(-s*.42,s*.08,-s*.48,0);g.closePath();};
  g.save();g.scale(1.08,1.12);lp();g.fillStyle='#fff';g.fill();g.restore();
  lp();const lg=g.createRadialGradient(-s*.1,-s*.12,4,0,0,s*.55);lg.addColorStop(0,'#fff9b0');lg.addColorStop(.5,'#ffd800');lg.addColorStop(1,'#d89a00');g.fillStyle=lg;g.fill();g.strokeStyle='#a87a00';g.lineWidth=2.5;g.stroke();
  g.fillStyle='rgba(255,255,255,.85)';g.beginPath();g.ellipse(-s*.14,-s*.15,s*.16,s*.06,-.15,0,7);g.fill();
  g.restore();
  flatLeaf(x+s*.3,y-s*.28,s*.26,-.9);break;}
 case 'ORANGE':{flatBall(x,y+s*.04,s*.4,'#ff9010','#b34a00','#ffc060');
  g.fillStyle='#c85a00';g.beginPath();g.arc(x,y-s*.32,s*.045,0,7);g.fill();g.strokeStyle='#8a3a00';g.lineWidth=2;g.stroke();break;}
 case 'PLUM':{
  flatStem(x+s*.12,y-s*.22,x+s*.12,y-s*.38,x+s*.02,y-s*.46,5);
  flatLeaf(x,y-s*.44,s*.28,-.5);
  flatBall(x+s*.17,y+s*.06,s*.27,'#7a1ac8','#26044a','#b87aff');
  flatBall(x-s*.15,y+s*.2,s*.27,'#7a1ac8','#26044a','#b87aff');break;}
 case 'GRAPES':{
  flatStem(x,y-s*.26,x+s*.02,y-s*.38,x+s*.1,y-s*.46,6);
  flatLeaf(x+s*.08,y-s*.42,s*.34,-.5);
  [[-.18,-.12],[.06,-.14],[.26,-.02],[-.28,.04],[-.02,.06],[.2,.14],[-.16,.22],[.06,.26],[-.02,.4]].forEach(p=>flatBall(x+p[0]*s,y+p[1]*s,s*.15,'#3a3cb0','#0a0f4a','#8a8aff'));
  break;}
 case 'WATERMELON':{g.save();g.translate(x,y-s*.1);
  g.beginPath();g.arc(0,0,s*.48,0,Math.PI);g.closePath();g.fillStyle='#fff';g.fill();
  g.beginPath();g.arc(0,0,s*.43,0,Math.PI);g.closePath();const rg=g.createLinearGradient(0,0,0,s*.43);rg.addColorStop(0,'#3ab040');rg.addColorStop(1,'#0f5a1a');g.fillStyle=rg;g.fill();
  g.save();g.beginPath();g.arc(0,0,s*.43,0,Math.PI);g.clip();g.strokeStyle='rgba(8,60,16,.6)';g.lineWidth=6;for(let i=-2;i<=2;i++){g.beginPath();g.moveTo(i*s*.16,s*.18);g.quadraticCurveTo(i*s*.22,s*.34,i*s*.3,s*.48);g.stroke();}g.restore();
  g.beginPath();g.arc(0,0,s*.35,0,Math.PI);g.closePath();g.fillStyle='#f8f4d0';g.fill();
  g.beginPath();g.arc(0,0,s*.31,0,Math.PI);g.closePath();const fg=g.createRadialGradient(0,-s*.02,3,0,s*.02,s*.34);fg.addColorStop(0,'#ff7a8a');fg.addColorStop(.6,'#f01838');fg.addColorStop(1,'#c00020');g.fillStyle=fg;g.fill();
  g.fillStyle='#1a0a10';[[-.18,.1],[0,.14],[.18,.1],[-.09,.24],[.09,.24]].forEach(p=>{g.beginPath();g.ellipse(p[0]*s,p[1]*s,s*.028,s*.05,0,0,7);g.fill();});
  g.fillStyle='rgba(255,255,255,.4)';g.beginPath();g.ellipse(-s*.12,s*.05,s*.1,s*.02,.3,0,7);g.fill();
  g.restore();break;}
 case 'SEVEN':{const c={out:'#ffffff',rim:'#8a000f',fill:['#ff8a7a','#f01820','#b00010','#700008']};
  g.save();g.shadowColor='rgba(255,120,0,.5)';g.shadowBlur=14;bevelText('7',x,y,s*1.0,c,'"Arial Black",system-ui,sans-serif');g.restore();break;}
 case 'STAR':{groundShadow(x,y+s*.42,s*.3);g.save();g.shadowColor='#ffb000';g.shadowBlur=18;
  const pts=(r1,r2)=>{const a=[];for(let i=0;i<10;i++){const ang=-Math.PI/2+i*Math.PI/5,r=i%2?r2:r1;a.push([x+Math.cos(ang)*r,y+Math.sin(ang)*r]);}return a;};
  const P1=pts(s*.48,s*.22);g.beginPath();P1.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.fillStyle='#8a3a00';g.fill();g.restore();
  for(let i=0;i<10;i+=2){const a=P1[i],bq=P1[(i+1)%10],cq=P1[(i+9)%10];g.beginPath();g.moveTo(x,y);g.lineTo(cq[0],cq[1]);g.lineTo(a[0],a[1]);g.closePath();g.fillStyle=['#fff6a0','#ffd23a'][(i/2)%2];g.fill();g.beginPath();g.moveTo(x,y);g.lineTo(a[0],a[1]);g.lineTo(bq[0],bq[1]);g.closePath();g.fillStyle=['#ff9d00','#ffb81a'][(i/2)%2];g.fill();}
  g.strokeStyle='#8a4b00';g.lineWidth=3;g.beginPath();P1.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.stroke();g.fillStyle='rgba(255,255,255,.75)';g.beginPath();g.arc(x-s*.08,y-s*.18,s*.04,0,7);g.fill();break;}
 case 'WILD':{g.save();g.shadowColor='#ff5a00';g.shadowBlur=20;g.beginPath();g.roundRect?g.roundRect(x-s*.47,y-s*.3,s*.94,s*.6,s*.14):g.rect(x-s*.47,y-s*.3,s*.94,s*.6);const wg=g.createLinearGradient(0,y-s*.3,0,y+s*.3);wg.addColorStop(0,'#7a1a8a');wg.addColorStop(.5,'#3a0a5a');wg.addColorStop(1,'#14042a');g.fillStyle=wg;g.fill();g.restore();
  g.lineWidth=5;g.strokeStyle='#ffd24a';g.stroke();g.lineWidth=2;g.strokeStyle='#7a3a00';g.beginPath();g.roundRect?g.roundRect(x-s*.43,y-s*.26,s*.86,s*.52,s*.1):g.rect(x-s*.43,y-s*.26,s*.86,s*.52);g.stroke();
  bevelText('WILD',x,y+1,s*.3,{out:'#2a0a00',rim:'#7a3a00',fill:['#fffbd0','#ffd24a','#e08a00','#8a4a00']},'"Arial Black",system-ui,sans-serif');
  g.fillStyle='#fff';g.save();g.globalAlpha=.8;star4(x-s*.38,y-s*.2,s*.07,0);star4(x+s*.38,y+s*.2,s*.06,.4);g.restore();break;}
 case 'BELL':drawBell(x,y,s*1.05,bv,o);break;}
 g.restore();}

function cellXY(r,y){return [GX+r*CW+CW/2,GY+y*CH+CH/2];}
function plate(x,y,w,h,c1,c2,rad=18,stroke){g.beginPath();g.roundRect?g.roundRect(x,y,w,h,rad):g.rect(x,y,w,h);const gr=g.createLinearGradient(0,y,0,y+h);gr.addColorStop(0,c1);gr.addColorStop(1,c2);g.fillStyle=gr;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=3;g.stroke();}}
function fitSize(t,size,maxW,font='system-ui,Arial'){g.font=`800 ${size}px ${font}`;const w=g.measureText(t).width+8;return w>maxW?Math.floor(size*maxW/w):size;}
function text(t,x,y,size,color='#fff',align='center',stroke,font='system-ui,Arial'){g.font=`800 ${size}px ${font}`;g.textAlign=align;g.textBaseline='middle';if(stroke){g.lineWidth=stroke[1];g.lineJoin='round';g.strokeStyle=stroke[0];g.strokeText(t,x,y);}g.fillStyle=color;g.fillText(t,x,y);}
function star4(x,y,r,rot){g.beginPath();for(let i=0;i<8;i++){const a=rot+i*Math.PI/4,rr=i%2?r*.18:r;g.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);}g.closePath();g.fill();}
const ease={out:t=>1-Math.pow(1-t,3),bounce:t=>{const n=7.5625,d=2.75;if(t<1/d)return n*t*t;if(t<2/d)return n*(t-=1.5/d)*t+.75;if(t<2.5/d)return n*(t-=2.25/d)*t+.9375;return n*(t-=2.625/d)*t+.984375;}};
function burst(x,y,n=24,pw=1){for(let i=0;i<n;i++){const a=Math.random()*7,v=(2+Math.random()*7)*pw;particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-2,r:2+Math.random()*4,l:1,d:.018+Math.random()*.02,k:Math.random()<.45?'star':'dot',c:['#fff6b0','#ffd24a','#ffae00','#fff'][rnd(4)],rot:Math.random()*3});}}
function ring(x,y,c='#ffe27a'){rings.push({x,y,t:0,c});}
// ---------- main draw ----------
let bgT=0,coins=[];function coinShower(n=60){for(let i=0;i<n;i++)coins.push({x:Math.random()*720,y:-30-Math.random()*500,vy:4+Math.random()*5,vx:(Math.random()-.5)*2,r:12+Math.random()*10,rot:Math.random()*6,vr:.15+Math.random()*.2});}
function drawBackground(ts){
 const HH=cv.height;const bg=g.createLinearGradient(0,0,0,HH);bg.addColorStop(0,featureOn?'#5c1010':'#571028');bg.addColorStop(.45,featureOn?'#330708':'#2c0a18');bg.addColorStop(1,'#0a0208');g.fillStyle=bg;g.fillRect(0,0,720,HH);
 // warm crown glow behind the marquee
 g.save();g.globalCompositeOperation='lighter';const cg=g.createRadialGradient(360,150,20,360,150,520);cg.addColorStop(0,featureOn?'rgba(255,150,40,.34)':'rgba(255,120,70,.30)');cg.addColorStop(.5,featureOn?'rgba(220,60,40,.14)':'rgba(230,50,90,.12)');cg.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=cg;g.fillRect(0,0,720,HH);g.restore();
 // rotating light rays
 g.save();g.globalCompositeOperation='lighter';g.translate(360,200);const n=featureOn?10:8,RAYS=featureOn?['255,180,50','255,120,40','255,70,60']:['255,190,60','255,90,50','60,215,200','255,70,170'];for(let i=0;i<n;i++){g.save();g.rotate(bgT*(featureOn?.25:.1)+i*Math.PI*2/n);const col=RAYS[i%RAYS.length],rg=g.createLinearGradient(0,0,0,900);rg.addColorStop(0,`rgba(${col},.13)`);rg.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=rg;g.beginPath();g.moveTo(0,0);g.lineTo(-60,900);g.lineTo(60,900);g.closePath();g.fill();g.restore();}g.restore();
 // bokeh lights
 g.save();g.globalCompositeOperation='lighter';const BOK=['255,205,90','255,115,65','70,220,205','255,80,165','255,170,45','120,235,150'];for(let i=0;i<14;i++){const px=(i*97+bgT*12*(i%3+1))%760-20,py=(i*181)%cv.height,a=.05+.04*Math.sin(bgT*2+i),bc=BOK[i%BOK.length];g.fillStyle=`rgba(${bc},${a})`;g.beginPath();g.arc(px,py,18+i%4*8,0,7);g.fill();}g.restore();}
function drawMarqueePanel(x,y,w,h,cx,cy){
 g.save();g.shadowColor='#ffb000';g.shadowBlur=26;metalFrame(x,y,w,h,24);g.restore();
 g.beginPath();g.roundRect?g.roundRect(x+7,y+7,w-14,h-14,18):g.rect(x+7,y+7,w-14,h-14);
 const bg=g.createLinearGradient(0,y,0,y+h);bg.addColorStop(0,'#4a1220');bg.addColorStop(.5,'#2a0a14');bg.addColorStop(1,'#16040c');g.fillStyle=bg;g.fill();
 g.save();g.beginPath();g.roundRect?g.roundRect(x+7,y+7,w-14,h-14,18):g.rect(x+7,y+7,w-14,h-14);g.clip();
 const rg=g.createRadialGradient(cx,cy,10,cx,cy,w*.55);rg.addColorStop(0,'rgba(255,180,60,.5)');rg.addColorStop(.5,'rgba(200,80,30,.18)');rg.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=rg;g.fillRect(x,y,w,h);
 g.save();g.translate(cx,cy);g.globalAlpha=.1;for(let i=0;i<24;i++){g.rotate(Math.PI/12);g.fillStyle=i%2?'#ffcf6a':'#ff9a3a';g.beginPath();g.moveTo(0,0);g.arc(0,0,w*.6,-.06,.06);g.closePath();g.fill();}g.restore();
 const sh=g.createLinearGradient(0,y+7,0,y+h*.4);sh.addColorStop(0,'rgba(255,255,255,.14)');sh.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=sh;g.fillRect(x+7,y+7,w-14,h*.4);
 g.restore();
 g.strokeStyle='rgba(255,220,120,.55)';g.lineWidth=1.5;g.beginPath();g.roundRect?g.roundRect(x+11,y+11,w-22,h-22,14):g.rect(x+11,y+11,w-22,h-22);g.stroke();
 const bx=x+14,by=y+14,bw=w-28,bh=h-28,per=2*(bw+bh),n=Math.floor(per/34);
 g.save();g.globalCompositeOperation='lighter';
 for(let i=0;i<n;i++){let d=i*per/n,px,py;if(d<bw){px=bx+d;py=by;}else if(d<bw+bh){px=bx+bw;py=by+d-bw;}else if(d<2*bw+bh){px=bx+bw-(d-bw-bh);py=by+bh;}else{px=bx;py=by+bh-(d-2*bw-bh);}
  const ph=((i-bgT*8)%6+6)%6,on=ph<3?1:.22;g.globalAlpha=on*.9;const bl=g.createRadialGradient(px,py,0,px,py,7);bl.addColorStop(0,'#fff');bl.addColorStop(.45,'#ffd76a');bl.addColorStop(1,'rgba(255,170,0,0)');g.fillStyle=bl;g.beginPath();g.arc(px,py,7,0,7);g.fill();}
 g.restore();
}
function drawTitleBar(){
 g.save();g.shadowColor='#ffb000';g.shadowBlur=18;metalFrame(20,84,680,56,16);g.restore();
 g.beginPath();g.roundRect?g.roundRect(27,90,666,44,12):g.rect(27,90,666,44);
 const pg=g.createLinearGradient(0,90,0,134);pg.addColorStop(0,'#a01830');pg.addColorStop(.45,'#6a0e20');pg.addColorStop(1,'#34060f');g.fillStyle=pg;g.fill();
 g.save();g.clip();
 const hl=g.createLinearGradient(0,90,0,112);hl.addColorStop(0,'rgba(255,255,255,.3)');hl.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=hl;g.fillRect(27,90,666,22);
 const sx=((bgT*.5)%2)*900-150;g.fillStyle='rgba(255,255,255,.10)';g.save();g.translate(sx,0);g.rotate(.35);g.fillRect(-10,80,26,70);g.restore();
 g.restore();
 g.strokeStyle='rgba(255,220,120,.6)';g.lineWidth=1.5;g.beginPath();g.roundRect?g.roundRect(31,94,658,36,9):g.rect(31,94,658,36);g.stroke();
 g.fillStyle='rgba(0,0,0,.35)';g.fillRect(29,126,662,6);
 g.save();g.globalCompositeOperation='lighter';for(let i=0;i<14;i++){const px=44+i*(632/13),py=87;const ph=((i-bgT*6)%6+6)%6,on=ph<3?1:.25;g.globalAlpha=on*.85;const bl=g.createRadialGradient(px,py,0,px,py,5);bl.addColorStop(0,'#fff');bl.addColorStop(.5,'#ffd76a');bl.addColorStop(1,'rgba(255,170,0,0)');g.fillStyle=bl;g.beginPath();g.arc(px,py,5,0,7);g.fill();}g.restore();
 drawBell(58,113,34,null,{glow:10,shine:((bgT*.9)%2.6<1)?(bgT*.9)%2.6:2});
 drawBell(662,113,34,null,{glow:10,shine:(((bgT*.9)+1.3)%2.6<1)?((bgT*.9)+1.3)%2.6:2});
 const AF='"Arial Black",system-ui,sans-serif';g.font=`900 38px ${AF}`;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
 g.lineWidth=8;g.strokeStyle='#5a2a00';g.strokeText('BELL RUSH',360,114);
 g.lineWidth=4;g.strokeStyle='#8a5a10';g.strokeText('BELL RUSH',360,113);
 const tg=g.createLinearGradient(0,94,0,132);tg.addColorStop(0,'#fffbd0');tg.addColorStop(.45,'#ffd24a');tg.addColorStop(.55,'#e0a010');tg.addColorStop(1,'#fff2a0');g.fillStyle=tg;g.fillText('BELL RUSH',360,113);
}
function drawHeader(){
 if(featureOn){
  {const AFh='"Arial Black",Impact,system-ui,sans-serif',sc=1+winPulse*.05;
   drawMarqueePanel(60,92,600,198,360,180);
   g.save();g.translate(360,178);g.scale(sc,sc);g.rotate(Math.sin(bgT*3)*.03);drawBell(0,0,150,null,{glow:30,shine:((bgT*.8)%2.4<1)?(bgT*.8)%2.4:2,clap:Math.sin(bgT*5)*.5});
   const ns=String(bellCount);g.font=`900 84px ${AFh}`;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=12;g.strokeStyle='#fff6c0';g.strokeText(ns,0,-6);const rg=g.createLinearGradient(0,-50,0,40);rg.addColorStop(0,'#ff6a4a');rg.addColorStop(.5,'#e0201a');rg.addColorStop(1,'#7a0008');g.fillStyle=rg;g.fillText(ns,0,-6);g.restore();
   g.save();g.shadowColor='#ffb000';g.shadowBlur=18+winPulse*20;plate(120,246,480,40,'#fff59a','#d49a00',12,'#ffe27a');g.restore();
   coinPile(136,252,120,7,.55);coinPile(468,252,120,7,.55);coinStack(170,248,2,.4);coinStack(545,248,3,.4);
   text('BELLS COLLECTED',360,267,fitSize('BELLS COLLECTED',30,440,AFh),'#e01e1e','center',['#fff6c0',6],AFh);}
 }else{
  const jp=[['GRAND',C.jackpots.GRAND,PAL.green],['MAJOR',C.jackpots.MAJOR,PAL.red],['MINOR',C.jackpots.MINOR,PAL.blue],['MINI',C.jackpots.MINI,PAL.amber]],bet=BETS[betIdx];
  const jb=['GRAND','MAJOR','MINOR','MINI'],AF='"Arial Black",system-ui,sans-serif';
  drawMarqueePanel(14,146,692,140,92,222);
  // big golden bell (left)
  g.save();g.translate(92,216);g.rotate(.13+Math.sin(bgT*1.6)*.04);drawBell(0,0,138,null,{glow:22,shine:((bgT*.7)%3<1)?(bgT*.7)%3:2,clap:Math.sin(bgT*1.6)*.4});g.restore();
  coinPile(22,272,140,10,.8);coinStack(56,268,3,.55);coinStack(138,272,2,.5);
  // stacked jackpot rows, right aligned, tapering
  const RX=592,RW=[410,378,346,314],RH=30;
  jp.forEach((j,i)=>{const w=RW[i],x=RX-w,y=149+i*34;
   g.save();if(i===0){g.shadowColor='#ffb000';g.shadowBlur=14+Math.sin(bgT*3)*5;}metalFrame(x,y,w,RH,12);g.restore();
   g.beginPath();g.roundRect?g.roundRect(x+4,y+4,w-8,RH-8,8):g.rect(x+4,y+4,w-8,RH-8);const lg=g.createLinearGradient(0,y+4,0,y+RH-4),RC=[['#5c0e14','#2a060a'],['#0c3820','#041a0e'],['#0e2c52','#061428'],['#4a2c0e','#221204']];lg.addColorStop(0,RC[i][0]);lg.addColorStop(1,RC[i][1]);g.fillStyle=lg;g.fill();
   g.save();g.beginPath();g.roundRect?g.roundRect(x+4,y+4,w-8,RH-8,8):g.rect(x+4,y+4,w-8,RH-8);g.clip();const hl=g.createLinearGradient(0,y+4,0,y+RH/2);hl.addColorStop(0,'rgba(255,255,255,.22)');hl.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=hl;g.fillRect(x+4,y+4,w-8,RH/2);g.restore();
   g.save();g.shadowColor=j[2][4];g.shadowBlur=9;text(jb[i],x+16,y+RH/2+1,15,j[2][4],'left',['#000',3],AF);g.restore();
   const vs=fmtS(j[1]*bet)+'.00';g.save();g.shadowColor='#ffb000';g.shadowBlur=8;text(vs,x+w-14,y+RH/2+1,fitSize(vs,25,w-120,AF),'#ffe27a','right',['#2a1000',4],AF);g.restore();
   g.save();g.translate(RX+46,y+RH/2+2);g.rotate(Math.sin(bgT*2+i*1.3)*.05);drawBell(0,0,40,{jackpot:jb[i]},{glow:10});g.restore();
  });
 }}
function bulbs(){const x0=GX-9,y0=GY-9,w=GW+18,h=GH+18,per=2*(w+h),n=Math.floor(per/30);g.save();g.globalCompositeOperation='lighter';for(let i=0;i<n;i++){let d=i*per/n,px,py;if(d<w){px=x0+d;py=y0;}else if(d<w+h){px=x0+w;py=y0+d-w;}else if(d<2*w+h){px=x0+w-(d-w-h);py=y0+h;}else{px=x0;py=y0+h-(d-2*w-h);}const ph=((i-bgT*(featureOn?22:12))%8+8)%8,on=ph<3?1:.25;g.globalAlpha=on;const rg=g.createRadialGradient(px,py,0,px,py,9);rg.addColorStop(0,'#fff');rg.addColorStop(.4,featureOn?'#ffb030':'#ffe27a');rg.addColorStop(1,'rgba(255,170,0,0)');g.fillStyle=rg;g.beginPath();g.arc(px,py,9,0,7);g.fill();}g.restore();}
function drawReels(){
 // frame
 g.save();g.shadowColor='#ffb000';g.shadowBlur=22;plate(GX-12,GY-12,GW+24,GH+24,'#ffe27a','#a85d00',18);g.restore();plate(GX-5,GY-5,GW+10,GH+10,'#1c0812','#0e040a',12);
 bulbs();
 g.save();g.beginPath();g.rect(GX,GY,GW,GH);g.clip();
 for(let r=0;r<R;r++){
  const bo=reelBounce[r];g.save();g.translate(0,bo);
  const cg=g.createLinearGradient(0,GY,0,GY+GH);cg.addColorStop(0,'#10102a');cg.addColorStop(.5,'#1c1440');cg.addColorStop(1,'#0a0a1e');g.fillStyle=cg;g.fillRect(GX+r*CW,GY-40,CW,GH+80);
  for(let y=0;y<ROWS;y++){
   const [cx,cy]=cellXY(r,y),idx=r*ROWS+y,cs=cellState[idx];
   g.strokeStyle='rgba(255,210,74,.55)';g.lineWidth=2;g.strokeRect(GX+r*CW+5,GY+y*CH+5,CW-10,CH-10);
   if(featureOn){
     const base=baseGrid&&baseGrid[r][y];
     if(cs&&cs.bell){const age=(now()-cs.t0)/1000;let dy=0,sc=1;if(cs.fresh&&age<.55){const k=Math.min(1,age/.55);dy=-(1-ease.bounce(k))*150;sc=.85+.15*ease.out(k);}
       const idle=1+Math.sin(bgT*4+idx*1.7)*.018;const popk=cs.pop>0?1+cs.pop*.28:1;
       const ph=bgT*3.4+idx*1.3,kick=Math.max(0,1-age/1.6),rot=Math.sin(ph)*(.11+.1*kick)+(cs.pop>0?Math.sin(bgT*25)*.08*cs.pop:0),clap=-Math.sin(ph-.8)*(1+kick*.5);
       g.save();g.translate(cx,cy);g.scale(sc*idle*popk,sc*idle*popk);drawBell(0,dy,CW*.98,cs.bell,{glow:cs.pop>0.1?40:20,shine:((age*1.2)%2.2)<1?(age*1.2)%2.2:2,rot,clap,t:age});g.restore();
       if(cs.pop>0)cs.pop*=.92;if(cs.pop<.02)cs.pop=0;
       if(cs.flashT>0){g.fillStyle=`rgba(255,255,220,${cs.flashT*.5})`;g.fillRect(GX+r*CW+5,GY+y*CH+5,CW-10,CH-10);cs.flashT-=.08;}
     }else if(emptySpin[idx]){
       g.save();g.beginPath();g.rect(GX+r*CW+5,GY+y*CH+5,CW-10,CH-10);g.clip();const off=(bgT*900)%CH;
       for(let k=-1;k<2;k++){const sym=SYMS[(idx*7+Math.floor(bgT*900/CH)+k+40)%SYMS.length];g.globalAlpha=.55;drawSym(sym==='BELL'?'LEMON':sym,cx,cy+k*CH+off,CW*.7);g.globalAlpha=.2;drawSym(sym==='BELL'?'LEMON':sym,cx,cy+k*CH+off-30,CW*.7);}
       g.globalAlpha=1;g.fillStyle='rgba(255,210,74,.12)';g.fillRect(GX+r*CW+5,GY+y*CH+5,CW-10,CH-10);g.restore();
     }else if(base&&base!=='BELL'){g.globalAlpha=.4;drawSym(base,cx,cy,CW*.7);g.globalAlpha=1;}
   } else if(spinning[r]){
     const off=reelOff[r]%CH,b=Math.floor(reelOff[r]/CH);
     for(let k=-1;k<ROWS+0;k++){const sym=strips[r][(b+k+400)%strips[r].length],yy=GY+(k+1)*CH-CH+off+CH/2;
       if(k===y-0||true){} }
   } else if(grid){const sym=grid[r][y];const hl=cs&&cs.hl;if(hl){const pa=.18+.12*Math.sin(bgT*10);g.fillStyle=`rgba(255,230,120,${pa})`;g.fillRect(GX+r*CW+5,GY+y*CH+5,CW-10,CH-10);}drawSym(sym,cx,cy+(hl?Math.sin(bgT*12)*3:0),CW*.8,sym==='BELL'?(cs&&cs.bell):null,{glow:hl||sym==='BELL'?16:0,shine:sym==='BELL'?((bgT*1.1)%2.4<1?(bgT*1.1)%2.4:2):undefined});}
  }
  if(spinning[r]&&!featureOn){const off=reelOff[r]%CH,b=Math.floor(reelOff[r]/CH);
   for(let k=-1;k<ROWS;k++){const sym=strips[r][(b+k+400)%strips[r].length],cx=GX+r*CW+CW/2,cy=GY+(k+1)*CH+off-CH/2;
    g.globalAlpha=.9;drawSym(sym,cx,cy,CW*.8);g.globalAlpha=.3;drawSym(sym,cx,cy-26,CW*.8);drawSym(sym,cx,cy+26,CW*.8);g.globalAlpha=1;}
   const sg=g.createLinearGradient(0,GY,0,GY+GH);sg.addColorStop(0,'rgba(0,0,0,.55)');sg.addColorStop(.2,'rgba(0,0,0,0)');sg.addColorStop(.8,'rgba(0,0,0,0)');sg.addColorStop(1,'rgba(0,0,0,.55)');g.fillStyle=sg;g.fillRect(GX+r*CW,GY,CW,GH);}
  g.restore();
  if(reelBounce[r]!==0){reelBounce[r]*=-.62;if(Math.abs(reelBounce[r])<.5)reelBounce[r]=0;}
 }
 if(winFx&&!featureOn){
  const age=(now()-winFx.t0)/1000,pulse=.75+.25*Math.sin(bgT*8);
  const inWin=new Set();winFx.lines.forEach(L=>L.cells.forEach(c=>inWin.add(c)));
  g.fillStyle=`rgba(4,2,14,${.62*Math.min(1,age*3)})`;
  for(let r=0;r<R;r++)for(let y=0;y<ROWS;y++)if(!inWin.has(r*ROWS+y))g.fillRect(GX+r*CW+3,GY+y*CH+3,CW-6,CH-6);
  winFx.lines.forEach(L=>{
   g.save();g.globalAlpha=Math.min(1,age*3);
   g.strokeStyle=`rgba(255,220,110,${.85*pulse})`;g.lineWidth=7;g.lineJoin='round';g.lineCap='round';g.shadowColor='#ffb000';g.shadowBlur=18*pulse;
   g.beginPath();L.pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();
   g.shadowBlur=0;g.strokeStyle=`rgba(255,255,240,${.9*pulse})`;g.lineWidth=2.5;g.beginPath();L.pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();
   const mid=L.pts[Math.floor(L.pts.length/2)];
   const aw=Math.max(96,fmtS(L.amt).length*26+30);
   g.fillStyle='rgba(20,8,2,.88)';g.beginPath();g.roundRect?g.roundRect(mid[0]-aw/2,mid[1]-24,aw,48,12):g.rect(mid[0]-aw/2,mid[1]-24,aw,48,12);g.fill();
   g.strokeStyle='#ffd24a';g.lineWidth=2.5;g.stroke();
   bevelText(fmtS(L.amt),mid[0],mid[1],30,{out:'#2a0a00',rim:'#8a4a00',fill:['#fffbd0','#ffd24a','#e08a00','#8a4a00']},'"Arial Black",system-ui,sans-serif');
   g.restore();});
 }
 g.restore();}
let spinHold=null,spinTimer=0,teachPop=false;let offerStep=0;let dispCredit=balance;const press={};let autoLeft=0,autoMenu=false,autoTotal=0,shopOpen=false,adState=null,confirmPack=null,adReadyAt=0,toast=null;const AD_REWARD=2000,AD_COOLDOWN=30000;const PACKS=[{c:5000,p:'0.99',tag:''},{c:15000,p:'2.99',tag:''},{c:40000,p:'4.99',tag:'+59% MORE'},{c:100000,p:'9.99',tag:'+98% MORE'},{c:250000,p:'19.99',tag:'+148% MORE'},{c:700000,p:'49.99',tag:'+178% MORE'}];PACKS.forEach(k=>k.id='coins_'+k.c);const prices={};const priceOf=k=>prices[k.id]||'\u2026';const AUTO_OPTS=[10,25,50,100];
function metalFrame(x,y,w,h,rad=14,glow=0){g.save();if(glow){g.shadowColor='#ffb000';g.shadowBlur=glow;}g.beginPath();g.roundRect?g.roundRect(x,y,w,h,rad):g.rect(x,y,w,h);const gr=g.createLinearGradient(0,y,0,y+h);gr.addColorStop(0,'#fff6c0');gr.addColorStop(.15,'#f0b020');gr.addColorStop(.5,'#9a5a00');gr.addColorStop(.85,'#e0a010');gr.addColorStop(1,'#6a3a00');g.fillStyle=gr;g.fill();g.restore();}
function glossPlate(x,y,w,h,rad,c0,c1,glow){
 const rr=(a,b,c,d,r)=>{g.beginPath();g.roundRect?g.roundRect(a,b,c,d,r):g.rect(a,b,c,d);};
 g.save();g.shadowColor='rgba(0,0,0,.55)';g.shadowBlur=10;g.shadowOffsetY=5;rr(x,y,w,h,rad);g.fillStyle='#3a1c00';g.fill();g.restore();
 if(glow){g.save();g.shadowColor='#ffb000';g.shadowBlur=glow;rr(x,y,w,h,rad);g.fillStyle='#d89a10';g.fill();g.restore();}
 rr(x,y,w,h,rad);let gr=g.createLinearGradient(0,y,0,y+h);gr.addColorStop(0,'#fff8cc');gr.addColorStop(.18,'#ffd24a');gr.addColorStop(.5,'#b06a00');gr.addColorStop(.82,'#f0b020');gr.addColorStop(1,'#7a4400');g.fillStyle=gr;g.fill();
 const b=Math.max(3,h*.09);rr(x+b,y+b,w-2*b,h-2*b,Math.max(4,rad-b));g.fillStyle='#2a1000';g.fill();
 const b2=b+2;rr(x+b2,y+b2,w-2*b2,h-2*b2,Math.max(3,rad-b2));gr=g.createLinearGradient(0,y,0,y+h);gr.addColorStop(0,c0);gr.addColorStop(1,c1);g.fillStyle=gr;g.fill();
 g.save();rr(x+b2,y+b2,w-2*b2,h-2*b2,Math.max(3,rad-b2));g.clip();
 const hh=g.createLinearGradient(0,y+b2,0,y+h*.52);hh.addColorStop(0,'rgba(255,255,255,.6)');hh.addColorStop(1,'rgba(255,255,255,.02)');g.fillStyle=hh;g.fillRect(x,y+b2,w,h*.5-b2);
 const sh=g.createLinearGradient(0,y+h*.7,0,y+h);sh.addColorStop(0,'rgba(0,0,0,0)');sh.addColorStop(1,'rgba(0,0,0,.4)');g.fillStyle=sh;g.fillRect(x,y+h*.7,w,h*.3);
 const sx=x-40+((bgT*.45+x*.003)%1.7)*(w+80);g.fillStyle='rgba(255,255,255,.28)';g.save();g.translate(sx,0);g.rotate(.35);g.fillRect(0,y-20,14,h+40);g.restore();
 g.restore();
 g.save();g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=1.5;rr(x+b2+.5,y+b2+.5,w-2*b2-1,h-2*b2-1,Math.max(3,rad-b2));g.stroke();g.restore();
}
function lcdPanel(x,y,w,h,label,value,hot){
 metalFrame(x,y,w,h,16,hot?14+winPulse*24:0);
 const ix=x+6,iy=y+6,iw=w-12,ih=h-12;g.beginPath();g.roundRect?g.roundRect(ix,iy,iw,ih,11):g.rect(ix,iy,iw,ih);const lg=g.createLinearGradient(0,iy,0,iy+ih);lg.addColorStop(0,hot?'#2a1408':'#0c1a3c');lg.addColorStop(1,'#02040e');g.fillStyle=lg;g.fill();
 g.save();g.beginPath();g.roundRect?g.roundRect(ix,iy,iw,ih,11):g.rect(ix,iy,iw,ih);g.clip();
 if(hot){const gg=g.createRadialGradient(x+w/2,y+h/2,5,x+w/2,y+h/2,w*.6);gg.addColorStop(0,`rgba(255,180,40,${.25+winPulse*.35})`);gg.addColorStop(1,'rgba(255,180,40,0)');g.fillStyle=gg;g.fillRect(ix,iy,iw,ih);}
 const hl=g.createLinearGradient(0,iy,0,iy+ih*.5);hl.addColorStop(0,'rgba(255,255,255,.28)');hl.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=hl;g.fillRect(ix,iy,iw,ih*.5);
 g.fillStyle='rgba(255,255,255,.05)';for(let i=0;i<ih;i+=4)g.fillRect(ix,iy+i,iw,1);
 g.restore();
 g.save();g.shadowColor=hot?'#ffb000':'#6ab0ff';g.shadowBlur=10;text(value,x+w/2,y+h/2+1,fitSize(value,34,w-28,'"Arial Black",system-ui,sans-serif'),hot?'#ffe27a':'#d8ecff','center',['#000',4],'"Arial Black",system-ui,sans-serif');g.restore();
 // label plate
 const lw=g.measureText?100:100;g.beginPath();g.roundRect?g.roundRect(x+w/2-lw/2,y+h-4,lw,24,10):g.rect(x+w/2-lw/2,y+h-4,lw,24);const pg=g.createLinearGradient(0,y+h,0,y+h+24);pg.addColorStop(0,'#3a4a9a');pg.addColorStop(1,'#10184a');g.fillStyle=pg;g.fill();g.strokeStyle='#ffd24a';g.lineWidth=2;g.stroke();text(label,x+w/2,y+h+8,17,'#fff','center');
}
function spinsBanner(){
 if(!featureOn)return;
 const n=lamps,t=`${n} SPIN${n===1?'':'S'} REMAINING`,AF='"Arial Black",system-ui,sans-serif',w=420,h=58,x=360-w/2,y=GY+GH-h-10;
 g.save();g.shadowColor='#ffb000';g.shadowBlur=18+Math.sin(bgT*6)*6;metalFrame(x,y,w,h,18);g.restore();
 g.beginPath();g.roundRect?g.roundRect(x+5,y+5,w-10,h-10,14):g.rect(x+5,y+5,w-10,h-10);const bg=g.createLinearGradient(0,y,0,y+h);bg.addColorStop(0,'#5a2a14');bg.addColorStop(1,'#2a0e06');g.fillStyle=bg;g.fill();
 text(t,360,y+h/2+1,fitSize(t,30,w-40,AF),'#fff6c0','center',['#2a0a00',6],AF);
}
function drawInfoBar(){
 const y=GY+GH+30;dispCredit+=(balance-dispCredit)*(Math.abs(balance-dispCredit)<1?1:.12);
 if(featureOn){
  g.save();for(let i=0;i<3;i++){const lx=70+i*58,on=i<lamps;g.beginPath();g.arc(lx,y+30,21,0,7);const lg=g.createRadialGradient(lx-6,y+24,2,lx,y+30,23);lg.addColorStop(0,on?'#fffbd0':'#4a3a2a');lg.addColorStop(1,on?'#ff9d00':'#1a1008');g.fillStyle=lg;g.shadowColor='#ffb000';g.shadowBlur=on?24+Math.sin(bgT*8)*8:0;g.fill();g.shadowBlur=0;g.strokeStyle='#ffe27a';g.lineWidth=3;g.stroke();}g.restore();
  text('RESPINS',150,y+66,20,'#ffd24a');
  g.save();g.shadowColor='#ffb000';g.shadowBlur=14;metalFrame(356,y+2,340,68,18);g.restore();
  g.beginPath();g.roundRect?g.roundRect(362,y+8,328,56,13):g.rect(362,y+8,328,56,13);const bp2=g.createLinearGradient(0,y+8,0,y+64);bp2.addColorStop(0,'#4a1220');bp2.addColorStop(1,'#1a060c');g.fillStyle=bp2;g.fill();
  g.strokeStyle='rgba(255,220,120,.5)';g.lineWidth=1.5;g.beginPath();g.roundRect?g.roundRect(365,y+11,322,50,10):g.rect(365,y+11,322,50);g.stroke();
  text(`BELLS ${bellCount} / ${R*ROWS}`,526,y+29,30,'#fff','center',['#300',5],'"Arial Black",system-ui,sans-serif');text('HOLD & RESPIN',526,y+53,19,'#ffd24a','center',['#300',4]);
 }
 const by=y+120,hotWin=featureOn||dispWin>0;
 // one machine-style bar: CREDIT | BET | WIN
 metalFrame(14,by-12,692,104,22);g.beginPath();g.roundRect?g.roundRect(20,by-6,680,92,17):g.rect(20,by-6,680,92);const bg0=g.createLinearGradient(0,by-6,0,by+86);bg0.addColorStop(0,'#3a0e1a');bg0.addColorStop(1,'#180610');g.fillStyle=bg0;g.fill();
 lcdPanel(34,by,216,56,'CREDIT',fmtS(dispCredit),false);lcdPanel(262,by,196,56,'BET',fmtS(BETS[betIdx]),false);lcdPanel(470,by,216,56,'WIN',fmtS(featureOn?dispWin:(win>0?dispWin:0)),hotWin);
}
function jewelBtn(cx,cy,r,col,label,size,pk){
 const k=pk?Math.max(0,1-(now()-pk)/180):0,sc=1-.08*k;g.save();g.translate(cx,cy+3*k);g.scale(sc,sc);
 g.shadowColor='rgba(0,0,0,.5)';g.shadowBlur=10;g.shadowOffsetY=6*(1-k);g.beginPath();g.arc(0,0,r,0,7);const rg=g.createLinearGradient(0,-r,0,r);rg.addColorStop(0,'#fff6c0');rg.addColorStop(.5,'#c88a10');rg.addColorStop(1,'#5a3200');g.fillStyle=rg;g.fill();g.shadowBlur=0;g.shadowOffsetY=0;
 g.beginPath();g.arc(0,0,r*.84,0,7);const ig=g.createRadialGradient(-r*.3,-r*.4,r*.05,0,0,r*.9);ig.addColorStop(0,col[0]);ig.addColorStop(.6,col[1]);ig.addColorStop(1,col[2]);g.fillStyle=ig;g.fill();
 g.beginPath();g.arc(0,0,r*.84,0,7);g.lineWidth=3;g.strokeStyle='rgba(60,20,0,.55)';g.stroke();g.beginPath();g.arc(0,0,r*.95,Math.PI*1.1,Math.PI*1.9);g.lineWidth=2.5;g.strokeStyle='rgba(255,255,255,.8)';g.stroke();g.fillStyle='rgba(255,255,255,.6)';g.beginPath();g.ellipse(0,-r*.42,r*.52,r*.26,0,0,7);g.fill();g.fillStyle='rgba(255,255,255,.9)';g.beginPath();g.arc(-r*.4,-r*.5,r*.07,0,7);g.fill();
 text(label,0,r*.06,size,'#fff','center',['rgba(0,0,40,.8)',6]);g.restore();}
function drawControls(){
 const bet=BETS[betIdx],cy0=1090,pk=press;
 // bet +/- next to spin, small readout (panel removed in v1.0.2)
 // bet deck: gold-framed competitor-style control panel with - / BET LCD / +
 metalFrame(24,cy0-12,424,136,20);
 g.beginPath();g.roundRect?g.roundRect(34,cy0-2,404,116,14):g.rect(34,cy0-2,404,116,14);
 const dg=g.createLinearGradient(0,cy0-2,0,cy0+114);dg.addColorStop(0,'#3a0e1a');dg.addColorStop(1,'#180610');g.fillStyle=dg;g.fill();
 for(const rv of [[40,cy0],[408,cy0],[40,cy0+110],[408,cy0+110]]){const rg2=g.createRadialGradient(rv[0]-1,rv[1]-1,.5,rv[0],rv[1],4.5);rg2.addColorStop(0,'#fff6c0');rg2.addColorStop(1,'#7a4a00');g.fillStyle=rg2;g.beginPath();g.arc(rv[0],rv[1],4.5,0,7);g.fill();}
 jewelBtn(82,cy0+56,38,['#ffc0a8','#d83a2a','#6a0e0e'],'\u2212',50,pk.minus);jewelBtn(372,cy0+56,38,['#ffc0a8','#d83a2a','#6a0e0e'],'+',50,pk.plus);
 {const AFd='"Arial Black",system-ui,sans-serif';text('BET LEVEL',228,cy0+18,18,'#ffd24a','center',['#3a0e10',4],AFd);
  for(let i=0;i<BETS.length;i++){const sx0=164+i*24,on=i<=betIdx;g.beginPath();g.roundRect?g.roundRect(sx0,cy0+42,18,18,5):g.rect(sx0,cy0+42,18,18);if(on){const sg=g.createLinearGradient(0,cy0+42,0,cy0+60);sg.addColorStop(0,'#fff6c0');sg.addColorStop(.5,'#ffb81a');sg.addColorStop(1,'#c05a00');g.save();g.shadowColor='#ffb000';g.shadowBlur=8;g.fillStyle=sg;g.fill();g.restore();}else{g.fillStyle='#241440';g.fill();}g.strokeStyle=on?'#ffe27a':'#5a4a7a';g.lineWidth=1.5;g.stroke();}
  g.font=`900 28px ${AFd}`;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=6;g.strokeStyle='#2a1000';g.strokeText(fmtS(bet),228,cy0+88);
  const btg=g.createLinearGradient(0,cy0+74,0,cy0+100);btg.addColorStop(0,'#fffbd0');btg.addColorStop(.5,'#ffd24a');btg.addColorStop(1,'#e0a010');g.fillStyle=btg;g.fillText(fmtS(bet),228,cy0+88);}
 // spin button (right side, competitor layout)
 const sx=560,sy=cy0+56,idle=!busy,pul=idle?1+Math.sin(bgT*4)*.025:1,k=pk.spin?Math.max(0,1-(now()-pk.spin)/220):0;
 g.save();g.translate(sx,sy+4*k);g.scale(pul*(1-.07*k),pul*(1-.07*k));
 if(idle){g.save();g.globalCompositeOperation='lighter';for(let i=0;i<2;i++){const t=((bgT*.9+i*.5)%1);g.globalAlpha=(1-t)*.55;g.strokeStyle='#ffc21a';g.lineWidth=6*(1-t)+1;g.beginPath();g.arc(0,0,78+t*18,0,7);g.stroke();}g.restore();}
 g.shadowColor=idle?'#ffb000':'#000';g.shadowBlur=idle?34:8;g.shadowOffsetY=8;g.beginPath();g.arc(0,0,88,0,7);const rg=g.createLinearGradient(0,-88,0,88);rg.addColorStop(0,'#fff6c0');rg.addColorStop(.45,'#d89a10');rg.addColorStop(1,'#5a3000');g.fillStyle=rg;g.fill();g.shadowBlur=0;g.shadowOffsetY=0;
 g.beginPath();g.arc(0,0,74,0,7);const ig=g.createRadialGradient(-22,-34,6,0,0,80);ig.addColorStop(0,busy?'#e0e0e0':'#fff2a0');ig.addColorStop(.55,busy?'#8a8a8a':'#ffb81a');ig.addColorStop(1,busy?'#3a3a3a':'#c05a00');g.fillStyle=ig;g.fill();g.lineWidth=3;g.strokeStyle='rgba(90,40,0,.6)';g.stroke();
 g.fillStyle='rgba(255,255,255,.55)';g.beginPath();g.ellipse(0,-40,44,20,0,0,7);g.fill();
 // circular arrows icon (rotates while busy)
 g.save();g.rotate(busy?bgT*7:0);g.lineCap='round';g.lineWidth=11;g.strokeStyle='#5a2400';for(let i=0;i<2;i++){g.beginPath();g.arc(0,2,28,i*Math.PI+.35,i*Math.PI+Math.PI-.35);g.stroke();const a=i*Math.PI+Math.PI-.35,ax=Math.cos(a)*28,ay=2+Math.sin(a)*28;g.fillStyle='#5a2400';g.beginPath();g.moveTo(ax+10*Math.cos(a+1.57),ay+10*Math.sin(a+1.57));g.lineTo(ax-14*Math.cos(a+1.57)*-1+0,ay);g.lineTo(ax+14*Math.cos(a),ay+14*Math.sin(a));g.closePath();g.fill();}g.restore();
 if(autoLeft>0){const pa=.7+.3*Math.sin(bgT*6);g.save();g.globalAlpha=pa;text('AUTO',0,54,24,'#5a2400','center');g.restore();}
 g.restore();
 // free-ad button + shop button
 if(!featureOn){const cool=Math.max(0,adReadyAt-now()),ok=!busy&&cool<=0,low=balance<BETS[betIdx]*8,x=24,y=882,w=312,h=56;
  const kk=press.ad?Math.max(0,1-(now()-press.ad)/180):0;g.save();g.translate(x+w/2,y+h/2+2*kk);let pl=1;if(ok)pl=1+Math.sin(bgT*(low?6:3))*(low?.035:.015);g.scale(pl,pl);g.translate(-x-w/2,-y-h/2);
  if(ok){g.save();g.shadowColor='#3aff7a';g.shadowBlur=18+Math.sin(bgT*4)*8;metalFrame(x,y,w,h,28);g.restore();}else metalFrame(x,y,w,h,28);
  g.beginPath();g.roundRect?g.roundRect(x+5,y+5,w-10,h-10,23):g.rect(x+5,y+5,w-10,h-10);const fg=g.createLinearGradient(0,y,0,y+h);if(ok){fg.addColorStop(0,'#9affb0');fg.addColorStop(.5,'#22c850');fg.addColorStop(1,'#07702a');}else{fg.addColorStop(0,'#8a948a');fg.addColorStop(1,'#33403a');}g.fillStyle=fg;g.fill();
  g.save();g.beginPath();g.roundRect?g.roundRect(x+5,y+5,w-10,h-10,23):g.rect(x+5,y+5,w-10,h-10);g.clip();const hh=g.createLinearGradient(0,y,0,y+h*.5);hh.addColorStop(0,'rgba(255,255,255,.55)');hh.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=hh;g.fillRect(x,y,w,h*.5);
  if(ok){const sx=x-60+((bgT*.7)%1.6)*(w+120);g.fillStyle='rgba(255,255,255,.45)';g.save();g.translate(sx,0);g.rotate(.35);g.fillRect(0,y-20,26,h+40);g.restore();}g.restore();
  // video badge
  g.save();g.translate(x+38,y+h/2);g.beginPath();g.arc(0,0,22,0,7);const bgd=g.createLinearGradient(0,-22,0,22);bgd.addColorStop(0,'#fff6c0');bgd.addColorStop(1,'#d08a10');g.fillStyle=bgd;g.fill();g.strokeStyle='#7a4a00';g.lineWidth=2;g.stroke();
  g.fillStyle='#0a3a1a';g.beginPath();g.roundRect?g.roundRect(-13,-9,18,18,4):g.rect(-13,-9,18,18);g.fill();g.beginPath();g.moveTo(6,-3);g.lineTo(14,-8);g.lineTo(14,8);g.lineTo(6,3);g.closePath();g.fill();g.fillStyle='#fff';g.beginPath();g.moveTo(-8,-5);g.lineTo(-8,5);g.lineTo(0,0);g.closePath();g.fill();g.restore();
  if(cool>0){text('NEXT FREE COINS',x+w/2+22,y+h/2-8,18,'#e8f0e8','center',['#102018',4]);text(`in ${Math.ceil(cool/1000)}s`,x+w/2+22,y+h/2+13,20,'#fff','center',['#102018',4]);}
  else{const AF='"Arial Black",system-ui,sans-serif',tw=150,tx=x+64+tw/2;text('FREE COINS',tx,y+h/2-9,fitSize('FREE COINS',26,tw,AF),'#fff','center',['#04401a',6],AF);text('Watch a video',tx,y+h/2+16,fitSize('Watch a video',16,tw),'#eaffea','center',['#04401a',4]);
   g.save();g.translate(x+w-48,y+h/2);g.beginPath();g.roundRect?g.roundRect(-42,-18,84,36,18):g.rect(-42,-18,84,36);const pg=g.createLinearGradient(0,-18,0,18);pg.addColorStop(0,'#ffe27a');pg.addColorStop(1,'#d07a00');g.fillStyle=pg;g.fill();g.strokeStyle='#fff6c0';g.lineWidth=2;g.stroke();
   g.beginPath();g.arc(-25,0,8,0,7);g.fillStyle='#fff6a0';g.fill();g.strokeStyle='#8a4a00';g.stroke();const rt='+'+fmtS(AD_REWARD);text(rt,11,1,fitSize(rt,20,52),'#4a1d00');g.restore();}
  g.restore();}
 {const k4=press.shop?Math.max(0,1-(now()-press.shop)/180):0,wob=Math.sin(bgT*3)*.05,pu=1+Math.sin(bgT*4)*.03;g.save();g.translate(102,43+2*k4);g.scale(pu,pu);g.translate(-102,-43);
  g.save();g.shadowColor='#ff9d00';g.shadowBlur=22+Math.sin(bgT*4)*10;metalFrame(14,8,176,68,22);g.restore();
  g.beginPath();g.roundRect?g.roundRect(19,13,166,58,18):g.rect(19,13,166,58);const sg2=g.createLinearGradient(0,8,0,76);sg2.addColorStop(0,'#ff8a5a');sg2.addColorStop(.5,'#e8201a');sg2.addColorStop(1,'#8a0010');g.fillStyle=sg2;g.fill();
  g.save();g.beginPath();g.roundRect?g.roundRect(19,13,166,58,18):g.rect(19,13,166,58);g.clip();const sh=g.createLinearGradient(0,13,0,42);sh.addColorStop(0,'rgba(255,255,255,.5)');sh.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=sh;g.fillRect(19,13,166,29);const sx2=10+((bgT*.6)%1.8)*210;g.fillStyle='rgba(255,255,255,.4)';g.save();g.translate(sx2,0);g.rotate(.35);g.fillRect(0,4,18,80);g.restore();g.restore();
  // coin bag icon (bobbing)
  g.save();g.translate(56,44+Math.sin(bgT*5)*2);g.rotate(wob);coinStack(0,10,3,.5);g.restore();
  text('SHOP',120,45,30,'#fff6c0','center',['#5a0008',7],'"Arial Black",system-ui,sans-serif');
  g.restore();
  // gift badge on the shop corner (gentle pulse)
  g.save();g.translate(180,DY<24?26:12);const bp=1+Math.sin(bgT*5)*.08;g.scale(bp,bp);
  g.beginPath();g.arc(0,0,17,0,7);const bg2=g.createRadialGradient(-4,-5,2,0,0,18);bg2.addColorStop(0,'#ffe27a');bg2.addColorStop(1,'#c47a00');g.fillStyle=bg2;g.fill();g.lineWidth=2.5;g.strokeStyle='#5a2a00';g.stroke();
  // drawn gift box (no emoji)
  g.fillStyle='#e8201a';g.fillRect(-7,-4,14,10);g.fillStyle='#b00010';g.fillRect(-7,-4,14,3);
  g.fillStyle='#ffe27a';g.fillRect(-1.8,-4,3.6,10);g.fillRect(-7,-1.2,14,2.4);
  g.strokeStyle='#5a0008';g.lineWidth=1.2;g.strokeRect(-7,-4,14,10);
  g.fillStyle='#ffe27a';g.beginPath();g.ellipse(-3.4,-6.5,3.2,2.2,-.5,0,7);g.fill();g.beginPath();g.ellipse(3.4,-6.5,3.2,2.2,.5,0,7);g.fill();
  g.restore();
  // sound icon, top row right
  {g.save();g.globalAlpha=.95;g.beginPath();g.arc(668,42,26,0,7);g.fillStyle='rgba(20,8,40,.65)';g.fill();g.lineWidth=2;g.strokeStyle='rgba(255,210,74,.5)';g.stroke();g.restore();text(sound?'\ud83d\udd0a':'\ud83d\udd07',668,44,30);}}
 // AUTO pill removed in v1.0.2 (long-press spin toggles auto)
 {const on=autoLeft>0;if(on){g.save();g.translate(52,1228);g.rotate(bgT*5);g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.arc(0,0,7,0,5);g.stroke();g.restore();}}
 text('18+ \u00b7 Virtual play currency \u00b7 no real-money prizes',360,Math.min(1310,cv.height-DY-36),18,'#c99a90');

 drawOverlays();
}
function coinStack(x,y,n,sc=1){for(let i=0;i<n;i++){const cy=y-i*9*sc;g.save();g.translate(x,cy);const cg=g.createLinearGradient(-30*sc,0,30*sc,0);cg.addColorStop(0,'#a85d00');cg.addColorStop(.45,'#fff2a0');cg.addColorStop(1,'#c47a00');g.fillStyle='#7a4100';g.beginPath();g.ellipse(0,5*sc,30*sc,12*sc,0,0,7);g.fill();g.fillStyle=cg;g.beginPath();g.ellipse(0,0,30*sc,12*sc,0,0,7);g.fill();g.strokeStyle='#7a4100';g.lineWidth=2;g.stroke();g.beginPath();g.ellipse(0,0,20*sc,7*sc,0,0,7);g.strokeStyle='rgba(122,65,0,.5)';g.stroke();g.restore();}}
function coinPile(x,y,w,n,sc=1){for(let i=0;i<n;i++){const px=x+((i*53)%(w||1)),py=y+((i*29)%3)*4*sc,tilt=((i*37)%5-2)*.16;g.save();g.translate(px,py);g.rotate(tilt);const rw=(22+(i*13)%10)*sc,rh=rw*.42;const cg=g.createLinearGradient(-rw,0,rw,0);cg.addColorStop(0,'#a85d00');cg.addColorStop(.45,'#fff2a0');cg.addColorStop(1,'#c47a00');g.fillStyle='#7a4100';g.beginPath();g.ellipse(0,4*sc,rw,rh,0,0,7);g.fill();g.fillStyle=cg;g.beginPath();g.ellipse(0,0,rw,rh,0,0,7);g.fill();g.strokeStyle='#7a4100';g.lineWidth=2;g.stroke();g.beginPath();g.ellipse(0,0,rw*.62,rh*.62,0,0,7);g.strokeStyle='rgba(122,65,0,.55)';g.stroke();g.restore();}
 // sparkles over the pile
 g.save();g.globalCompositeOperation='lighter';for(let i=0;i<3;i++){const sx=x+((i*67+20)%(w||1)),sy=y-14*sc-((i*31)%10),sa=.5+.5*Math.sin(bgT*4+i*2.1);g.globalAlpha=sa;star4(sx,sy,5*sc,i);}g.restore();}
function modalBox(x,y,w,h,title){g.fillStyle='rgba(5,0,15,.82)';g.fillRect(0,0,720,1280);metalFrame(x,y,w,h,26,24);plate(x+8,y+8,w-16,h-16,'#7a1a2a','#30060e',20);text(title,x+w/2,y+58,50,'#ffe27a','center',['#5a2a00',8],'"Arial Black",system-ui,sans-serif');}
function closeX(x,y){g.beginPath();g.arc(x,y,24,0,7);const cg=g.createLinearGradient(0,y-24,0,y+24);cg.addColorStop(0,'#ff8a8a');cg.addColorStop(1,'#a01020');g.fillStyle=cg;g.fill();g.strokeStyle='#ffe27a';g.lineWidth=3;g.stroke();g.strokeStyle='#fff';g.lineWidth=5;g.lineCap='round';g.beginPath();g.moveTo(x-8,y-8);g.lineTo(x+8,y+8);g.moveTo(x+8,y-8);g.lineTo(x-8,y+8);g.stroke();}
function packRect(i){return [60+(i%2)*300,250+Math.floor(i/2)*270,280,250];}
const STARTER={c:30000,p:'0.99',starter:true,id:'starter_pack_30000'};
function videoIcon(x,y,sc){g.save();g.translate(x,y);g.scale(sc,sc);g.beginPath();g.arc(0,0,48,0,7);const bgd=g.createLinearGradient(0,-48,0,48);bgd.addColorStop(0,'#fff6c0');bgd.addColorStop(1,'#d08a10');g.fillStyle=bgd;g.fill();g.strokeStyle='#7a4a00';g.lineWidth=4;g.stroke();g.fillStyle='#0a3a1a';g.beginPath();g.roundRect?g.roundRect(-28,-20,40,40,8):g.rect(-28,-20,40,40);g.fill();g.beginPath();g.moveTo(14,-6);g.lineTo(32,-18);g.lineTo(32,18);g.lineTo(14,6);g.closePath();g.fill();g.fillStyle='#fff';g.beginPath();g.moveTo(-17,-11);g.lineTo(-17,11);g.lineTo(3,0);g.closePath();g.fill();g.restore();}
function bigBtn(x,y,w,h,label,c,size=36){const pl=1+Math.sin(bgT*5)*.02;g.save();g.translate(x+w/2,y+h/2);g.scale(pl,pl);g.translate(-x-w/2,-y-h/2);g.save();g.shadowColor=c[1];g.shadowBlur=24;metalFrame(x,y,w,h,h/2);g.restore();g.beginPath();g.roundRect?g.roundRect(x+6,y+6,w-12,h-12,h/2-6):g.rect(x+6,y+6,w-12,h-12);const bg=g.createLinearGradient(0,y,0,y+h);bg.addColorStop(0,c[0]);bg.addColorStop(.5,c[1]);bg.addColorStop(1,c[2]);g.fillStyle=bg;g.fill();g.save();g.clip();const hh=g.createLinearGradient(0,y,0,y+h/2);hh.addColorStop(0,'rgba(255,255,255,.5)');hh.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=hh;g.fillRect(x,y,w,h/2);g.restore();text(label,x+w/2,y+h/2+1,size,'#fff','center',['rgba(0,30,0,.85)',7],'"Arial Black",system-ui,sans-serif');g.restore();}
function drawOffer(){
 const x=50,y=230,w=620,h=800;g.fillStyle='rgba(5,0,15,.86)';g.fillRect(0,0,720,1280);
 g.save();g.translate(360,520);g.globalCompositeOperation='lighter';for(let i=0;i<10;i++){g.save();g.rotate(bgT*.35+i*Math.PI/5);const rg=g.createLinearGradient(0,0,0,520);rg.addColorStop(0,'rgba(255,200,60,.35)');rg.addColorStop(1,'rgba(255,200,60,0)');g.fillStyle=rg;g.beginPath();g.moveTo(0,0);g.lineTo(-50,520);g.lineTo(50,520);g.closePath();g.fill();g.restore();}g.restore();
 g.save();g.shadowColor='#ffb000';g.shadowBlur=30;metalFrame(x,y,w,h,32);g.restore();plate(x+9,y+9,w-18,h-18,'#8e1e30','#30060e',26);
 if(offerStep===1){
  text('WELCOME GIFT',360,y+74,56,'#ffe27a','center',['#5a2a00',9],'"Arial Black",system-ui,sans-serif');
  g.save();g.translate(360,y+135);g.beginPath();g.roundRect?g.roundRect(-190,-24,380,48,24):g.rect(-190,-24,380,48);const rb=g.createLinearGradient(0,-24,0,24);rb.addColorStop(0,'#ff6a5a');rb.addColorStop(1,'#a00018');g.fillStyle=rb;g.fill();g.strokeStyle='#ffd24a';g.lineWidth=3;g.stroke();text('STARTER PACK \u00b7 ONE TIME ONLY',0,1,22,'#fff');g.restore();
  for(let i=0;i<3;i++){const px=[210,360,510][i],ph=[3,6,4][i];coinStack(px,y+400+Math.sin(bgT*3+i)*4,ph+2,1.4);}
  text(fmtS(STARTER.c),360,y+470,92,'#fff6b0','center',['#5a2a00',12],'"Arial Black",system-ui,sans-serif');text('COINS',360,y+535,34,'#e8d0ff');
  text(priceOf(STARTER),360,y+600,60,'#fff','center',['#04301a',9],'"Arial Black",system-ui,sans-serif');
  bigBtn(130,y+650,460,86,'GET IT NOW',['#9affb0','#22c850','#07702a'],42);
  text('No thanks',360,y+h-26,24,'#c8b0e8');
 }else if(offerStep===2){
  text('FREE COINS',360,y+74,60,'#ffe27a','center',['#5a2a00',9],'"Arial Black",system-ui,sans-serif');
  videoIcon(360,y+270+Math.sin(bgT*3)*6,2.0);
  text('Watch a short video',360,y+430,38,'#fff','center',['#10003a',6]);text('and get',360,y+478,34,'#e8d0ff');
  text('+'+fmtS(AD_REWARD),360,y+560,96,'#fff6b0','center',['#5a2a00',12],'"Arial Black",system-ui,sans-serif');text('COINS',360,y+620,34,'#e8d0ff');
  bigBtn(110,y+660,500,86,'WATCH VIDEO',['#9affb0','#22c850','#07702a'],40);
  text('Maybe later \u00b7 the button stays above CREDIT',360,y+h-26,22,'#c8b0e8');}
 closeX(x+w-30,y+30);
}
function drawOverlays(){
 if(offerStep>0){drawOffer();return;}
 if(shopOpen){modalBox(40,130,640,1010,'COIN SHOP');closeX(645,150);
  PACKS.forEach((pk,i)=>{const [x,y,w,h]=packRect(i);metalFrame(x,y,w,h,20,pk.tag==='BEST VALUE'?18:0);g.beginPath();g.roundRect?g.roundRect(x+5,y+5,w-10,h-10,16):g.rect(x+5,y+5,w-10,h-10);const cg=g.createLinearGradient(0,y,0,y+h);cg.addColorStop(0,'#8a1a30');cg.addColorStop(1,'#38070f');g.fillStyle=cg;g.fill();
   const bob=Math.sin(bgT*3+i)*3;coinStack(x+w/2,y+110+bob,Math.min(6,2+i),1);
   text(fmtS(pk.c),x+w/2,y+142,36,'#ffe27a','center',['#3a1a00',6],'"Arial Black",system-ui,sans-serif');text('COINS',x+w/2,y+168,18,'#d8c0ff');
   const bx=x+25,by=y+h-62;g.beginPath();g.roundRect?g.roundRect(bx,by,w-50,44,14):g.rect(bx,by,w-50,44);const bg3=g.createLinearGradient(0,by,0,by+44);bg3.addColorStop(0,'#6aff8a');bg3.addColorStop(1,'#0a8a30');g.fillStyle=bg3;g.fill();g.strokeStyle='#fff';g.lineWidth=2;g.stroke();text(priceOf(pk),x+w/2,by+23,26,'#fff','center',['#04301a',5]);
   if(pk.tag){g.save();g.translate(x+w-50,y+34);g.rotate(.35);g.beginPath();g.roundRect?g.roundRect(-52,-15,104,30,8):g.rect(-52,-15,104,30);g.fillStyle='#e02030';g.fill();g.strokeStyle='#ffd24a';g.lineWidth=2;g.stroke();text(pk.tag,0,1,pk.tag.length>8?12:14,'#fff');g.restore();}});
  text('Coin packs cost real money via Google Play.',360,1046,20,'#ffe27a');text('Coins are virtual play currency with no cash value.',360,1074,19,'#d8c0ff');text('No real-money prizes or redemptions. 18+ only.',360,1100,19,'#d8c0ff');
  }
 if(confirmPack){modalBox(80,470,560,320,'CONFIRM');text(`${fmtS(confirmPack.c)} coins for ${priceOf(confirmPack)}?`,360,590,34,'#fff');text('Charged in real money via Google Play.',360,636,20,'#ffe27a');
  [['CANCEL',130,['#d8c0ff','#7a3ad8']],['BUY',390,['#6aff8a','#0a8a30']]].forEach(b=>{const x=b[1],y=670;g.beginPath();g.roundRect?g.roundRect(x,y,200,70,16):g.rect(x,y,200,70);const gg=g.createLinearGradient(0,y,0,y+70);gg.addColorStop(0,b[2][0]);gg.addColorStop(1,b[2][1]);g.fillStyle=gg;g.fill();g.strokeStyle='#ffe27a';g.lineWidth=3;g.stroke();text(b[0],x+100,y+36,32,'#fff','center',['#10003a',5]);});}

 if(toast&&now()<toast.until){g.save();g.globalAlpha=Math.min(1,(toast.until-now())/400);metalFrame(90,830,540,52,16);plate(95,835,530,42,'#7a1a2a','#3a0a12',12);text(toast.t,360,858,toast.t.length>22?24:28,'#ffe27a');g.restore();}
}
function draw(ts){
 bgT=ts/1000;dispWin+=(win-dispWin)*(Math.abs(win-dispWin)<1?1:.14);if(winPulse>0)winPulse=Math.max(0,winPulse-.05);
 drawBackground(ts);
 g.save();g.translate(0,DY);if(shake>0){g.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);shake*=.9;if(shake<.5)shake=0;}
 if(!featureOn)drawTitleBar();
 drawHeader();drawReels();spinsBanner();drawInfoBar();
 drawControls();
 // rings, particles, floaters
 g.save();g.globalCompositeOperation='lighter';
 rings=rings.filter(q=>q.t<1);rings.forEach(q=>{q.t+=.05;const rr=20+q.t*110;g.globalAlpha=(1-q.t)*.8;g.strokeStyle=q.c;g.lineWidth=8*(1-q.t)+1;g.beginPath();g.arc(q.x,q.y,rr,0,7);g.stroke();});g.globalAlpha=1;
 particles=particles.filter(p=>p.l>0);particles.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.vy+=.22;p.vx*=.985;p.l-=p.d;g.globalAlpha=Math.max(0,p.l);g.fillStyle=p.c;if(p.k==='star'){star4(p.x,p.y,p.r*2.6,p.rot+p.l*4);}else{g.beginPath();g.arc(p.x,p.y,p.r,0,7);g.fill();}});g.restore();g.globalAlpha=1;
 floaters=floaters.filter(f=>f.t<1);floaters.forEach(f=>{f.t+=.035;const k=ease.out(f.t),x=f.x+(f.tx-f.x)*k,y=f.y+(f.ty-f.y)*k-Math.sin(f.t*Math.PI)*60;g.globalAlpha=1-Math.max(0,f.t-.7)/.3;text('+'+fmtS(f.v),x,y,38,'#fff6b0','center',['#6a2a00',7],'"Arial Black",system-ui,sans-serif');g.globalAlpha=1;if(f.t>=1){winPulse=1;}else if(Math.random()<.6)particles.push({x,y,vx:(Math.random()-.5)*2,vy:(Math.random()-.5)*2,r:2+Math.random()*2,l:.6,d:.04,k:'dot',c:'#ffe27a',rot:0});});
 coins=coins.filter(c=>c.y<cv.height+60);if(!(shopOpen||confirmPack||adState))coins.forEach(c=>{c.y+=c.vy;c.x+=c.vx;c.rot+=c.vr;const w=Math.abs(Math.cos(c.rot))*c.r+2;g.save();g.translate(c.x,c.y);const cg=g.createLinearGradient(-w,0,w,0);cg.addColorStop(0,'#a85d00');cg.addColorStop(.5,'#fff2a0');cg.addColorStop(1,'#c47a00');g.fillStyle=cg;g.beginPath();g.ellipse(0,0,w,c.r,0,0,7);g.fill();g.strokeStyle='#7a4100';g.lineWidth=2;g.stroke();g.restore();});
 if(flash>0){g.fillStyle=`rgba(255,240,200,${flash*.6})`;g.fillRect(0,0,720,1280);flash-=.06;}
 // banner
 if(bannerT>0){const a=Math.min(1,bannerT*2),sc=.8+.2*ease.out(Math.min(1,(1.8-bannerT)*3));g.save();g.globalAlpha=a;g.translate(360,GY+GH/2);g.scale(sc,sc);g.shadowColor='#ffb000';g.shadowBlur=40;plate(-320,-80,640,160,'rgba(30,5,10,.92)','rgba(10,0,5,.92)',30,'#ffd24a');g.shadowBlur=0;text(banner,0,0,banner.length>12?52:70,'#ffe27a','center',['#5a2a00',10],'"Arial Black",system-ui,sans-serif');g.restore();bannerT-=.016;}
 if(teachPop){const AF2='"Arial Black",system-ui,sans-serif';g.fillStyle='rgba(5,0,15,.8)';g.fillRect(0,-DY,720,cv.height);metalFrame(40,430,640,330,26);plate(48,438,624,314,'#7a1a2a','#3a0a12',22);text('TIP',360,516,52,'#ffe27a','center',['#5a2a00',9],AF2);text('Hold the SPIN button',360,592,fitSize('Hold the SPIN button',38,580,AF2),'#fff','center',['#30060e',5],AF2);text('to turn AUTO SPIN on or off',360,644,fitSize('to turn AUTO SPIN on or off',38,580,AF2),'#fff','center',['#30060e',5],AF2);text('Tap anywhere to continue',360,712,24,'#f0c9b3','center');}
 g.restore();
 requestAnimationFrame(draw);}
// ---------- reels ----------
function initReels(){grid=[];for(let r=0;r<R;r++){grid.push([]);for(let y=0;y<ROWS;y++)grid[r].push(SYMS[rnd(SYMS.length)]);strips[r]=Array.from({length:40},()=>SYMS[rnd(SYMS.length)]);}}
let raf2;function spinAnim(){let last=performance.now();(function f(t){const dt=t-last;last=t;let any=false;for(let r=0;r<R;r++)if(spinning[r]){reelOff[r]+=dt*(turbo?3.4:2.4);any=true;}if(any)raf2=requestAnimationFrame(f);})(last);}
async function runSpin(){
 if(busy)return;{const sc=store.get('spins',0)+1;store.set('spins',sc);if(sc>=3&&!store.get('taught',false)&&!store.get('autoUsed',false)){store.set('taught',true);teachPop=true;}}const bet=BETS[betIdx];if(balance<bet){banner='OUT OF COINS';bannerT=1.5;toast={t:'Watch an ad or visit the shop',until:now()+2500};return;}
 busy=true;A()&&A().resume&&A().resume();balance-=bet;store.set('bal',balance);win=0;dispWin=0;winLabel='WIN';cellState={};winFx=null;
 const out=ME.playSpin(P,ME.rng,{trace:true,keepGrids:true});baseGrid=out.baseGrid;
 const bells=out.baseGrid.flat().filter(s=>s==='BELL').length;
 for(let r=0;r<R;r++){strips[r]=Array.from({length:40},()=>SYMS[rnd(SYMS.length)]);reelOff[r]=0;spinning[r]=true;}spinAnim();
 const near=bells===P.cfg.bell.triggerCount-1;
 for(let r=0;r<R;r++){await sleep(r===0?500:(near&&r===R-1?1000:230));grid[r]=out.baseGrid[r];spinning[r]=false;reelBounce[r]=-18;sfx.stop();
   for(let y=0;y<ROWS;y++)if(grid[r][y]==='BELL'){const[cx,cy]=cellXY(r,y);ring(cx,cy,'#ffe27a');burst(cx,cy,8,.6);sfx.ding(r*2);}}
 await sleep(200);
 if(near){sfx.near();}
 const base=(out.lineWin+out.scatterWin)*bet;
 const feat=out.feature&&out.feature.triggered;
 if(base>0){
  (out.lineWins||[]).forEach(w=>{P.cfg.lines[w.line].forEach((row,r)=>{if(r<w.n){const i=r*ROWS+row;cellState[i]=Object.assign(cellState[i]||{},{hl:true});}});});
  if(out.scatterWin>0)for(let r=0;r<R;r++)for(let y=0;y<ROWS;y++)if(grid[r][y]==='STAR')cellState[r*ROWS+y]={hl:true};
  winFx={t0:now(),lines:(out.lineWins||[]).map(w=>({cells:P.cfg.lines[w.line].slice(0,w.n).map((row,r)=>r*ROWS+row),pts:P.cfg.lines[w.line].slice(0,w.n).map((row,r)=>cellXY(r,row)),amt:w.pay*bet/P.cfg.lines.length}))};
  sfx.win();await countUp(base);if(base>=bet*10){banner=base>=bet*40?'MEGA WIN':'BIG WIN';bannerT=1.8;flash=.6;shake=14;coinShower(base>=bet*40?120:60);burst(360,GY+GH/2,50,1.5);await sleep(1900);}
  await sleep(1500);winFx=null;}
 if(feat){await runFeature(out,bet,base);}
 else{balance+=base;store.set('bal',balance);}
 for(const k in cellState)delete cellState[k].hl;busy=false;return {feat:!!feat,win:feat?out.totalWin*bet:base,bet};
}
function grant(n,msg){balance+=n;store.set('bal',balance);toast={t:msg,until:now()+2600};coinShower(70);sfx.win();}
function openAd(){if(busy||autoLeft>0||adState||now()<adReadyAt)return;if(window.AndroidAds&&AndroidAds.showRewarded){AndroidAds.showRewarded();return;}}
window.onRewardEarned=()=>{adReadyAt=now()+AD_COOLDOWN;grant(AD_REWARD,'+'+fmtS(AD_REWARD)+' FREE COINS');};

function buyPack(pk){if(window.AndroidBilling&&AndroidBilling.buy){AndroidBilling.buy(pk.id);return;}}
window.onPrices=o=>{Object.assign(prices,o);};
window.onPurchasesChanged=()=>{try{const l=JSON.parse(AndroidBilling.takePending());let n=0;l.forEach(e=>{n+=e.p===STARTER.id?STARTER.c:((PACKS.find(k=>k.id===e.p)||{}).c||0);});if(n>0)grant(n,'PURCHASE COMPLETE +'+fmtS(n));}catch(e){}};
window.onPurchaseFailed=()=>{toast={t:'Purchase unavailable. Try later.',until:now()+2600};};
window.onPurchasePending=()=>{toast={t:'Payment pending. Coins arrive when it clears.',until:now()+3600};};
window.onAdUnavailable=()=>{toast={t:'No video available. Try again soon.',until:now()+2600};};
window.onAdClosedEarly=()=>{toast={t:'Watch the full video to get coins.',until:now()+2600};};
async function autoLoop(n){autoLeft=n;autoTotal=n;while(autoLeft>0){if(busy){await sleep(200);continue;}if(balance<BETS[betIdx]){banner='LOW CREDIT';bannerT=1.6;autoLeft=0;break;}autoLeft--;const res=await runSpin();if(!res)break;if(res.feat){autoLeft=0;break;}if(res.win>=res.bet*20){banner='BIG WIN - AUTO STOP';bannerT=1.6;autoLeft=0;break;}await sleep(450);}autoLeft=0;}

async function countUp(to){const from=win;const steps=turbo?8:22;for(let i=1;i<=steps;i++){win=from+(to-from)*i/steps;dispWin=win;sfx.coin(i);await sleep(35);}win=to;await sleep(500);}
async function runFeature(out,bet,baseWin){
 const tr=out.feature.trace;await sleep(300);
 banner='BELL RUSH!';bannerT=1.8;sfx.jp();shake=22;flash=1;burst(360,GY+GH/2,50,1.6);await sleep(1600);
 featureOn=true;cellState={};emptySpin={};win=0;dispWin=0;lamps=3;bellCount=0;let n=0;
 let face=0;const place=(b,fresh)=>{cellState[b.idx]={bell:b.bv,fresh,pop:0,t0:now()};bellCount++;n++;sfx.ding(n);if(b.bv.value){face+=b.bv.value*bet;win=face;winPulse=.8;}const r=Math.floor(b.idx/ROWS),y=b.idx%ROWS,[cx,cy]=cellXY(r,y);setTimeout(()=>{ring(cx,cy);burst(cx,cy,14,1);},fresh?420:260);};
 for(const b of tr.initial){place(b,false);await sleep(170);}
 const total=P.reels*ROWS;let respinsLeft=3;
 for(const st of tr.steps){
  for(let i=0;i<total;i++)if(!cellState[i])emptySpin[i]=true;
  await sleep(900+(respinsLeft===1&&total-bellCount>2?700:0));
  for(const k in cellState)cellState[k].fresh=false;
  if(st.landed.length){for(const b of st.landed){delete emptySpin[b.idx];place(b,true);await sleep(380);}sfx.reset();lamps=3;await sleep(300);}
  else{lamps=Math.max(0,lamps-1);tone(200,.12,'square',.08);}
  emptySpin={};respinsLeft=st.respinsLeft;await sleep(250);
 }
 await sleep(600);let acc=face;
 for(const p of tr.payouts){if(p.label)acc+=p.amt*bet;
  if(p.idx>=0){const r=Math.floor(p.idx/ROWS),y=p.idx%ROWS,[cx,cy]=cellXY(r,y);cellState[p.idx].pop=1;cellState[p.idx].flashT=1;ring(cx,cy,'#fff');burst(cx,cy,18,1.2);if(!p.label)floaters.push({x:cx,y:cy,tx:360,ty:232,v:p.amt*bet,t:0});}
  const target=acc;if(p.label)setTimeout(()=>{win=target;},430);
  if(p.label){await sleep(500);banner=p.label+' JACKPOT';bannerT=1.8;sfx.jp();shake=18;flash=.8;burst(360,GY+GH/2,60,1.8);await sleep(1900);}
  else {sfx.coin(Math.min(20,Math.round(p.amt)));await sleep(340);}}
 const fin=out.totalWin*bet;
 if(out.feature.full){banner='FULL SCREEN x2';bannerT=1.6;await sleep(1500);}
 await sleep(500);win=fin;sfx.win();winPulse=1;await sleep(1200);
 coinShower(fin>=bet*100?160:90);banner='TOTAL WIN '+fmt(fin);bannerT=2;flash=.6;burst(360,GY+GH/2,80,1.8);await sleep(2300);
 balance+=fin;store.set('bal',balance);
 featureOn=false;cellState={};winLabel='WIN';win=fin;dispWin=fin;
}
// ---------- input ----------
function pt(e){const b=cv.getBoundingClientRect(),t=e.touches?e.touches[0]:e;return [(t.clientX-b.left)*720/b.width,(t.clientY-b.top)*cv.height/b.height-DY];}
cv.addEventListener('pointerdown',e=>{const [x,y]=pt(e);if(teachPop){teachPop=false;sfx.click();return;}if(Math.hypot(x-560,y-1146)<90)press.spin=now();else if(x>24&&x<336&&y>882&&y<938)press.ad=now();else if(Math.hypot(x-82,y-1146)<45)press.minus=now();else if(Math.hypot(x-372,y-1146)<45)press.plus=now();if(offerStep>0){const cl=Math.hypot(x-640,y-260)<45||(y>1000&&y<1020+10&&Math.abs(x-360)<120);if(cl){offerStep=offerStep===1?2:0;sfx.click();return;}
  if(offerStep===1&&x>130&&x<590&&y>880&&y<966){offerStep=0;confirmPack=STARTER;sfx.click();return;}
  if(offerStep===2&&x>110&&x<610&&y>890&&y<976){offerStep=0;adReadyAt=0;openAd();return;}return;}

 if(confirmPack){if(y>670&&y<740){if(x>130&&x<330)confirmPack=null;else if(x>390&&x<590){const pk=confirmPack;confirmPack=null;buyPack(pk);}}return;}
 if(shopOpen){if(Math.hypot(x-645,y-150)<45){shopOpen=false;return;}PACKS.forEach((pk,i)=>{const [bx,by,w,h]=packRect(i);if(x>bx&&x<bx+w&&y>by&&y<by+h){confirmPack=pk;sfx.click();}});return;}
 if(!busy&&x>14&&x<198&&y>6&&y<80){press.shop=now();shopOpen=true;sfx.click();return;}
 if(!busy&&!featureOn&&x>24&&x<336&&y>882&&y<938){openAd();return;}
 if(!busy&&x>24&&x<354&&y>970&&y<1062){shopOpen=true;return;}
 if(busy&&!(autoLeft>0&&Math.hypot(x-560,y-1146)<90))return;
 if(Math.hypot(x-560,y-1145)<85){spinHold={fired:false};clearTimeout(spinTimer);spinTimer=setTimeout(()=>{if(!spinHold)return;spinHold.fired=true;if(autoLeft>0){autoLeft=0;toast={t:'AUTO SPIN OFF',until:now()+1500};}else{store.set('autoUsed',true);autoLoop(Infinity);toast={t:'AUTO SPIN ON',until:now()+1500};}sfx.click();},550);return;}
 if(y>1100&&y<1200){if(Math.hypot(x-82,y-1146)<50){betIdx=Math.max(0,betIdx-1);store.set('bet',betIdx);toast={t:'BET '+fmt(BETS[betIdx]),until:now()+1300};sfx.click();}
  else if(Math.hypot(x-372,y-1146)<50){betIdx=Math.min(BETS.length-1,betIdx+1);store.set('bet',betIdx);toast={t:'BET '+fmt(BETS[betIdx]),until:now()+1300};sfx.click();}
}
 if(Math.hypot(x-668,y-42)<34){sound=!sound;}
});
cv.addEventListener('pointerup',()=>{if(spinHold){clearTimeout(spinTimer);const held=spinHold.fired;spinHold=null;press.spin=null;if(!held){if(autoLeft>0){autoLeft=0;toast={t:'AUTO SPIN OFF',until:now()+1500};sfx.click();}else if(!busy)runSpin();}}});
cv.addEventListener('pointercancel',()=>{clearTimeout(spinTimer);spinHold=null;press.spin=null;});
function show(id){['splash','age','lobby','game'].forEach(s=>{$(s).classList.toggle('on',s===id);$(s).style.display=(s===id)?'flex':'none';});if(id==='lobby')$('lobbybal').textContent='Balance: '+fmt(balance)+' coins';try{window.AndroidAds&&AndroidAds.setBannerVisible(id!=='lobby');}catch(e){}}
$('ageyes').onclick=()=>{store.set('age',true);show('lobby');};
$('ageno').onclick=()=>{$('age').innerHTML='<h2>Sorry</h2><p>This game is only for adults 18+.</p>';};
$('tile1').onclick=()=>{show('game');if(!store.get('offers_seen',false)){store.set('offers_seen',true);setTimeout(()=>{offerStep=1;},1200);}if(!window._started){window._started=1;initReels();requestAnimationFrame(draw);}};
window.BR={show,demo:function(){featureOn=true;lamps=2;bellCount=7;const vals={0:5,2:10,4:3,6:25,8:2,10:8,13:{jackpot:'MINOR'}};for(const k in vals){const v=vals[k];cellState[k]={bell:typeof v==='object'?v:{value:v},fresh:false,pop:0,t0:now()-2000};}win=5200;dispWin=5200;winPulse=.3;}};
setTimeout(()=>{$('loadtxt').textContent='';show(store.get('age',false)?'lobby':'age');},1800);
})();
