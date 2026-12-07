import {Models,normalizeDrawing} from './inference.js';
import {calculatePower,hasIntegerSolution,mnistPowers} from './power.js';
import {bindDrawing,paintImage} from './drawing.js?v=2';
import {bindPowerPicker} from './power-picker.js';

const $=s=>document.querySelector(s);
const models=new Models();
let ready=false,busy=false,revision=0,lastCalculation=null;
let recognitionQueue=Promise.resolve(),sampleLibrary;
const states=[];
const output=$('#proposed-output');
const powerInput=$('#power');
const setPower=bindPowerPicker($('.power-picker'),mnistPowers(),changed);

function status(message='',error=false){
  $('#status').textContent=message;$('#status').hidden=!message;
  $('#status').classList.toggle('error',error);
}
function changed(){
  revision++;paintImage(output,null);$('#relation-summary').textContent='';
  $('#integer-note').hidden=true;$('#domain-note').hidden=true;status();
}
function reset(state){
  clearTimeout(state.timer);state.version++;
  paintImage(state.canvas);
  state.input=null;state.selectedLabel=null;state.pendingSample=false;state.recognized.textContent='—';changed();
}
async function selectSample(state,digit){
  reset(state);
  const version=state.version;
  state.pendingSample=true;
  state.recognized.textContent='…';
  try{
    sampleLibrary??=fetch(new URL('./mnist-samples.json',import.meta.url)).then(response=>{
      if(!response.ok)throw new Error('Could not load the MNIST samples.');
      return response.json();
    }).catch(error=>{sampleLibrary=null;throw error;});
    const samples=(await sampleLibrary)[digit];
    if(version!==state.version)return;
    state.pendingSample=false;
    const last=state.lastSample;
    const choices=samples.filter(image=>last?.digit!==digit||last.image!==image);
    const image=choices[Math.floor(Math.random()*choices.length)];
    state.lastSample={digit,image};
    state.input=Float32Array.from(atob(image),byte=>byte.charCodeAt(0)/255);
    state.selectedLabel=digit;
    paintImage(state.canvas,state.input);
    state.recognized.textContent=String(digit);
    changed();
  }catch(error){
    if(version!==state.version)return;
    state.pendingSample=false;
    state.recognized.textContent='—';
    status(error.message||'Could not load the MNIST samples.',true);
  }
}
function recognize(state){
  if(state.selectedLabel!==null)return;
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
  const state={canvas:card.querySelector('.drawing'),recognized:card.querySelector('.recognized-digit'),version:0,timer:null};
  states.push(state);reset(state);
  card.querySelector('.clear').addEventListener('click',()=>{if(!busy)reset(state);});
  bindDrawing(state.canvas,{
    enabled:()=>!busy,
    onStart(){
      if(state.selectedLabel!==null)paintImage(state.canvas);
      state.selectedLabel=null;
      state.pendingSample=false;
    },
    onStroke(starting){
      state.version++;
      if(starting){state.input=null;state.recognized.textContent='…';changed();}
      scheduleRecognition(state);
    },
    onEnd(){
      state.input=normalizeDrawing(state.canvas);
      scheduleRecognition(state,0);
    },
  });
});
$('#clear-all').addEventListener('click',()=>{if(!busy)states.forEach(reset);});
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
    const guesses=states.every(state=>state.selectedLabel!==null)?null:await models.classify(inputs);
    if(revision!==runRevision){status('Inputs changed. Select Solve again.');return;}
    const labels=states.map((state,i)=>state.selectedLabel??guesses[i].digit);
    states.forEach((state,i)=>{state.recognized.textContent=String(labels[i]);});
    $('#relation-summary').textContent=`${labels[0]} : ${labels[1]} :: ${labels[2]} : ?   ·   power = ${Number(power.toPrecision(7))}`;
    const hasSolution=hasIntegerSolution(...labels,power);
    $('#integer-note').hidden=hasSolution;
    $('#domain-note').hidden=true;
    if(!hasSolution){paintImage(output);return;}
    const result=await models.solve(inputs,labels,power);
    if(revision!==runRevision){status('Inputs changed. Select Solve again.');return;}
    paintImage(output,result.valid?result.proposed:null);
    $('#domain-note').hidden=result.valid;
    $('#domain-note').textContent='No image generated.';
    return result;
  }catch(error){status(error.message||'Could not run the model. Please try again.',true);}
  finally{busy=false;$('#solve').disabled=!ready;$('#solve').textContent='Solve';}
}
$('#solve').addEventListener('click',solve);

function invalidateCalculation(){
  lastCalculation=null;$('#calculator-result').textContent='';$('#calculator-detail').textContent='';
  $('#use-power').disabled=true;
}
const calculatorInputs=Array.from(document.querySelectorAll('#power-calculator input'));
function digitFrom(input){
  const value=input.valueAsNumber;
  return Number.isInteger(value)&&value>=0&&value<=9?value:null;
}
calculatorInputs.forEach((input,index)=>input.addEventListener('input',()=>{
  invalidateCalculation();
  const state=states[index];
  if(!state)return;
  const digit=digitFrom(input);
  if(digit!==null)selectSample(state,digit);
  else if(state.selectedLabel!==null||state.pendingSample)reset(state);
}));
$('#power-calculator').addEventListener('submit',event=>{
  event.preventDefault();invalidateCalculation();
  const values=calculatorInputs.map(input=>input.valueAsNumber);
  states.forEach((state,index)=>{
    const digit=digitFrom(calculatorInputs[index]);
    if(digit!==null&&!state.input&&!state.pendingSample)selectSample(state,digit);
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
    await models.load((done,total)=>{$('#solve').textContent=`Loading ${done}/${total}…`;});
    ready=true;$('#solve').disabled=false;$('#solve').textContent='Solve';
    states.forEach(state=>{if(state.input)recognize(state);});
  }catch(error){status(`Model loading failed: ${error.message}`,true);$('#solve').textContent='Reload to retry';}
}
export const modelReady=initialize();
export {models,solve};
