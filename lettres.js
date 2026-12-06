
"use strict";
/* Each character is an independent rocket and flat letter-shaped burst. */
const phrasePalette=["#ecf94c","#f13a38","#fff16b","#6fffea","#45e6d9","#ffbd59","#fff7dc","#8572ff","#fa4146","#ff9527"];
const typeCanvas=document.createElement("canvas");
typeCanvas.width=144;typeCanvas.height=138;
const typeInk=typeCanvas.getContext("2d",{willReadFrequently:true});
const letterMasks=new Map(), phraseCache=new WeakMap();
const typeFont="500 89px 'Segoe UI', sans-serif";
function letterMask(char){
 if(letterMasks.has(char))return letterMasks.get(char);
 typeInk.clearRect(0,0,144,138);typeInk.font=typeFont;
 typeInk.textBaseline="alphabetic";typeInk.textAlign="center";typeInk.fillStyle="#fff";typeInk.fillText(char,72,99);
 const m=typeInk.measureText(char), data=typeInk.getImageData(0,0,144,138).data, points=[];
 for(let y=10;y<127;y+=3)for(let x=14;x<131;x+=3){
   if(data[(y*144+x)*4+3]>138)points.push([x-72,y-66]);
 }
 const pack={points,advance:Math.max(33,m.width)+21};
 if(letterMasks.size>=160)letterMasks.delete(letterMasks.keys().next().value);
 letterMasks.set(char,pack);return pack;
}
function phraseRows(value){
 return String(value||"").normalize("NFC").toLocaleUpperCase("fr-FR").replace(/\r/g,"").trim().split("\n").slice(0,3)
    .map(row=>Array.from(row.trim()));
}
function phraseGeometry(e){
 const key=String(e.text)+"|"+e.seed+"|"+e.power+"|"+(e.letterOffsets??[]).join(",");
 const old=phraseCache.get(e);if(old?.key===key)return old;
 const rows=phraseRows(e.text), glyphs=[];
 const rand=rng(e.seed^0x2f22c07f), odds=clamp(.65+e.power/218,0,1.34);
 let widest=1, letter=0;
 for(let row=0;row<rows.length;row++){
  let width=0;const line=[];
  for(const char of rows[row]){
   if(/\s/u.test(char)){width+=44;continue;}
   const m=letterMask(char),i=letter++;
   line.push({m,i,x:width+m.advance/2,y:(row-(rows.length-1)*.5)*113});
   width+=m.advance;
  }
  const offset=rows.length>1?(e.letterOffsets?.[row]??0)*2.65:0;
  widest=Math.max(widest,width+Math.abs(offset)*2);
  for(const g of line){
   const points=[];
   for(const [x,y] of g.m.points){
    if(rand()>odds)continue;
    const px=x+(rand()-.5)*2.1, py=y+(rand()-.5)*2.1, delay=rand()*.082, life=1.03+rand()*.64;
    const lean=rand()*2-1,w=rand(),phase=rand()*TAU,count=odds>1.10&&rand()>.79?2:1;
    for(let i=0;i<count;i++)points.push({x:px+(i?2*rand()-1:0),y:py,delay,life,lean,w,phase,s:rand()});
   }
   glyphs.push({i:g.i,x:g.x-width*.5+offset,y:g.y,points,launch:rand()*.09+g.i*.022,flight:.72+rand()*.15,sway:(rand()-.5)*12});
  }
 }
 const result={key,glyphs,width:widest,height:Math.max(1,rows.length)*113};
 phraseCache.set(e,result);return result;
}
const isColor=v=>typeof v==="string"&&/^#[a-f0-9]{6}$/i.test(v);
function phraseColor(e,i){
 const v=e.letterColors?.[i];
 if(e.letterMode==="single")return e.color;
 return isColor(v)?v:phrasePalette[i%phrasePalette.length];
}
renderLettering=function(e,age,x,y,scale,power){
 const p=phraseGeometry(e);if(!p.glyphs.length)return;
 const rowEdge=(p.height-113)*.5;
 let above=0, below=0;
 for(const g of p.glyphs){
  const y=g.y+(e.letterHeights?.[g.i]??0);
  above=Math.max(above,-y-rowEdge);below=Math.max(below,y-rowEdge);
 }
 const q=Math.min(scale*1.03,W*.80/p.width,H*.62/(p.height+above+below));
 const center=clamp(x,p.width*q*.54+8,W-p.width*q*.54-8);
 const baseline=clamp(y,(p.height*.53+above)*q+8,H-(p.height*.55+below)*q-13);
 const white=lightSprite([255,251,222]), gold=lightSprite([255,209,111]);
 ctx.lineCap="round";
 for(const g of p.glyphs){
  const c=rgb(phraseColor(e,g.i)), glowStar=lightSprite(c), warm=mixRgb(c,[255,224,146],.24);
  const fuel=lightSprite(warm), hue="rgb("+warm.join(",")+")";
  const cx=center+g.x*q,cy=baseline+(g.y+(e.letterHeights?.[g.i]??0))*q;
  const time=age-g.launch;if(time<0)continue;
  if(time<g.flight){
    const t=time/g.flight, fall=(100+g.y*.16)*q;
    const at=k=>{const s=clamp(k,0,1);return [cx+g.sway*q*(1-s),cy+fall*(1-s)**1.25];};
    const h=at(t), k=at(t-.13);
    ctx.strokeStyle="#ffe2a1";ctx.lineWidth=Math.max(.56,1.08*q);ctx.globalAlpha=.55;
    ctx.beginPath();ctx.moveTo(...k);ctx.lineTo(...h);ctx.stroke();
    lamp(gold,h[0],h[1],(8+t*4)*Math.max(.5,q),.67);
    lamp(white,h[0],h[1],2.65*Math.max(.5,q),.95);
    continue;
  }
  const elapsed=time-g.flight;
  // Garder le décollage et la formation des lettres rapides ; régler seulement leur persistance.
  const formation=.24, maxParticleAge=1.752;
  const particleAge=elapsed<=formation?elapsed:
    formation+(elapsed-formation)*(maxParticleAge-formation)/(letterDuration(e)-formation);
  if(elapsed<.22){
    const flare=Math.exp(-21*elapsed)*Math.min(1,power);
    lamp(glowStar,cx,cy,57*Math.max(.45,q),flare*.74);
    lamp(white,cx,cy,21*Math.max(.45,q),flare*.88);
  }
  for(const v of g.points){
    const t=particleAge-v.delay;if(t<0||t>v.life)continue;
    const spread=1-Math.exp(-11.5*t);
    const tail=Math.max(0,t-.021),back=1-Math.exp(-11.5*tail);
    const loosen=Math.max(0,t-.72), fall=(v.s*11+8)*loosen**1.7;
    const posX=cx+(v.x*(spread+.053*t)+v.lean*loosen*8)*q,posY=cy+(v.y*(spread+.053*t)+fall)*q;
    const f=(1-smooth(v.life*.55,v.life,t))*(.71+.29*Math.sin(elapsed*(31+v.s*20)+v.phase));
    const radius=(.68+v.w*1.02)*Math.max(q,.45);
    if(t<.42||v.w>.6){
     ctx.globalAlpha=f*(.39+v.w*.30);ctx.strokeStyle=hue;ctx.lineWidth=radius*.53;
     ctx.beginPath();ctx.moveTo(cx+v.x*back*q,cy+(v.y*back+fall-1.6)*q);ctx.lineTo(posX,posY);ctx.stroke();
    }
    lamp(glowStar,posX,posY,radius*3.1,f*.75);
    lamp(fuel,posX,posY,radius*(.95+v.w*.44),f);
    if(v.w>.62)lamp(white,posX,posY,radius*.63,f*(.50+.33*v.s));
  }
 }
};
const phrasePanel=$("phrase-settings"), modeSelect=$("phrase-mode"), swatches=$("phrase-colors");
const basicTextControls=updateControls;
function renderSwatches(){
 const e=current();phrasePanel.hidden=e.type!=="text";
 if(phrasePanel.hidden)return;
 modeSelect.value=e.letterMode==="single"?"single":"multi";
 const rows=phraseRows($("message").value);
 const count=rows.flat().filter(c=>!/\s/u.test(c)).length;
 swatches.replaceChildren();swatches.hidden=count===0;
 let index=0;
 for(const row of rows){
  const strip=document.createElement("div");strip.className="letter-strip";
  for(const char of row){
   if(/\s/u.test(char))continue;
   const i=index++;
   const tile=document.createElement("div"), label=document.createElement("label");
   const box=document.createElement("input"), caption=document.createElement("span");
   const badge=document.createElement("output");
   tile.className="letter-tile";label.className="letter-chip";
   box.type="color";box.value=phraseColor(e,i);
   box.setAttribute("aria-label","Couleur : lettre "+(i+1)+" ("+char+")");
   label.title="Cliquer pour choisir la couleur";
   caption.textContent=char;caption.style.color=box.value;label.append(box,caption);
   const adjust=(symbol,delta,verb)=>{
    const arrow=document.createElement("button");
    arrow.type="button";arrow.textContent=symbol;arrow.className="letter-arrow";
    arrow.title=verb+" la lettre "+char;
    arrow.setAttribute("aria-label",verb+" : lettre "+(i+1)+" ("+char+")");
    arrow.onclick=()=>{
     if(recording||exportingGif||current()!==e)return;
     const prior=e.letterHeights?.[i]??0, value=clamp(prior+delta,-48,48);
     if(value===prior)return;
     if(selected)snapshot();
     e.letterHeights=Array.from({length:count},(_,j)=>j===i?value:e.letterHeights?.[j]??0);
     syncHeight();updateTimeline();
    };
    return arrow;
   };
   const up=adjust("↑",-8,"Monter"),down=adjust("↓",8,"Descendre");
   function syncHeight(){
    const n=e.letterHeights?.[i]??0;
    badge.textContent=n<0?"+"+(-n):n>0?"−"+n:"0";
    badge.setAttribute("aria-label",n<0?"Au-dessus de "+(-n):n>0?"En dessous de "+n:"Hauteur initiale");
    up.disabled=n<=-48;down.disabled=n>=48;
   }
   badge.className="letter-height";
   syncHeight();tile.append(up,label,down,badge);strip.append(tile);
   box.addEventListener("change",()=>{
    if(recording||exportingGif||current()!==e||!isColor(box.value))return;
    if(selected)snapshot();
    if(e.letterMode==="single"){
     e.letterColors=Object.fromEntries(Array.from({length:count},(_,j)=>[j,e.color]));
     e.letterMode="multi";delete e.randomColor;
     modeSelect.value="multi";$("random-color").checked=false;
    }
    e.letterColors={...e.letterColors,[i]:box.value};
    caption.style.color=box.value;
   });
  }
  if(strip.children.length)swatches.append(strip);
 }
}
const phraseOffsets=[0,1,2].map(i=>$("phrase-offset-"+i));
let offsetGesture=null;
function syncPhraseOffsets(){
 const e=current(), count=phraseRows($("message").value).length;
 $("phrase-layout").hidden=e.type!=="text"||count<2;
 phraseOffsets.forEach((slider,i)=>{
  const n=e.letterOffsets?.[i]??0;
  $("phrase-line-"+i).hidden=i>=count;
  slider.value=n;
  $("phrase-offset-value-"+i).textContent=n===0?"Centrée":(n<0?"← ":"→ ")+Math.abs(n)+" %";
 });
}
function applyPhraseOffsets(values){
 const e=current();
 if(e.type!=="text"||recording||exportingGif)return;
 if(selected)snapshot();
 e.letterOffsets=values;
 syncPhraseOffsets();updateTimeline();
}
$("phrase-stairs").onclick=()=>{
 const count=phraseRows($("message").value).length;
 applyPhraseOffsets(count===3?[-35,0,35]:[-24,24]);
};
$("phrase-center").onclick=()=>applyPhraseOffsets([]);
phraseOffsets.forEach((slider,i)=>{
 slider.oninput=()=>{
  const e=current();
  if(e.type!=="text"||recording||exportingGif){syncPhraseOffsets();return;}
  if(offsetGesture?.e!==e||offsetGesture.slider!==slider){
   if(selected)snapshot();
   offsetGesture={e,slider};
  }
  const values=Array.from({length:3},(_,j)=>j===i?Number(slider.value):e.letterOffsets?.[j]??0);
  e.letterOffsets=values;
  syncPhraseOffsets();updateTimeline();
 };
 slider.onchange=slider.onblur=()=>{offsetGesture=null;};
});
const durationSlider=$("letter-duration"), durationOutput=$("letter-duration-value");
function syncLetterDuration(){
 const seconds=letterDuration(current());
 durationSlider.value=seconds;
 durationOutput.textContent=fmt(seconds)+" s";
 durationSlider.setAttribute("aria-valuetext",fmt(seconds)+" secondes");
}
let durationGesture=null;
durationSlider.oninput=()=>{
 const e=current(), seconds=Number(durationSlider.value);
 if(recording||exportingGif||e.type!=="text"){syncLetterDuration();return;}
 if(seconds===letterDuration(e))return;
 if(durationGesture!==e){
  durationGesture=e;
  if(selected)snapshot();
 }
 e.letterDuration=seconds;
 syncLetterDuration();
 updateTimeline();
};
durationSlider.onchange=durationSlider.onblur=()=>{durationGesture=null;};
updateControls=function(){
 if(durationGesture!==current())durationGesture=null;
 if(offsetGesture?.e!==current())offsetGesture=null;
 basicTextControls();renderSwatches();syncLetterDuration();syncPhraseOffsets();
};
modeSelect.onchange=()=>{
 if(recording||exportingGif)return;
 if(selected)snapshot();
 current().letterMode=modeSelect.value;
 if(modeSelect.value==="multi")delete current().randomColor;
 updateControls();
};
$("message").addEventListener("input",()=>{renderSwatches();syncPhraseOffsets();});
$("message").addEventListener("change",renderSwatches);
const basicSetColor=setColor;
setColor=function(color){
 const e=current();
 if(e.type==="text"&&e.letterMode!=="single"){
  if(selected)snapshot();e.color=color;e.letterMode="single";delete e.randomColor;updateControls();updateTimeline();
 }else basicSetColor(color);
};
const demoPhrase={...defaults("text"),text:"FELIZ\nNATAL",color:"#fbe677",letterMode:"multi",x:.50,y:.46,t:0,size:146,power:126,seed:1971};
$("phrase-demo").onclick=()=>{
 if(recording||exportingGif)return;
 snapshot();decorVersion++;setDecor(null);transparent=false;nightBackdrop=true;
 replaceEvents([demoPhrase]);select(events[0]);help("Phrase de démonstration : appuyez sur Lire. Modifiez le texte ou la couleur de chaque lettre.");
};
updateControls();
