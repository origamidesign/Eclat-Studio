
"use strict";
/* Late ignition: independent crackling clusters, not frame-to-frame random dots. */
const quietShell=shell, oldSound=sound, sparksCache=new WeakMap();
const crackleRockets=new Set(["crackle","mix","willow"]);
function ignitionTime(e) {
  if(Number.isFinite(e.visualLaunch))return e.visualLaunch;
  return (e.type==="willow"?.72:.61)+(e.seed%17)*.004;
}
function crackleClusters(e) {
  const key=[e.type,e.seed,e.power].join("|"),saved=sparksCache.get(e);
  if(saved?.key===key)return saved.clusters;
  const r=rng(e.seed^0x75bda911), intensity=e.power/100, kind=e.type;
  const clusters=[];
  const total=Math.round((kind==="crackle"?47:kind==="mix"?18:15)*intensity);
  for(let i=0;i<total;i++){
    const layer=i%3, angle=r()*TAU, depth=r()*2-1;
    const radial=Math.sqrt(1-depth**2)*(.72+.26*r());
    const radius=(kind==="willow"?171:190)*radial;
    const onset=(kind==="willow"?1.13:.79)+layer*.37+(r()-.5)*.49;
    const reach=1-Math.exp(-1.6*onset);
    const ox=Math.cos(angle)*radius*reach*(1+.13*depth);
    const oy=Math.sin(angle)*radius*reach+(kind==="willow"?31:14)*onset*onset;
    const flecks=[];
    const density=Math.round((kind==="crackle"?16:10)*(.65+.57*r()));
    for(let n=0;n<density;n++){
      const a=r()*TAU,v=(15+r()*73)*(1-depth*.15);
      flecks.push({delay:r()*.20,life:.13+r()*.29,vx:Math.cos(a)*v,vy:Math.sin(a)*v,lum:r(),phase:r()*TAU});
    }
    clusters.push({onset,ox,oy,layer,depth,flare:.65+r()*.35,flecks});
  }
  clusters.sort((a,b)=>a.depth-b.depth);
  sparksCache.set(e,{key,clusters});
  return clusters;
}
function renderCrackles(e,age,x,y,scale,power) {
  const t=age-ignitionTime(e);
  if(t<.5||t>3.9)return;
  const warm=lightSprite([255,192,87]), bright=lightSprite([255,252,239]), ice=lightSprite([173,209,255]);
  const colored=lightSprite(mixRgb(rgb(e.color),[255,216,140],.48));
  ctx.lineCap="round";
  for(const g of crackleClusters(e)){
    const d=t-g.onset;if(d<0||d>.74)continue;
    const ox=x+g.ox*scale, oy=y+g.oy*scale;
    const head=g.layer===2 ? ice : g.layer===1 ? warm : colored;
    const str=g.flare*Math.min(1.13,.53+power*.47);
    const peak=Math.exp(-d*38)*str;
    if(peak>.025){
      lamp(head,ox,oy,(15+g.flare*11)*scale,peak);
      lamp(bright,ox,oy,5.5*scale,peak);
    }
    for(const p of g.flecks){
      const s=d-p.delay;if(s<0||s>p.life)continue;
      const f=s/p.life, drift=(1-Math.exp(-s*5.2))*.25;
      const vx=ox+p.vx*drift*scale, vy=oy+(p.vy*drift+33*s*s)*scale;
      const scint=.62+.38*Math.cos(p.phase+s*(36+17*p.lum));
      const alpha=str*(1-f)**.85*scint;
      const radius=(1.75+p.lum*2.7)*scale;
      if(p.lum>.34 && s>.028){
        const tail=(1-Math.exp(-Math.max(0,s-.063)*5.2))*.25;
        ctx.globalAlpha=alpha*.72;ctx.strokeStyle=g.layer===2?"#dceaff":"#ffe9b6";
        ctx.lineWidth=(.48+p.lum*.49)*scale;
        ctx.beginPath();ctx.moveTo(ox+p.vx*tail*scale,oy+(p.vy*tail+24*s*s)*scale);
        ctx.lineTo(vx,vy);ctx.stroke();
      }
      lamp(head,vx,vy,radius*1.72,alpha*.61);
      lamp(bright,vx,vy,radius*.62,alpha);
    }
  }
}
function goldRain(e,t,x,y,scale,power){
  const r=rng(e.seed^0xd33fa5), life=3.45;
  if(t<.085||t>life)return;
  const gold=lightSprite([255,189,84]), pearl=lightSprite([255,245,199]);
  const count=Math.round(36*power);
  for(let i=0;i<count;i++){
    const theta=i*2.399963+(r()-.5)*.16, speed=101+r()*109, heavy=19+r()*12;
    const life=2.3+r()*1.20, f=t/life;if(f>1)continue;
    const q=.55+r()*.45, phase=r()*TAU;
    const a=1-Math.exp(-t*1.12), b=1-Math.exp(-Math.max(0,t-.65)*1.12);
    const u=Math.cos(theta)*speed,v=Math.sin(theta)*speed*.76;
    const drawX=x+u*a*scale,drawY=y+(v*a+heavy*t*t)*scale;
    const prevX=x+u*b*scale,prevY=y+(v*b+heavy*Math.max(0,t-.65)**2)*scale;
    const fade=(1-smooth(.34,1,f))*q;
    ctx.globalAlpha=.53*fade;ctx.strokeStyle="#ffe7a7";ctx.lineWidth=(.52+.48*q)*scale;
    ctx.beginPath();ctx.moveTo(prevX,prevY);ctx.quadraticCurveTo(drawX-u*.053*scale,drawY-39*t*scale,drawX,drawY);ctx.stroke();
    if(Math.sin(phase+t*31)>.05){
      lamp(gold,drawX,drawY,5.9*scale,fade*.56);
      lamp(pearl,drawX,drawY,2.4*scale,fade*.85);
    }
  }
}
shell=function(e,age,x,y,scale,power){
  quietShell(e,age,x,y,scale,power);
  if(!crackleRockets.has(e.type))return;
  if(e.type==="willow")goldRain(e,age-ignitionTime(e),x,y,scale,power);
  renderCrackles(e,age,x,y,scale,power);
};
sound=function(e){
  if(!crackleRockets.has(e.type)){oldSound(e);return;}
  if(muted||!audio||audio.state!=="running")return;
  const rate=audio.sampleRate, launch=ignitionTime(e), base=audio.createBuffer(1,Math.ceil(rate*4.5),rate), data=base.getChannelData(0);
  const r=rng(e.seed^0x197e9971), power=e.power/100;
  const burst=(start,length,amp,cut,carrier=0)=>{
    let f=0;const offset=Math.round(start*rate);
    for(let n=0;n<length*rate&&offset+n<data.length;n++){
      const t=n/rate, noise=r()*2-1;f+=cut*(noise-f);
      data[offset+n]+=amp*Math.exp(-t/(length*.22))*(carrier?f*.8+Math.sin(t*carrier*TAU*(1-t*.54))*.43:noise-f*.7);
    }
  };
  burst(.01,.13,.067,.78,105);
  burst(launch,.65,.36*Math.min(1,power),.072,57);
  for(const cl of crackleClusters(e)){
    burst(launch+cl.onset,.026+(.024*r()),(.023+.04*r())*Math.min(1.1,power),.34);
    if(r()>.44)burst(launch+cl.onset+.062+r()*.14,.021,.025*Math.min(1,power),.48);
  }
  for(let i=0;i<data.length;i++) if(Math.abs(data[i])>.88)data[i]=Math.sign(data[i])*.88;
  const source=audio.createBufferSource();source.buffer=base;source.connect(audio.destination);
  if(recordingResources?.audioDestination)source.connect(recordingResources.audioDestination);
  source.start();
  liveCrackleAudio.add(source);
  source.onended=()=>liveCrackleAudio.delete(source);
};
const liveCrackleAudio=new Set();
const earlierPlayback=playback;
playback=function(active){
  if(!active)for(const source of liveCrackleAudio){try{source.stop();}catch{}}
  earlierPlayback(active);
};
const demoCrackle=[
  ["willow",.37,.39,0,124,119,447,"#ffd287"],
  ["crackle",.47,.28,.18,140,130,1145,"#f7d8b8"],
  ["mix",.67,.43,.69,126,125,819,"#ec6b9b"],
  ["crackle",.27,.39,1.94,118,124,2323,"#a4d5ff"],
  ["bloom",.53,.32,2.15,107,103,450,"#f9b9e8"],
  ["willow",.65,.32,2.56,129,114,991,"#ffcf74"],
  ["crackle",.52,.40,3.10,152,146,313,"#ffe9b1"],
  ["crackle",.73,.27,3.46,121,118,612,"#beceff"]
].map(([type,x,y,t,size,power,seed,color])=>({...defaults(type),x,y,t,size,power,seed,color}));
$("crackle-demo").onclick=()=>{
  if(recording||exportingGif)return;
  snapshot();replaceEvents(demoCrackle);help("Démo Crépitement en cascade. Lancez la lecture pour voir les salves.");
};

const oldMuteClick=$("sound").onclick;
$("sound").onclick=async()=>{await oldMuteClick();if(muted)for(const source of liveCrackleAudio){try{source.stop();}catch{}}};
