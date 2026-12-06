
"use strict";
/* Optical pass: drifting lit smoke, source flare, graded embers and separate depth layers. */
const baseOpticalEffect=renderEffect, baseOpticalBackground=background, baseOpticalSound=sound;
const cinemaKinds=new Set(["brocade","duo"]);
const fireKinds=new Set(["crackle","mix","willow","bloom","ring","palm","brocade","duo"]);
const cinemaCache=new WeakMap(), smokeCache=new Map();
let nightBackdrop=false;
effects.brocade=["Brocade dorée","❊","#ffd38e","Feux"];
effects.duo=["Pivoine à double cœur","✺","#9a8bff","Feux"];

function smokeTexture(color,variant){
  const key=color.join(",")+"-"+variant;
  if(smokeCache.has(key))return smokeCache.get(key);
  if(smokeCache.size>=24)smokeCache.delete(smokeCache.keys().next().value);
  const c=document.createElement("canvas");c.width=c.height=72;
  const g=c.getContext("2d"),im=g.createImageData(72,72);
  for(let y=0;y<72;y++)for(let x=0;x<72;x++){
    const dx=(x-36)/36,dy=(y-36)/36, rad=Math.hypot(dx,dy),i=(y*72+x)*4;
    const wave=.62+.13*Math.sin(dx*9.1+variant*.83+Math.sin(dy*6.7))+
      .11*Math.sin(dy*12.7-dx*8.6+variant)+.09*Math.cos(dx*16.1+dy*8.9+variant*3.1)+.05*Math.sin(dy*28.3-dx*19.4);
    const edge=(1-smooth(.25,1.0,rad));
    im.data[i]=color[0];im.data[i+1]=color[1];im.data[i+2]=color[2];im.data[i+3]=Math.round(188*wave*edge);
  }
  g.putImageData(im,0,0);smokeCache.set(key,c);return c;
}
function bloomTime(e){
  if(e.type==="duo")return .69+(e.seed%13)*.005;
  if(e.type==="brocade")return .86+(e.seed%13)*.006;
  return (e.type==="willow"?.72:.61)+(e.seed%17)*.004;
}
function smokeAt(e,t,x,y,size){
  if(transparent||t<0||t>5.05)return;
  const breeze=e.seed%101/100-.5, rand=rng(e.seed^0x1202cad5);
  const hot=rgb(e.color), body=[44,39,48];
  const flash=Math.exp(-t*3.3), shade=(1-smooth(2.6,5.05,t));
  ctx.save();
  ctx.globalCompositeOperation="source-over";
  for(let i=0;i<7;i++){
    const phase=rand()*TAU, dist=(10+rand()*53)*(1-Math.exp(-t*.71)), fall=rand()*11;
    const dx=x+(Math.cos(phase)*dist+(breeze*49+2)*t)*size;
    const dy=y+(Math.sin(phase)*dist+t*fall-11)*size;
    const r=(23+rand()*38+13*t)*size;
    ctx.globalAlpha=shade*smooth(0,.35,t)*(.055+rand()*.067);
    ctx.drawImage(smokeTexture(body,i%3),dx-r,dy-r,r*2,r*2);
    ctx.globalCompositeOperation="screen";
    ctx.globalAlpha=shade*(flash*.14+.075*Math.exp(-t*.74))*smooth(0,.10,t);
    ctx.drawImage(smokeTexture(mixRgb(hot,[102,83,70],.67),i%3),dx-r*.92,dy-r*.82,r*1.84,r*1.64);
    ctx.globalCompositeOperation="source-over";
  }
  ctx.restore();
}
function cinemaParticles(e){
  let old=cinemaCache.get(e);const key=[e.type,e.seed,e.power].join(" ");
  if(old?.key===key)return old.p;
  const r=rng(e.seed^0x2d0b93ee), golden=e.type==="brocade", gain=e.power/100;
  const count=Math.round((golden?194:244)*gain), p=[];
  for(let i=0;i<count;i++){
    const u=r()*2-1, h=Math.sqrt(1-u*u), a=i*2.399963+(r()-.5)*.24;
    const inner=!golden&&i%3===0, delayed=!golden&&i%11===0;
    const reach=golden?(163+r()*79):inner?(82+r()*29):(169+r()*70);
    const life=golden?(2.45+r()*1.9):inner?(1.5+r()*.9):(1.75+r()*1.24);
    p.push({
      vx:Math.cos(a)*h*reach,vy:Math.sin(a)*h*reach*(golden?.72:1),
      z:u, life, birth:r()*.10+(delayed?.13:0)+(inner?.06:0), inner,
      drag:golden?.95:1.55, weight:golden?22+r()*13:10+r()*11,
      tail:golden?.55+r()*.42:.20+r()*.28,
      strength:.51+r()*.49, width:.52+r()*1.10,
      flutter:r()*TAU, seed:r()
    });
  }
  p.sort((a,b)=>a.z-b.z);
  cinemaCache.set(e,{key,p});return p;
}
function cinemaDraw(e,age,x,y,scale,power){
  const start=bloomTime(e), golden=e.type==="brocade", base=rgb(e.color);
  const flare=lightSprite([255,251,220]);
  if(age<start){rocket(e,age/start,x,y,scale,lightSprite(base),base);return;}
  const t=age-start;
  if(t<.40){
    const flash=Math.exp(-t*20)*Math.min(1,power);
    lamp(lightSprite(base),x,y,88*scale,.52*flash);
    lamp(flare,x,y,36*scale,.95*flash);
    lamp(flare,x,y,8*scale,flash);
  }
  const main=golden?mixRgb(base,[255,165,66],.36):base;
  const inner=golden?[255,222,140]:mixRgb(base,[255,207,137],.78);
  const tone=[main,inner].map(c=>({
    sprite:lightSprite(c), warm:"rgb("+mixRgb(c,[255,161,78],.32).join(",")+")",
    fresh:"rgb("+mixRgb(c,[255,251,221],.66).join(",")+")"
  }));
  ctx.lineCap="round";
  for(const s of cinemaParticles(e)){
    const d=t-s.birth;if(d<0||d>s.life)continue;
    const aged=d/s.life, flicker=.8+.20*Math.sin(s.flutter+d*(24+s.seed*18));
    const a=(1-smooth(golden?.34:.24,1,aged))*s.strength;
    const q=(at)=>{const u=Math.max(0,at), m=1-Math.exp(-s.drag*u), z=1+s.z*m*.29;
      return [x+scale*(s.vx*m*z+(s.seed-.5)*12*u*u),y+scale*(s.vy*m*z+s.weight*u*u)];};
    const h=q(d), a0=q(d-s.tail), mid=q(d-s.tail*.35), c=tone[Number(s.inner)];
    const w=s.width*scale*(.90+s.z*.18);
    if(Math.hypot(h[0]-a0[0],h[1]-a0[1])>1.3){
      ctx.strokeStyle=c.warm;ctx.lineWidth=w*1.35;ctx.globalAlpha=a*.32;
      ctx.beginPath();ctx.moveTo(...a0);ctx.quadraticCurveTo(...mid,...h);ctx.stroke();
      ctx.strokeStyle=c.fresh;ctx.lineWidth=w*.63;ctx.globalAlpha=a*.76;
      ctx.beginPath();ctx.moveTo(...mid);ctx.lineTo(...h);ctx.stroke();
    }
    lamp(c.sprite,h[0],h[1],w*(golden?5.2:7.6),a*flicker*.71);
    lamp(flare,h[0],h[1],w*(aged>.65?1.3:2.1),a*flicker);
    if(s.seed>.55&&d>.34){
      const pop=Math.max(0,Math.sin(d*37+s.flutter))**5;
      if(pop>.07){const q0=q(d-.067-s.seed*.21);lamp(c.sprite,q0[0]+Math.cos(s.flutter+d)*4*scale,q0[1]+3*scale,w*2.4,a*.85*pop);}
    }
  }
}
renderEffect=function(e,age){
  if(age<0)return;
  const cinematic=cinemaKinds.has(e.type), size=e.size/100;
  if(fireKinds.has(e.type))smokeAt(e,age-bloomTime(e),e.x*W,e.y*H,size);
  if(!cinematic){baseOpticalEffect(e,age);return;}
  if(age>5.45)return;
  ctx.save();ctx.globalCompositeOperation="lighter";
  cinemaDraw(e,age,e.x*W,e.y*H,size,e.power/100);
  ctx.restore();
};
background=function(){
  if(!nightBackdrop||transparent||decor){baseOpticalBackground();return;}
  canvas.classList.remove("transparent-preview");
  ctx.fillStyle="#050508";ctx.fillRect(0,0,W,H);
};
sound=function(e){
  if(!cinemaKinds.has(e.type)){baseOpticalSound(e);return;}
  const acoustic={...e,type:e.type==="brocade"?"willow":"mix",visualLaunch:bloomTime(e)};
  baseOpticalSound(acoustic);
};
const cinemaDemo=[
 ["duo",.49,.34,0,137,118,864,"#9d7cff"],
 ["willow",.32,.42,.29,107,105,2271,"#ffcf83"],
 ["crackle",.69,.40,.91,121,118,1702,"#b8e3ff"],
 ["brocade",.58,.31,1.75,147,122,512,"#ffd48a"],
 ["duo",.27,.35,2.77,100,98,3648,"#ff789d"],
 ["crackle",.45,.38,3.54,115,130,193,"#e9d9ff"],
 ["brocade",.68,.37,4.0,133,117,1071,"#ffd2a4"],
 ["duo",.46,.30,4.78,148,135,1564,"#76bdff"],
 ["crackle",.76,.42,5.0,114,126,934,"#ffecd3"]
].map(([type,x,y,t,size,power,seed,color])=>({...defaults(type),x,y,t,size,power,seed,color}));
$("cinema-demo").onclick=()=>{
 if(recording||exportingGif)return;
 snapshot();decorVersion++;setDecor(null);transparent=false;nightBackdrop=true;
 replaceEvents(cinemaDemo);
 help("Démo Grand spectacle : double cœur, brocades et crépitements. Appuyez sur Lire.");
};
const oldDecorClose=$("decor-dialog").onclose;
$("decor-dialog").onclose=e=>{
 if(e.target.returnValue==="night"){
  decorVersion++;setDecor(null);transparent=false;nightBackdrop=true;help("Ciel noir activé.");return;
 }
 if(["sky","transparent","camera","photo"].includes(e.target.returnValue))nightBackdrop=false;
 oldDecorClose(e);
};
library();
