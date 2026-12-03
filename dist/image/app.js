import {Models,normalizeDrawing} from './inference.js';
import {calculatePower,hasIntegerSolution,mnistPowers} from './power.js';

const $=s=>document.querySelector(s);
const models=new Models();
let ready=false,busy=false,revision=0,lastCalculation=null;
let recognitionQueue=Promise.resolve();
const states=[];
const output=$('#proposed-output');
const powerInput=$('#power'),powerOptions=$('#power-options');
for(const power of mnistPowers()){
  powerOptions.add(new Option(String(power),String(power)));
}

function pixels(canvas,data){
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(28,28);
  for(let i=0;i<784;i++){
    const v=data?Math.round(Math.max(0,Math.min(1,data[i]))*255):0;
    img.data[i*4]=img.data[i*4+1]=img.data[i*4+2]=v;img.data[i*4+3]=255;
  }
  ctx.putImageData(img,0,0);
}
function status(message='',error=false){
  $('#status').textContent=message;$('#status').hidden=!message;
  $('#status').classList.toggle('error',error);
}
function changed(){
  revision++;pixels(output,null);$('#relation-summary').textContent='';
  $('#integer-note').hidden=true;$('#domain-note').hidden=true;status();
}
function reset(state){
  clearTimeout(state.timer);state.version++;
  const ctx=state.canvas.getContext('2d');ctx.fillStyle='black';ctx.fillRect(0,0,280,280);
  state.input=null;state.recognized.textContent='—';changed();
}
function recognize(state){
  const version=state.version,input=normalizeDrawing(state.canvas);
  state.input=input;
  if(!input){state.recognized.textContent='—';return;}
  if(!ready)return;
  recognitionQueue=recognitionQueue.catch(()=>{}).then(async()=>{
    if(version!==state.version||busy)return;
    try{
      const [prediction]=await models.classify(input);
      if(version===state.version)state.recognized.textContent=String(prediction.digit);
    }catch{if(version===state.version)state.recognized.textContent='—';}
  });
}
function scheduleRecognition(state,delay=120){
  clearTimeout(state.timer);state.timer=setTimeout(()=>recognize(state),delay);
}
document.querySelectorAll('.digit-card').forEach(card=>{
  const state={canvas:card.querySelector('.drawing'),recognized:card.querySelector('.recognized-digit'),version:0,timer:null};states.push(state);reset(state);
  card.querySelector('.clear').addEventListener('click',()=>{if(!busy)reset(state);});
  let drawing=false,last=null;
  const position=e=>{
    const r=state.canvas.getBoundingClientRect();
    return {x:(e.clientX-r.left)*280/r.width,y:(e.clientY-r.top)*280/r.height};
  };
  function stroke(point){
    const ctx=state.canvas.getContext('2d');ctx.strokeStyle='white';ctx.fillStyle='white';
    ctx.lineWidth=19;ctx.lineCap='round';ctx.lineJoin='round';
    if(last){ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(point.x,point.y);ctx.stroke();}
    else{ctx.beginPath();ctx.arc(point.x,point.y,9.5,0,Math.PI*2);ctx.fill();}
    last=point;
  }
  state.canvas.addEventListener('pointerdown',e=>{
    if(busy||drawing)return;
    e.preventDefault();state.canvas.setPointerCapture(e.pointerId);
    state.version++;state.input=null;state.recognized.textContent='…';changed();drawing=true;last=null;stroke(position(e));scheduleRecognition(state);
  });
  state.canvas.addEventListener('pointermove',e=>{if(drawing){state.version++;stroke(position(e));scheduleRecognition(state);}});
  function finish(){
    if(!drawing)return;drawing=false;last=null;state.input=normalizeDrawing(state.canvas);scheduleRecognition(state,0);
  }
  state.canvas.addEventListener('pointerup',finish);
  state.canvas.addEventListener('pointercancel',finish);
});
$('#clear-all').addEventListener('click',()=>{if(!busy)states.forEach(reset);});
function setPower(value){
  powerInput.value=String(value);
  powerOptions.value=powerInput.value;
  if(powerOptions.selectedIndex===-1)powerOptions.selectedIndex=0;
  changed();
}
powerInput.addEventListener('input',()=>{
  powerOptions.selectedIndex=0;
  changed();
});
powerOptions.addEventListener('change',()=>setPower(powerOptions.value));

async function solve(){
  if(!ready||busy)return;
  const runRevision=revision;
  try{
    if(states.some(s=>!s.input))throw new Error('Write three digits.');
    const raw=powerInput.value.trim(),power=Number(raw);
    const decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
    if(!decimal.test(raw)||!Number.isFinite(power)||Math.abs(power)>20)throw new Error('Enter a power between −20 and 20.');
    busy=true;$('#solve').disabled=true;$('#solve').textContent='Solving…';status();
    const inputs=new Float32Array(2352);states.forEach((s,i)=>inputs.set(s.input,i*784));
    const guesses=await models.classify(inputs),labels=guesses.map(g=>g.digit);
    const result=await models.solve(inputs,labels,power);
    if(revision!==runRevision){status('Inputs changed. Select Solve again.');return;}
    states.forEach((state,i)=>{state.recognized.textContent=String(labels[i]);});
    pixels(output,result.valid?result.proposed:null);
    $('#relation-summary').textContent=`${labels[0]} : ${labels[1]} :: ${labels[2]} : ?   ·   power = ${Number(power.toPrecision(7))}`;
    $('#integer-note').hidden=hasIntegerSolution(...labels,power);
    $('#domain-note').hidden=result.valid;
    $('#domain-note').textContent='No admissible latent solution. Try another power or handwriting.';
    return result;
  }catch(error){status(error.message||'Could not run the model. Please try again.',true);}
  finally{busy=false;$('#solve').disabled=!ready;$('#solve').textContent='Solve';}
}
$('#solve').addEventListener('click',solve);

function invalidateCalculation(){
  lastCalculation=null;$('#calculator-result').textContent='';$('#calculator-detail').textContent='';
  $('#use-power').disabled=true;
}
document.querySelectorAll('#power-calculator input').forEach(input=>input.addEventListener('input',invalidateCalculation));
$('#power-calculator').addEventListener('submit',event=>{
  event.preventDefault();invalidateCalculation();
  const values=['a','b','c','d'].map(letter=>{
    const value=$(`#number-${letter}`).value.trim();return value===''?NaN:Number(value);
  });
  const result=calculatePower(...values);lastCalculation=result;
  $('#calculator-result').textContent=result.kind==='unique'?`power ${result.exact?'=':'≈'} ${Number(result.power.toPrecision(12))}`:result.label;
  $('#calculator-detail').textContent=result.message||'';
  $('#use-power').disabled=result.kind!=='unique'||Math.abs(result.power)>20;
});
$('#use-power').addEventListener('click',()=>{
  if(lastCalculation?.kind!=='unique'||busy)return;
  setPower(Number(lastCalculation.power.toFixed(6)));powerInput.focus();
});

async function initialize(){
  try{
    for(let n=0;!globalThis.ort&&n<200;n++)await new Promise(r=>setTimeout(r,50));
    if(!globalThis.ort)throw new Error('The inference runtime did not load. Reload the page.');
    await models.load((done,total)=>{$('#solve').textContent=`Loading ${done}/${total}…`;});
    ready=true;$('#solve').disabled=false;$('#solve').textContent='Solve';
    states.forEach(state=>{if(state.input)recognize(state);});
  }catch(error){status(`Model loading failed: ${error.message}`,true);$('#solve').textContent='Reload to retry';}
}
initialize();
export {models,solve};
