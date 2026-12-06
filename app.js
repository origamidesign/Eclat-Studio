"use strict";
const $ = id => document.getElementById(id);
const canvas = $("scene");
let ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;
const effects = {
  bloom:["Chrysanthème","✺","#e2a3ff","Feux"],
  willow:["Saule doré","☄","#ffcc79","Feux"],
  ring:["Anneau","◉","#83ddff","Feux"],
  palm:["Palmier","✷","#ff967f","Feux"],
  crackle:["Crépitement","✧","#fff0bb","Feux"],
  crackleDense:["Crépitement intense","✹","#ffce78","Feux"],
  mix:["Multicolore","✦","#f39fce","Feux"],
  heart:["Cœur","♡","#ff769e","Formes"],
  star:["Étoile","☆","#ffe38b","Formes"],
  text:["Message en feu","Aa","#d8aaff","Formes"],
  snow:["Neige","❄","#d3edff","Ambiance"],
  rain:["Pluie","╱","#8eacff","Ambiance"],
  lightning:["Éclair","ϟ","#c6bbff","Ambiance"],
  fire:["Flammes","♨","#ff904f","Ambiance"],
  bubble:["Bulles","○","#8affdf","Ambiance"],
  trail:["Traînée","∿","#f59ce6","Ambiance"],
  comet:["Comète","☄","#ffc49c","Ambiance"]
};
const palette = ["#e2a3ff","#ff769e","#ffcc79","#83ddff","#85ebac","#fff4da"];
const randomPalette = [...palette,"#ff515d","#ffe769","#2ee9df","#aa83ff","#ff8c43","#6ba8ff"];
let lastRandomColor = "";
function rollColor(avoid) {
  const available=randomPalette.filter(color=>color!==avoid&&color!==lastRandomColor);
  return lastRandomColor=available[Math.floor(Math.random()*available.length)];
}
const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
const fmt = value => value.toLocaleString("fr-FR",{maximumFractionDigits:1});
const timeLabel = value => `${String(Math.floor(value / 60)).padStart(2,"0")}:${(value % 60).toFixed(1).padStart(4,"0")}`;
function rng(seed) {
  return () => {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function defaults(type) {
  return {type,color:effects[type][2],size:100,power:100,delay:0,text:"BONNE FÊTE"};
}
const demo = [
  ["willow",.21,.44,0,102],["bloom",.53,.32,.4,124],["ring",.79,.42,1.1,93],
  ["palm",.15,.55,2.7,75],["heart",.48,.40,3.6,98],["crackle",.77,.31,4.4,108],
  ["bloom",.29,.38,5.6,94],["mix",.67,.34,5.9,125],["text",.5,.38,8.4,115]
].map(([type,x,y,t,size],index) => ({...defaults(type),x,y,t,size,seed:35+index*173}));
let events = demo.map(event => ({...event}));
let next = defaults("bloom"), selected = null, category = "Feux";
let clock = 0, playing = false, cover = true, previous = performance.now();
let decor = null, decorStream = null, decorPhoto = null, decorVersion = 0;
let muted = true, audio, recording = null, recordingResources = null;
let transparent = false, exportingGif = false;
let previews = [], lastStroke = null, undoStack = [], endTime = null;
const defaultLetterDuration=3.5, minLetterDuration=1, maxLetterDuration=8;
const letterDuration=e=>Number.isFinite(e.letterDuration)?clamp(e.letterDuration,minLetterDuration,maxLetterDuration):defaultLetterDuration;
const effectSpan=e=>e.type==="text"?1.5+letterDuration(e):e.type==="crackleDense"?5.4:
  (["willow","brocade","duo"].includes(e.type)?5.9:["bloom","mix"].includes(e.type)?4.5:3.5);
const naturalDuration = () => Math.max(12,Math.ceil(Math.max(6,...events.map(e=>e.t+Math.max(6,effectSpan(e))))/3)*3);
const timelineLength = () => Math.max(naturalDuration(),endTime??0);
const duration = () => endTime??naturalDuration();
const maxEndTime = 306;
const current = () => selected || next;
const help = message => { $("status").textContent = message; };
function snapshot() {
  undoStack.push({events:events.map(e=>({...e})),cover,endTime});
  if (undoStack.length > 50) undoStack.shift();
}
function mount(type, text, parent, action) {
  const el = document.createElement(type);
  if (text) el.textContent = text;
  parent.append(el);
  if (action) el.addEventListener("click",action);
  return el;
}
function updateControls() {
  const e = current(), [name,glyph] = effects[e.type];
  $("selected-icon").textContent = glyph;
  $("selected-icon").style.setProperty("--effect",e.color);
  $("selected-name").textContent = name;
  $("selection-label").textContent = selected ? `Effet à ${fmt(e.t)} s` : "Prochain effet";
  $("message-controls").hidden = e.type !== "text";
  $("message").value = e.text;
  $("unselect").hidden = !selected;
  $("remove").hidden = !selected;
  for (const key of ["size","power","delay"]) {
    $(key).value = e[key];
    $(key+"-value").textContent = fmt(e[key]) + (key === "delay" ? " s" : " %");
  }
  $("random-color").checked = e.randomColor===true;
  $("colors").replaceChildren();
  for (const color of palette) {
    const button = mount("button",null,$("colors"),() => setColor(color));
    button.style.backgroundColor = color;
    button.setAttribute("aria-label",`Couleur ${color}`);
    button.setAttribute("aria-pressed",String(e.color === color));
    button.classList.toggle("active",e.color === color);
  }
  const custom = mount("input",null,$("colors"));
  custom.type = "color";
  custom.setAttribute("aria-label","Couleur personnalisée");
  custom.value = e.color;
  custom.onchange = () => setColor(custom.value);
}
function setColor(color) {
  if (selected) snapshot();
  current().color = color;
  delete current().randomColor;
  updateControls();
  updateTimeline();
}
function library() {
  $("tabs").replaceChildren();
  for (const name of ["Feux","Formes","Ambiance"]) {
    const b = mount("button",name,$("tabs"),() => {category = name; library();});
    b.classList.toggle("active",category === name);
    b.setAttribute("aria-pressed",String(category === name));
  }
  $("effects").replaceChildren();
  for (const [type,[name,glyph,color,group]] of Object.entries(effects)) {
    if (group !== category) continue;
    const b = mount("button",null,$("effects"),() => {
      if (selected) snapshot();
      const e=current();
      Object.assign(e,{type,color:e.randomColor?e.color:color});
      if(type==="text"&&e.randomColor)e.letterMode="single";
      updateControls();
      updateTimeline();
      library();
    });
    b.className = `effect${current().type === type ? " active" : ""}`;
    b.setAttribute("aria-pressed",String(current().type === type));
    mount("i",glyph,b).style.setProperty("--effect",color);
    mount("span",name,b);
  }
}
function select(event) {
  selected = event;
  if (event) category = effects[event.type][3];
  updateControls();
  updateTimeline();
  library();
}
function updateTimeline() {
  const length = timelineLength();
  $("seek").max = length;
  clock=Math.min(clock,length);
  positionUI();
  updateEndMarker(length);
  $("undo").disabled = !undoStack.length;
  $("clear").disabled = !events.length;
  $("ruler").replaceChildren();
  const step = Math.max(3,Math.ceil(length/8/3)*3);
  for (let t=0;t<length;t+=step) {
    const tick = mount("span",`${t} s`,$("ruler"));
    tick.className = "tick";
    tick.style.left = `${t / length * 100}%`;
  }
  $("markers").replaceChildren();
  const ends = [-Infinity,-Infinity,-Infinity];
  for (const e of [...events].sort((a,b)=>a.t-b.t)) {
    let row = ends.findIndex(t=>e.t-t>length*.055);
    if (row < 0) row = ends.indexOf(Math.min(...ends));
    ends[row] = e.t;
    const b = mount("button",effects[e.type][1],$("markers"),() => select(e));
    b.className = `marker${e === selected ? " active" : ""}${endTime!==null && e.t>=endTime ? " after-end" : ""}`;
    b.style.left = `${clamp(e.t / length * 100,2,98)}%`;
    b.style.top = `${22+row*22}px`;
    b.style.setProperty("--effect",e.color);
    b.title = `${effects[e.type][0]} · ${fmt(e.t)} s`;
    b.setAttribute("aria-label",b.title);
    b.onkeydown = event => {
      if (!["ArrowLeft","ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      snapshot();
      e.t = clamp(Math.round((e.t+(event.key==="ArrowRight"?.1:-.1))*10)/10,0,295);
      select(e);
      const buttons = [...$("markers").children];
      buttons[[...events].sort((a,b)=>a.t-b.t).indexOf(e)]?.focus();
    };
    b.onpointerdown = event => {
      if (event.button !== 0) return;
      event.stopPropagation();
      const start = event.clientX, original = e.t, width = $("track").clientWidth;
      let dragged = false;
      b.setPointerCapture(event.pointerId);
      b.onpointermove = move => {
        if (!dragged && Math.abs(move.clientX-start)<4) return;
        if (!dragged) snapshot();
        dragged = true;
        e.t = clamp(Math.round((original+(move.clientX-start)/width*length)*10)/10,0,Math.min(length,295));
        b.style.left = `${clamp(e.t/length*100,2,98)}%`;
      };
      b.onpointerup = b.onpointercancel = () => {
        b.onpointermove = null;
        if (dragged) select(e);
      };
    };
  }
}
function updateEndMarker(length=timelineLength()) {
  const end=duration(), percent=end/length*100;
  const marker=$("end-marker");
  $("end-boundary").style.left=percent+"%";
  $("end-boundary").classList.toggle("end-near-left",percent<19);
  $("cut-region").style.left=percent+"%";
  $("cut-region").hidden=endTime===null||percent>=100;
  marker.textContent="Fin · "+fmt(end)+" s";
  marker.title="Glisser pour déplacer la fin, ou utiliser les flèches.";
  marker.setAttribute("aria-label","Fin "+(endTime===null?"automatique":"du spectacle")+" à "+fmt(end)+" secondes");
  $("end-reset").hidden=endTime===null;
  $("count").textContent=events.length+" effet"+(events.length===1?"":"s")+" · "+fmt(end)+" s";
}
function cleanEnd(seconds,length=timelineLength()){
  return clamp(Math.round(seconds*10)/10,.1,Math.min(maxEndTime,length));
}
function setEnd(seconds) {
  if(recording||exportingGif||endTime===seconds)return;
  snapshot();
  if(playing)playback(false);
  previews=[];
  endTime=seconds;
  updateTimeline();
}
function bindEndMarker(){
  const marker=$("end-marker");
  $("end-here").onclick=()=>setEnd(cleanEnd(clock));
  $("end-reset").onclick=()=>setEnd(null);
  marker.onclick=()=>seek(duration());
  marker.onkeydown=event=>{
    const shift=event.shiftKey?1:.1;
    const target={ArrowLeft:duration()-shift,ArrowRight:duration()+shift,Home:.1,End:timelineLength()};
    if(!Object.hasOwn(target,event.key))return;
    event.preventDefault();
    setEnd(cleanEnd(target[event.key]));
  };
  marker.onpointerdown=event=>{
    if(event.button!==0||recording||exportingGif)return;
    event.stopPropagation();
    const length=timelineLength(), width=$("track").clientWidth, origin=duration(), start=event.clientX;
    let dragged=false;
    marker.setPointerCapture(event.pointerId);
    marker.onpointermove=move=>{
      if(!dragged&&Math.abs(move.clientX-start)<3)return;
      const proposed=cleanEnd(origin+(move.clientX-start)/Math.max(1,width)*length,length);
      if(!dragged&&proposed===origin)return;
      if(!dragged){
        snapshot();
        if(playing)playback(false);
        previews=[];
      }
      dragged=true;
      endTime=proposed;
      updateEndMarker(length);
    };
    marker.onpointerup=marker.onpointercancel=()=>{
      marker.onpointermove=null;
      if(dragged)updateTimeline();
    };
  };
}
bindEndMarker();
function place(x,y,brush=false) {
  if (recording) return;
  if (events.length >= 350) {help("La chronologie contient déjà 350 effets."); return;}
  if (!brush || !lastStroke) snapshot();
  const config = current();
  const e = {...config,x,y,t:Math.round(clamp(clock+config.delay,0,295)*10)/10,seed:Math.floor(Math.random()*2147483647)};
  if(e.randomColor){
    e.color=rollColor(config.color);
    if(e.type==="text")e.letterMode="single";
  }
  events.push(e);
  cover = false;
  if (!playing) previews.push({e,start:performance.now()+e.delay*1000,played:false});
  updateTimeline();
}
function position(event) {
  const r = canvas.getBoundingClientRect();
  if (document.fullscreenElement) {
    const scale = Math.min(r.width/W,r.height/H);
    return [clamp((event.clientX-r.left-(r.width-W*scale)/2)/(W*scale),0,1),clamp((event.clientY-r.top-(r.height-H*scale)/2)/(H*scale),0,1)];
  }
  return [clamp((event.clientX-r.left)/r.width,0,1),clamp((event.clientY-r.top)/r.height,0,1)];
}
canvas.onpointerdown = event => {
  if (event.button !== 0) return;
  const [x,y] = position(event);
  place(x,y);
  if (["trail","bubble","fire"].includes(current().type)) {
    lastStroke = {x,y};
    canvas.setPointerCapture(event.pointerId);
  }
};
canvas.onpointermove = event => {
  if (!lastStroke) return;
  const [x,y] = position(event);
  if (Math.hypot(x-lastStroke.x,y-lastStroke.y)<.035) return;
  place(x,y,true);
  lastStroke = {x,y};
};
canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = () => {lastStroke = null;};
canvas.onkeydown = event => {if (event.key === "Enter") {event.preventDefault(); place(.5,.37);}};
const lettering = document.createElement("canvas");
lettering.width = 880;
lettering.height = 106;
const ink = lettering.getContext("2d",{willReadFrequently:true});
const letterCache = new Map();
function letterPoints(text) {
  if (letterCache.has(text)) return letterCache.get(text);
  ink.clearRect(0,0,880,106);
  ink.font = "900 78px Segoe UI, sans-serif";
  ink.textAlign = "center";
  ink.textBaseline = "middle";
  ink.lineWidth = 2;
  ink.strokeText(text,440,54,790);
  const outline = ink.getImageData(0,0,880,106).data;
  ink.clearRect(0,0,880,106);
  ink.fillText(text,440,54,790);
  const fill = ink.getImageData(0,0,880,106).data;
  const random = rng(127);
  const points = [];
  for (let y=4;y<104;y+=3) {
    for (let x=20;x<860;x+=3) {
      const index = (y*880+x)*4+3;
      const border = outline[index]>95;
      if (border || (fill[index]>170 && random()<.36)) {
        points.push([x-440,y-54,random(),random(),border]);
      }
    }
  }
  if (letterCache.size>=24) letterCache.delete(letterCache.keys().next().value);
  letterCache.set(text,points);
  return points;
}
function renderLettering(e,age,x,y,scale,power) {
  const text = e.text.trim();
  if (!text) return;
  const points = letterPoints(text);
  const width = Math.max(1,...points.map(([px])=>Math.abs(px)));
  const magnification = Math.min(scale,W*.44/width);
  const center = clamp(x,width*magnification+12,W-width*magnification-12);
  const baseline = clamp(y,44*magnification+8,H-44*magnification-10);
  const tint=lightSprite(rgb(e.color)), white=lightSprite([255,249,225]);
  ctx.lineWidth = .85;
  for (const [px,py,jitter,heat,border] of points) {
    const offset = .22+(px/880+.5)*.82+jitter*.19;
    const elapsed = age-offset;
    if (elapsed < 0 || heat > Math.min(1,power+.37)) continue;
    const expansion = 1-.15*Math.exp(-elapsed*10);
    const fall = Math.max(0,elapsed-1.05);
    const dx = center+px*magnification*expansion+(jitter-.5)*(3+fall*33);
    const dy = baseline+py*magnification*expansion+fall*fall*(14+heat*30);
    const flicker = .55+.45*Math.sin(heat*83+elapsed*(16+jitter*12))**2;
    const life = clamp(1-Math.max(0,elapsed-.68)/(1.24+heat*.6),0,1);
    const alpha = Math.min(1,elapsed*12)*flicker*life;
    ctx.strokeStyle = e.color;
    ctx.globalAlpha = alpha*(border?.72:.34);
    ctx.beginPath();
    ctx.moveTo(dx-(jitter-.5)*(5+fall*13),dy-2-fall*12);
    ctx.lineTo(dx,dy);
    ctx.stroke();
    lamp(tint,dx,dy,(border?4.3:3.0)*Math.min(scale,1.2),alpha*.85);
    lamp(white,dx,dy,(border?1.6:1.25)*Math.min(scale,1.2),alpha*(.65+heat*.34));
  }
}
const landscape = document.createElement("canvas");
landscape.width = W;
landscape.height = H;
function drawLandscape() {
  const p = landscape.getContext("2d"), random = rng(94);
  const sky = p.createLinearGradient(0,0,0,H);
  sky.addColorStop(0,"#080919");
  sky.addColorStop(.52,"#18142d");
  sky.addColorStop(.74,"#402641");
  sky.addColorStop(.76,"#201b32");
  sky.addColorStop(1,"#090d1e");
  p.fillStyle = sky;
  p.fillRect(0,0,W,H);
  for (let i=0;i<200;i++) {
    p.fillStyle = `rgba(227,213,255,${.12+random()*.43})`;
    const size = .35+random()*1.25;
    p.fillRect(random()*W,random()*H*.7,size,size);
  }
  for (let layer=0;layer<3;layer++) {
    p.beginPath();
    p.moveTo(0,425);
    for (let x=0;x<=W;x+=8) {
      const wave = Math.sin(x*.013+layer*2)+.6*Math.sin(x*.029+layer*4)+.4*Math.sin(x*.051);
      p.lineTo(x,385+layer*14+wave*(24-layer*4)+random()*6);
    }
    p.lineTo(W,425);
    p.closePath();
    p.fillStyle = ["#292139","#1d192e","#111223"][layer];
    p.fill();
  }
  for (let i=0;i<260;i++) {
    const y = 425+random()*125, x = random()*W;
    p.fillStyle = `rgba(160,133,215,${random()*.12})`;
    p.fillRect(x,y,2+random()*70,1);
  }
  for (let i=0;i<75;i++) {
    const x = random()*W, y = 416+random()*5;
    p.fillStyle = i%3 ? "#ffc484" : "#db9dff";
    p.globalAlpha = .2+random()*.65;
    p.fillRect(x,y,1+random()*2,1.3);
    p.globalAlpha *= .22;
    p.fillRect(x,426,2,3+random()*21);
  }
  p.globalAlpha = 1;
}
drawLandscape();
function background() {
  canvas.classList.toggle("transparent-preview",transparent);
  if(transparent){ctx.clearRect(0,0,W,H);return;}
  ctx.filter = $("filter").value;
  const w = decor?.videoWidth || decor?.naturalWidth, h = decor?.videoHeight || decor?.naturalHeight;
  if (w && h) {
    const scale = Math.max(W/w,H/h);
    ctx.drawImage(decor,(W-w*scale)/2,(H-h*scale)/2,w*scale,h*scale);
  } else ctx.drawImage(landscape,0,0);
  ctx.filter = "none";
}

/* Fireworks optics: deterministic 3D emitters; shared by the preview and exports. */
const shellCache=new WeakMap(), lightCache=new Map();
const TAU=Math.PI*2;
const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u);};
const mixRgb=(color,hot,t)=>color.map((v,i)=>Math.round(v+(hot[i]-v)*t));
const rgb=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
function lightSprite(color) {
  const key=color.join(",");
  if(lightCache.has(key)) return lightCache.get(key);
  if(lightCache.size>=64) lightCache.delete(lightCache.keys().next().value);
  const c=document.createElement("canvas");c.width=c.height=64;
  const g=c.getContext("2d"), gr=g.createRadialGradient(32,32,0,32,32,32);
  for(const [f,a] of [[0,1],[.12,.70],[.29,.29],[.52,.092],[.75,.026],[1,0]]) gr.addColorStop(f,"rgba("+key+","+a+")");
  g.fillStyle=gr;g.fillRect(0,0,64,64);lightCache.set(key,c);
  return c;
}
function lamp(sprite,x,y,r,alpha) {
  if(alpha<.006 || r<.1) return;
  ctx.globalAlpha=Math.min(1,alpha);
  ctx.drawImage(sprite,x-r,y-r,2*r,2*r);
}
function profile(type,e) {
  const key=[type,e.seed,e.power].join("|"), old=shellCache.get(e);
  if(old?.key===key)return old.stars;
  const rand=rng(e.seed^0x379b8cf9), pow=e.power/100;
  const shape=type==="heart"||type==="star", willow=type==="willow";
  const config={
    bloom:[269,231,1.28,19,.40,2.55],willow:[132,191,.96,31,.68,3.8],
    ring:[134,206,1.7,11,.20,1.67],palm:[112,175,1.23,62,.60,2.33],
    crackle:[146,192,1.36,25,.31,2.1],mix:[291,245,1.22,17,.39,2.65],
    heart:[180,187,4.90,7,.13,1.57],star:[185,190,4.90,7,.13,1.61],
    comet:[89,158,1.18,68,.49,2.16]
  }[type];
  const [count,speed,drag,gravity,trail,life]=config;
  const stars=[];
  const total=Math.max(26,Math.round(count*pow));
  const axis=(rand()-.5)*.51, ringslant=.70+.21*rand(), cs=Math.cos(axis), sn=Math.sin(axis);
  for(let i=0;i<total;i++) {
    const uniform=(i+rand()*.78)/total, a=shape?uniform*TAU:rand()*TAU;
    let z=rand()*2-1;
    let r=Math.sqrt(1-z*z), vx=Math.cos(a)*r, vy=Math.sin(a)*r;
    let vel=speed*(.76+rand()*.41), birth=rand()*.075, lift=0, flight=life*(.68+rand()*.69);
    let tone=0, size=.40+rand()*.76, trailTime=trail*(.72+rand()*.60);
    let phase=rand()*TAU, sparkle=rand(), seed=rand(), hot=rand(), cx=0,cy=0;
    let jit=rand()*.08;
    if(type==="bloom"||type==="mix") {
      // Inner peony and outer shell emerge at slightly different times.
      if(i%5===0) {vel*=.62;birth+=.045;flight*=.77;size*=.81;tone=1;}
      if(type==="mix"){const layer=i%3, sid=(e.seed%13)*.11+layer*2.15; tone=i%5+1;cx=Math.cos(sid)*layer*13;cy=Math.sin(sid)*layer*11;birth+=layer*.065;vel*=1-layer*.075;}
    }
    if(type==="ring") {
      const t=uniform*TAU;
      const ex=Math.cos(t),ey=Math.sin(t)*ringslant;
      vx=ex*cs-ey*sn;vy=ex*sn+ey*cs;z=Math.sin(t)*.43;
      vel=speed*(.98+rand()*.047);flight*=1.08;size*=.83;
    }
    if(willow) {
      if(vy>.63)vy*=.67;
      size*=.82;
      vel*=.81+rand()*.35;
    }
    if(type==="palm") {
      const fan=7, arm=i%fan, theta=arm/fan*TAU-.29+jit-.04;
      const rr=.66+rand()*.45;
      vx=Math.cos(theta)*rr;vy=Math.sin(theta)*rr-.15;z=Math.sin(arm*3.1)*.34;
      size*=1.06;tone=1;
    }
    if(type==="comet") {
      const theta=-Math.PI*.50+(rand()-.5)*1.25;
      vx=Math.cos(theta);vy=Math.sin(theta);z*=.2;
      birth+=rand()*.27;size*=.80;
    }
    if(shape) {
      z=0;birth=rand()*.053;
      vel=speed*(.965+rand()*.065);size*=.71;
      if(type==="heart") {vx=Math.sin(a)**3;vy=-(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))/17+.12;}
      else {
        const f=uniform*10,j=Math.floor(f),p=f-j;
        const u=(j*TAU/10)-Math.PI/2,w=u+TAU/10;
        const a0=j%2?.43:1,a1=j%2?1:.43;
        vx=Math.cos(u)*a0*(1-p)+Math.cos(w)*a1*p;
        vy=Math.sin(u)*a0*(1-p)+Math.sin(w)*a1*p;
      }
    }
    if(type==="crackle"){
      if(i%4===0) {size*=1.40;birth*=1.25;}
      tone=i%3===0?1:0;
    }
    stars.push({vx:vx*vel,vy:vy*vel,z,birth,drag,gravity,trailTime,flight,size,tone,phase,sparkle,seed,hot,lift,cx,cy});
  }
  stars.sort((a,b)=>a.z-b.z);
  shellCache.set(e,{key,stars});
  return stars;
}
function rocket(e,k,x,y,scale,light,base) {
  const dir=(e.seed%17/16-.5)*38*scale, sy=Math.max(y+40,H*.76);
  const path=t=>{const p=clamp(t,0,1);return [x+dir*(1-p)+Math.sin(p*Math.PI)*dir*.19,sy+(y-sy)*(1-(1-p)**1.39)];};
  const h=path(k), m=path(k-.085), tail=path(k-.24);
  ctx.lineCap="round";
  function mark(a,b,w,c,alpha) {
    ctx.globalAlpha=alpha;ctx.strokeStyle=c;ctx.lineWidth=w;
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
  }
  mark(tail,h,4.1*scale,e.color,.13);
  mark(m,h,1.25*scale,"rgb("+mixRgb(base,[255,246,195],.67).join(",")+")",.92);
  lamp(light,h[0],h[1],16*scale,.74);
  lamp(lightSprite([255,248,213]),h[0],h[1],3.2*scale,.96);
  for(let i=1;i<=16;i++) {
    const f=i/17; if(k-f*.32<0)break;
    const pos=path(k-f*.32);
    pos[0]+=Math.sin(i*12.98+e.seed)*12*f*scale;
    pos[1]+=f*f*17*scale;
    lamp(light,pos[0],pos[1],(1.7+(i%3)*.51)*scale,.76*(1-f)**.62);
  }
}
function shell(e,age,x,y,scale,power) {
  const type=e.type, isShape=type==="heart"||type==="star";
  const base=rgb(e.color), launch=(type==="willow"?.72:isShape?.48:.61)+(e.seed%17)*.004;
  const hotLight=lightSprite([255,250,223]);
  const sparkColors=[base,mixRgb(base,[255,225,171],.64),[255,92,145],[138,83,255],[86,245,156],[86,186,255]];
  const tintCache=sparkColors.map(c=>({dot:lightSprite(c),light:"rgb("+c.join(",")+")",core:"rgb("+mixRgb(c,[255,254,233],.69).join(",")+")"}));
  if(age<launch){rocket(e,age/launch,x,y,scale,tintCache[0].dot,base);return;}
  const t=age-launch;
  if(t<.35) {
    const flash=Math.exp(-10*t)*Math.min(1,power*.80);
    lamp(tintCache[0].dot,x,y,(46+t*72)*scale,flash*.82);
    lamp(hotLight,x,y,(17+t*70)*scale,flash*.98);
    lamp(hotLight,x,y,7.3*scale,flash);
  }
  ctx.lineCap="round";ctx.lineJoin="round";
  for(const p of profile(type,e)) {
    const elapsed=t-p.birth;
    if(elapsed<0||elapsed>p.flight)continue;
    const f=elapsed/p.flight;
    const fade=(1-smooth(.33,1,f))*(.80+.20*Math.sin(p.phase+elapsed*(19+p.hot*21)));
    if(fade<.018)continue;
    const c=tintCache[p.tone], b=tintCache[0];
    const tween=(at)=>{const d=Math.max(0,at), m=1-Math.exp(-p.drag*d), perspective=1+p.z*m*.24; return [x+scale*(p.cx+p.vx*m*perspective + (p.seed-.5)*d*d*13),y+scale*(p.cy+p.vy*m*perspective+p.gravity*d*d*(.77+p.seed*.42))];};
    const h=tween(elapsed), j=tween(elapsed-p.trailTime*.37), k=tween(elapsed-p.trailTime);
    const thick=clamp(p.size*scale*(1+p.z*.23),.35,2.5);
    if(Math.hypot(h[0]-k[0],h[1]-k[1])>1.8) {
      ctx.strokeStyle=c.light;ctx.lineWidth=thick*2.9;
      ctx.globalAlpha=fade*(isShape?.15:.19);
      ctx.beginPath();ctx.moveTo(...k);ctx.quadraticCurveTo(...j,...h);ctx.stroke();
      ctx.strokeStyle=type==="mix"&&p.hot>.55?b.core:c.core;
      ctx.lineWidth=thick*(isShape?.67:.88);ctx.globalAlpha=fade*(.37+p.hot*.32);
      ctx.beginPath();ctx.moveTo(...j);ctx.lineTo(...h);ctx.stroke();
    }
    const hot=(.76+.24*Math.cos(p.phase+elapsed*28));
    lamp(c.dot,h[0],h[1],thick*(isShape?4.1:5.7),fade*.61);
    lamp(hotLight,h[0],h[1],thick*(1.55+p.hot),fade*hot);
    if(!isShape && p.sparkle>.57 && elapsed>.13) {
      const jolt=type==="crackle"?3.4:1.0;
      for(let m=1;m<=2;m++){
        const d=elapsed-p.trailTime*m*.31;if(d<=0)continue;
        const pt=tween(d), light=Math.sin(p.phase+m*51+elapsed*43)**4;
        const jx=Math.cos(p.seed*105.3+m*7)*d*10*jolt;
        const jy=Math.sin(p.seed*147.9-m*10)*d*8*jolt;
        lamp(light>.72?hotLight:c.dot,pt[0]+jx,pt[1]+jy,thick*(1.1+light*1.35),fade*light*.78);
      }
    }
    if(type==="crackle"&&elapsed>.58&&p.sparkle>.69){
      const pop=Math.max(0,Math.sin(elapsed*39+p.phase))**10;
      if(pop>.08) for(let m=0;m<4;m++){
        const a=p.phase+m*TAU/4, v=4+(1-pop)*14;
        lamp(hotLight,h[0]+Math.cos(a)*v,h[1]+Math.sin(a)*v,(1.8+pop*1.7)*scale,fade*pop);
      }
    }
  }
}

function glow(x,y,r,color,opacity) {
  const g = ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);
  g.addColorStop(1,"transparent");
  ctx.globalAlpha = opacity;
  ctx.fillStyle = g;
  ctx.fillRect(x-r,y-r,r*2,r*2);
}
function renderEffect(e,age) {
  if (age<0 || age>effectSpan(e)) return;
  const random = rng(e.seed);
  const x=e.x*W,y=e.y*H,scale=e.size/100, power=e.power/100;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = ctx.fillStyle = e.color;
  if (["snow","rain","bubble","fire","trail"].includes(e.type)) {
    for (let i=0;i<40*power;i++) {
      const spread = (random()-.5)*132*scale, speed = 18+random()*70, offset = random();
      const px=x+spread+Math.sin(age*3+i)*10, py=y+spread*.4+(age+offset)*speed*(e.type==="snow"||e.type==="rain"?1:-.6);
      ctx.globalAlpha = clamp(1-age/3.5,0,1)*(.27+offset*.55);
      ctx.beginPath();
      if (e.type==="rain") {
        ctx.moveTo(px,py);
        ctx.lineTo(px-6,py+18);
        ctx.stroke();
      } else {
        ctx.arc(px,py,(e.type==="bubble"?5+offset*8:1+offset*3)*scale,0,Math.PI*2);
        if (e.type==="bubble") ctx.stroke();
        else ctx.fill();
      }
    }
  } else if (e.type==="lightning") {
    ctx.beginPath();
    ctx.moveTo(x-35*scale,0);
    for (let i=1;i<=12;i++) ctx.lineTo(x+(random()-.5)*66*scale,y*i/12);
    ctx.globalAlpha=clamp(1-age*1.9,0,1)*Math.min(1,power);
    ctx.shadowColor=e.color;
    ctx.shadowBlur=18;
    ctx.lineWidth=3*scale;
    ctx.stroke();
  } else if (e.type==="crackleDense") {
    renderDenseCrackle(e,age,x,y,scale,power);
  } else if (e.type==="text") {
    renderLettering(e,age,x,y,scale,power);
  } else {
    shell(e,age,x,y,scale,power);
  }
  ctx.restore();
}

function paint(now) {
  if(recording?.state==="recording"&&recordingResources?.surface){
    const r=recordingResources;
    const frameIndex=Math.floor(clock*30+1e-4);
    if(frameIndex>r.lastFrame){drawVideoFrame(r,clock);r.lastFrame=frameIndex;}
    return;
  }
  background();
  if (cover) {
    for (const [index,age] of [[0,1.65],[1,1.50],[2,1.36],[7,1.58]]) renderEffect(demo[index],age);
  } else {
    for (const event of events) {
      if (!previews.some(p=>p.e===event)) renderEffect(event,clock-event.t);
    }
    for (const p of previews) renderEffect(p.e,(now-p.start)/1000);
  }
}
function sound(e) {
  if (muted || !audio || audio.state !== "running") return;
  const buffer=audio.createBuffer(1,Math.floor(audio.sampleRate*.52),audio.sampleRate);
  const samples=buffer.getChannelData(0);
  const random=rng(e.seed);
  let low=0;
  for (let i=0;i<samples.length;i++) {
    low=low*.89+(random()*2-1)*.11;
    samples[i]=low*Math.exp(-i/(audio.sampleRate*.115))*.58;
  }
  const source=audio.createBufferSource();
  source.buffer=buffer;
  source.connect(audio.destination);
  if (recordingResources?.audioDestination) source.connect(recordingResources.audioDestination);
  source.start();
}
function positionUI() {
  $("clock").value=timeLabel(clock);
  $("seek").value=clock;
  $("playhead").style.left=`${clock/timelineLength()*100}%`;
}
function playback(active) {
  playing=active;
  $("play").textContent=active?"❚❚ Pause":"▶ Lire";
  $("hint").hidden=active || !cover || Boolean(recording);
}
function seek(value) {
  playback(false);
  previews=[];
  cover=false;
  clock=clamp(Number(value),0,timelineLength());
  positionUI();
}
function start() {
  if (clock>=duration()) clock=0;
  if (cover) clock=0;
  cover=false;
  previews=[];
  playback(true);
  previous=performance.now();
  for (const event of events.filter(e=>e.t===0 && clock===0)) sound(event);
}
function tick(now) {
  if(exportingGif){previous=now;requestAnimationFrame(tick);return;}
  if (playing) {
    const old=clock;
    clock=Math.min(duration(),clock+Math.max(0,now-previous)/1000);
    for (const event of events) if (event.t>old && event.t<=clock && event.t<duration()) sound(event);
    positionUI();
    if (clock>=duration()) {
      playback(false);
      if (recording?.state==="recording") recording.stop();
    }
  }
  previous=now;
  for (const p of previews) {
    if (!p.played && now>=p.start) {sound(p.e); p.played=true;}
  }
  previews=previews.filter(p=>now-p.start<effectSpan(p.e)*1000);
  paint(now);
  requestAnimationFrame(tick);
}
function download(blob,name) {
  const url=URL.createObjectURL(blob), a=document.createElement("a");
  a.href=url; a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function setDecor(media,stream=null,photo=null) {
  if (decorStream!==stream) decorStream?.getTracks().forEach(track=>track.stop());
  decor=media; decorStream=stream; decorPhoto=photo;
}
function showPhoto(url,version) {
  const image=new Image();
  image.onload=()=>{if (version===decorVersion) {setDecor(image,null,url); transparent=false; help("Décor photo chargé.");}};
  image.onerror=()=>{if (version===decorVersion) help("Impossible de lire cette image.");};
  image.src=url;
}
function validEvent(e) {
  return e && Object.hasOwn(effects,e.type) && /^#[0-9a-f]{6}$/i.test(e.color)
    && typeof e.text==="string" && e.text.length<=24
    && (e.randomColor===undefined || typeof e.randomColor==="boolean")
    && (e.letterOffsets===undefined || (Array.isArray(e.letterOffsets) && e.letterOffsets.length<=3 && e.letterOffsets.every(v=>Number.isFinite(v)&&v>=-100&&v<=100)))
    && (e.letterHeights===undefined || (Array.isArray(e.letterHeights) && e.letterHeights.length<=72 && e.letterHeights.every(v=>Number.isFinite(v)&&v>=-48&&v<=48)))
    && (e.letterDuration===undefined || (Number.isFinite(e.letterDuration) && e.letterDuration>=minLetterDuration && e.letterDuration<=maxLetterDuration))
    && [["x",0,1],["y",0,1],["t",0,295],["size",40,160],["power",25,150],["delay",0,5],["seed",0,2147483647]]
      .every(([key,min,max])=>Number.isFinite(e[key]) && e[key]>=min && e[key]<=max);
}
function replaceEvents(items,showCover=false,newEnd=null) {
  seek(0);
  events=items.map(e=>({...e}));
  endTime=newEnd;
  cover=showCover;
  playback(false);
  select(null);
}

// GIF89a, 256 couleurs et compression LZW par image.
const gifRedBlue=Uint8Array.from({length:256},(_,i)=>Math.round(i*5/255));
const gifGreen=Uint8Array.from({length:256},(_,i)=>Math.round(i*6/255));
// A GIF can only store on/off transparency. Preserve the brightness of semi-transparent
// particles against the intended dark stage, rather than turning a faint halo into a solid disc.
const gifFadeRB=new Uint8Array(65536),gifFadeG=new Uint8Array(65536);
for(let a=0;a<256;a++)for(let v=0;v<256;v++){
  const key=(a<<8)|v;
  gifFadeRB[key]=Math.round(v*a*5/65025);
  gifFadeG[key]=Math.round(v*a*6/65025);
}
function gifPixelIndex(px,i,hasAlpha){
  if(!hasAlpha)return 1+gifRedBlue[px[i]]*42+gifGreen[px[i+1]]*6+gifRedBlue[px[i+2]];
  const a=px[i+3];
  if(a<33)return 0;
  const key=a<<8;
  const color=gifFadeRB[key|px[i]]*42+gifFadeG[key|px[i+1]]*6+gifFadeRB[key|px[i+2]];
  return color?1+color:0;
}
function gifWriter(width,height,hasAlpha) {
  const cache=new Uint8Array(32768), pieces=[];
  let used=0;
  function flush() {if(used){pieces.push(cache.slice(0,used));used=0;}}
  function byte(n) {cache[used++]=n;if(used===cache.length)flush();}
  function word(n) {byte(n);byte(n>>8);}
  function bytes(...values) {for(const n of values)byte(n);}
  function ascii(str) {for(const char of str)byte(char.charCodeAt(0));}
  ascii("GIF89a");word(width);word(height);bytes(247,0,0,0,0,0);
  for(let r=0;r<6;r++)for(let g=0;g<7;g++)for(let b=0;b<6;b++)bytes(r*51,Math.round(g*42.5),b*51);
  bytes(0,0,0,0,0,0,0,0,0,33,255,11);ascii("NETSCAPE2.0");bytes(3,1,0,0,0);
  const links=new Uint16Array(4096*256), touched=new Uint32Array(4096-258);
  const block=new Uint8Array(255);
  function frame(px,delay) {
    bytes(33,249,4,hasAlpha?9:4);word(delay);bytes(0,0,44);
    word(0);word(0);word(width);word(height);bytes(0,8);
    let usedLinks=0, codeWidth=9, next=258, bits=0, bitCount=0, blockLength=0, current=-1;
    function flushBlock() {
      if(!blockLength)return;
      byte(blockLength);
      for(let j=0;j<blockLength;j++)byte(block[j]);
      blockLength=0;
    }
    function push(n) {block[blockLength++]=n;if(blockLength===255)flushBlock();}
    function emit(n) {
      bits|=n<<bitCount;bitCount+=codeWidth;
      while(bitCount>=8){push(bits&255);bits>>>=8;bitCount-=8;}
    }
    function clearLinks() {while(usedLinks)links[touched[--usedLinks]]=0;}
    emit(256);
    for(let i=0;i<px.length;i+=4) {
      const index=gifPixelIndex(px,i,hasAlpha);
      if(current<0){current=index;continue;}
      const key=(current<<8)|index, code=links[key];
      if(code){current=code;continue;}
      emit(current);
      if(next===4096){
        emit(256);clearLinks();codeWidth=9;next=258;
      }else{
        links[key]=next++;touched[usedLinks++]=key;
        if(next>(1<<codeWidth))codeWidth++;
      }
      current=index;
    }
    if(current>=0){emit(current);if(next===(1<<codeWidth)&&codeWidth<12)codeWidth++;}
    emit(257);
    if(bitCount)push(bits&255);
    flushBlock();byte(0);clearLinks();
  }
  return {frame,finish(){byte(59);flush();return new Blob(pieces,{type:"image/gif"});}};
}

async function exportGif(requestedWidth=1024) {
  if(exportingGif || recording)return;
  if(!events.length){help("Ajoutez un effet avant d’exporter le GIF.");return;}
  const width=[480,1024,2048].includes(requestedWidth)?requestedWidth:1024;
  const height=Math.round(width*H/W), fps=16, span=Math.min(30,duration());
  const frameCount=Math.ceil(span*fps-1e-8), hasAlpha=transparent;
  const oldClock=clock,oldCover=cover,oldPlaying=playing,liveContext=ctx;
  exportingGif=true;playback(false);previews=[];
  const containers=document.querySelectorAll("header, main");
  containers.forEach(el=>el.inert=true);
  try{
    const target=document.createElement("canvas");
    target.width=width;target.height=height;
    const frame=target.getContext("2d",{willReadFrequently:true});
    const writer=gifWriter(width,height,hasAlpha);
    frame.setTransform(width/W,0,0,height/H,0,0);
    for(let i=0;i<frameCount;i++){
      if(i%2===0){
        help("Export GIF "+width+" × "+height+"… "+Math.round(i/frameCount*100)+" %");
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      // Redessiner les particules à la résolution de sortie, sans agrandir l’aperçu.
      ctx=frame;
      try{
        background();
        for(const effect of events)renderEffect(effect,i/fps-effect.t);
      }finally{ctx=liveContext;}
      writer.frame(frame.getImageData(0,0,width,height).data,Math.round(Math.min(span,(i+1)/fps)*100)-Math.round(i*100/fps));
    }
    download(writer.finish(),"eclat-spectacle-"+width+"x"+height+".gif");
    help("GIF "+width+" × "+height+" exporté"+(hasAlpha?" sur fond transparent":"")+(duration()>30?" (premières 30 secondes).":"."));
  }catch(error){console.error(error);help("L’export GIF a échoué.");}
  finally{
    ctx=liveContext;
    containers.forEach(el=>el.inert=false);exportingGif=false;clock=oldClock;cover=oldCover;
    previous=performance.now();playback(oldPlaying);positionUI();paint(previous);
  }
}

function drawVideoFrame(resources,time) {
  const {surface,context,blackMatte}=resources, live=ctx;
  ctx=context;
  try {
    if(blackMatte){
      ctx.fillStyle="#000";
      ctx.fillRect(0,0,W,H);
    }else background();
    for(const effect of events)renderEffect(effect,time-effect.t);
  }finally{ctx=live;}
  canvas.classList.remove("transparent-preview");
  live.clearRect(0,0,W,H);
  live.drawImage(surface,0,0,W,H);
}

function record(requestedWidth=1920,requestedFormat="mp4") {
  if (recording||exportingGif)return;
  if (!canvas.captureStream || !window.MediaRecorder) {help("L’export vidéo est indisponible dans ce navigateur."); return;}
  if (!events.length) {help("Ajoutez un effet avant d’exporter la vidéo."); return;}
  const width=requestedWidth===960?960:1920, height=Math.round(width*H/W/2)*2;
  const settings={videoBitsPerSecond:width===960?10000000:32000000};
  let stream, audioDestination;
  try {
    const surface=document.createElement("canvas");
    surface.width=width;surface.height=height;
    const context=surface.getContext("2d",{alpha:false});
    context.setTransform(width/W,0,0,height/H,0,0);
    const resources={surface,context,blackMatte:transparent,lastFrame:-1};
    stream=surface.captureStream(30);
    if (!muted && audio) {
      audioDestination=audio.createMediaStreamDestination();
      for (const track of audioDestination.stream.getAudioTracks()) stream.addTrack(track);
      resources.audioDestination=audioDestination;
    }
    const format=requestedFormat==="webm"?"webm":"mp4";
    const hasAudio=stream.getAudioTracks().length>0;
    const formats=format==="mp4"?
      [hasAudio?"video/mp4;codecs=avc1,mp4a.40.2":"video/mp4;codecs=avc1","video/mp4"]:
      ["video/webm;codecs=vp9","video/webm"];
    let recorder;
    for(const mimeType of formats){
      if(!MediaRecorder.isTypeSupported(mimeType))continue;
      try{recorder=new MediaRecorder(stream,{...settings,mimeType});break;}catch{}
    }
    if(!recorder){
      stream.getTracks().forEach(track=>track.stop());
      help(format==="mp4"?"Ce navigateur ne peut pas encoder en MP4. Essaie dans Edge ou Chrome.":"Ce navigateur ne peut pas encoder en WebM.");
      return;
    }
    const chunks=[];
    let failed=false;
    recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
    recorder.onerror=()=>{failed=true;help("L’enregistrement vidéo a échoué.");};
    recorder.onstop=()=>{
      stream.getTracks().forEach(track=>track.stop());
      recording=null;recordingResources=null;
      document.querySelectorAll(".library,.inspector,.timeline").forEach(panel=>panel.inert=false);
      for(const button of [$("open"),$("clear"),$("undo"),$("demo"),$("play"),$("stop"),$("seek"),$("background")])button.disabled=false;
      $("export").textContent="↓ Exporter";
      playback(false);
      updateTimeline();
      paint(performance.now());
      if(!failed&&chunks.length){
        const type=recorder.mimeType||chunks[0].type||"video/"+format;
        download(new Blob(chunks,{type}),"eclat-spectacle-"+width+"x"+height+"."+(type.includes("mp4")?"mp4":"webm"));
        help("Vidéo "+width+" × "+height+" exportée.");
      }
    };
    seek(0);
    drawVideoFrame(resources,0);
    recorder.start(250);
    recording=recorder;
    recordingResources=resources;
    document.querySelectorAll(".library,.inspector,.timeline").forEach(panel=>panel.inert=true);
    for(const button of [$("open"),$("clear"),$("undo"),$("demo"),$("play"),$("stop"),$("seek"),$("background")])button.disabled=true;
    $("export").textContent="■ Terminer la vidéo";
    help("Export vidéo "+width+" × "+height+" en cours…");
    start();
  } catch(error) {
    stream?.getTracks().forEach(track=>track.stop());
    console.error(error);
    help("Impossible de démarrer l’enregistrement.");
  }
}
$("open").onclick=()=>$("project-file").click();
$("project-file").onchange=async event=>{
  const [file]=event.target.files;
  event.target.value="";
  if (!file) return;
  try {
    if (file.size>28_000_000) throw new Error();
    const project=JSON.parse(await file.text());
    if (project.version!==1 || !Array.isArray(project.events) || project.events.length>350 || !project.events.every(validEvent)) throw new Error();
    undoStack=[];
    const savedEnd=project.endTime;
    if(savedEnd!=null && (!Number.isFinite(savedEnd)||savedEnd<.1||savedEnd>maxEndTime))throw new Error();
    replaceEvents(project.events,false,savedEnd==null?null:Math.round(savedEnd*10)/10);
    const version=++decorVersion;
    setDecor(null);
    transparent=project.transparent===true;nightBackdrop=project.nightBackdrop===true;
    if (typeof project.photo==="string" && /^data:image\/(png|jpeg|webp|gif|avif|bmp);base64,/i.test(project.photo)) showPhoto(project.photo,version);
    const options=[...$("filter").options].map(option=>option.value);
    $("filter").value=options.includes(project.filter)?project.filter:"none";
    help("Projet ouvert.");
  } catch {help("Ce fichier projet est invalide ou incompatible.");}
};
$("save").onclick=()=>{
  download(new Blob([JSON.stringify({version:1,events,endTime,photo:decorPhoto,transparent,nightBackdrop,filter:$("filter").value},null,2)],{type:"application/json"}),"eclat-projet.json");
  help("Projet enregistré.");
};
$("background").onclick=()=>{$("decor-dialog").returnValue=""; $("decor-dialog").showModal();};
$("decor-dialog").onclose=async event=>{
  const value=event.target.returnValue;
  if (value==="sky"||value==="transparent") {decorVersion++;setDecor(null);transparent=value==="transparent";help(transparent?"Fond transparent activé pour les exports.":"Décor lac de nuit activé.");}
  if (value==="photo") $("image-file").click();
  if (value!=="camera") return;
  const version=++decorVersion;
  let stream;
  try {
    if (!navigator.mediaDevices?.getUserMedia) {help("La webcam nécessite une page HTTPS ou localhost."); return;}
    stream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
    const video=document.createElement("video");
    video.muted=true; video.playsInline=true; video.srcObject=stream;
    await video.play();
    if (version===decorVersion) {setDecor(video,stream); transparent=false; help("Webcam activée.");}
    else stream.getTracks().forEach(track=>track.stop());
  } catch {stream?.getTracks().forEach(track=>track.stop()); if (version===decorVersion) help("Webcam indisponible. Vérifiez l’autorisation dans votre navigateur.");}
};
$("image-file").onchange=event=>{
  const [file]=event.target.files;
  event.target.value="";
  if (!file) return;
  if (file.size>18_000_000 || !/^image\/(png|jpeg|webp|gif|avif|bmp)$/i.test(file.type)) {
    help("Choisissez une image PNG, JPEG, WebP, GIF, AVIF ou BMP de moins de 18 Mo."); return;
  }
  const version=++decorVersion, reader=new FileReader();
  reader.onload=()=>showPhoto(reader.result,version);
  reader.onerror=()=>help("Impossible de lire cette image.");
  reader.readAsDataURL(file);
};
$("focus").onclick=async ()=>{
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.querySelector(".stage").requestFullscreen();
  } catch {help("Le plein écran est indisponible.");}
};
$("export").onclick=()=>{
  if (recording?.state==="recording") {recording.stop(); return;}
  $("export-dialog").returnValue="";
  $("export-dialog").showModal();
};
$("export-dialog").onclose=event=>{
  if (event.target.returnValue==="video") record(Number($("video-resolution").value),$("video-format").value);
  if (event.target.returnValue==="gif") exportGif(Number($("gif-resolution").value));
  if (event.target.returnValue==="png") canvas.toBlob(blob=>{
    if (blob) {download(blob,"eclat-scene.png"); help("Image exportée.");}
  });
};
$("sound").onclick=async ()=>{
  if (!muted) muted=true;
  else {
    try {audio ||= new AudioContext(); await audio.resume(); muted=false;}
    catch {help("Son indisponible dans ce navigateur."); return;}
  }
  $("sound").textContent=muted?"Son coupé":"Son actif";
  $("sound").setAttribute("aria-pressed",String(!muted));
};
$("text-tool").onclick=()=>{
  if (recording) return;
  next={...next,type:"text",color:effects.text[2]};
  category="Formes";
  select(null);
  $("message").focus();
  $("message").select();
  help("Écrivez votre message, puis cliquez dans le ciel pour le faire apparaître.");
};
$("demo").onclick=()=>{snapshot(); replaceEvents(demo,true); help("Démo chargée. Lancez la lecture pour la découvrir.");};
$("play").onclick=()=>{if (playing) playback(false); else start();};
$("stop").onclick=()=>seek(0);
$("seek").oninput=event=>seek(event.target.value);
$("track").onclick=event=>{
  if (recording || event.target.closest("button")) return;
  const r=$("track").getBoundingClientRect();
  seek((event.clientX-r.left)/r.width*timelineLength());
};
$("undo").onclick=()=>{
  if (!undoStack.length) return;
  const prev=undoStack.pop();
  replaceEvents(prev.events,prev.cover,prev.endTime);
};
$("clear").onclick=()=>{snapshot(); replaceEvents([]); help("Chronologie vidée. Vous pouvez annuler.");};
$("remove").onclick=()=>{
  if (!selected || recording) return;
  snapshot();
  previews=previews.filter(p=>p.e!==selected);
  events=events.filter(e=>e!==selected);
  select(null);
};
$("unselect").onclick=()=>select(null);
$("random-color").onchange=()=>{
  const e=current(), checkbox=$("random-color");
  if(recording||exportingGif){checkbox.checked=e.randomColor===true;return;}
  if(selected)snapshot();
  if(checkbox.checked){
    e.randomColor=true;
    if(selected)e.color=rollColor(e.color);
    if(e.type==="text")e.letterMode="single";
  }else delete e.randomColor;
  updateControls();
  updateTimeline();
};
for (const key of ["size","power","delay"]) {
  let before=null;
  $(key).oninput=event=>{
    const e=current();
    if (recording) {event.target.value=e[key]; return;}
    if (!before) before={...e};
    e[key]=Number(event.target.value);
    $(key+"-value").textContent=fmt(e[key])+(key==="delay"?" s":" %");
  };
  $(key).onchange=()=>{
    if (selected && before) {
      const change={...selected};
      Object.assign(selected,before);
      snapshot();
      Object.assign(selected,change);
      if (key==="delay") selected.t=clamp(Math.round((selected.t+change.delay-before.delay)*10)/10,0,295);
      updateControls();
      updateTimeline();
    }
    before=null;
  };
}
$("message").onchange=event=>{
  if (recording) return;
  if (selected) snapshot();
  current().text=event.target.value;
  updateTimeline();
};
document.addEventListener("keydown",event=>{
  if (exportingGif || recording || document.querySelector("dialog[open]") || event.target.closest("input,textarea,select,button,a") || event.repeat) return;
  if (event.code==="Space") {event.preventDefault(); $("play").click();}
});
select(null);
positionUI();
paint(performance.now());
requestAnimationFrame(tick);
if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("./sw.js").catch(()=>{});



