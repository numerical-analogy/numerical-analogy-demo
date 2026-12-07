import {modelReady,models} from './app.js?v=2';
import {normalizeDrawing} from './inference.js';
import {paintImage} from './drawing.js';

const dialog=document.querySelector('#tutorial');
const panel=dialog.querySelector('#tutorial-preview');
const step=dialog.querySelector('#tutorial-step');
const paths=[
  [[.5,.2],[.5,.8]],
  [[.25,.3],[.45,.2],[.65,.3],[.65,.4],[.25,.8],[.7,.8]],
  [[.25,.25],[.7,.25],[.45,.5],[.7,.65],[.55,.8],[.25,.75]],
];
const powerValue=0.303794;
const duration=8000;
let animation,exampleResult,pixels,resultFailed=false;

function drawProgress(canvas,path,progress){
  paintImage(canvas);
  if(progress<=0)return;
  const ctx=canvas.getContext('2d');
  const elapsed=Math.min(1,progress)*(path.length-1);
  const point=([x,y])=>[x*canvas.width,y*canvas.height];
  ctx.strokeStyle='white';
  ctx.lineCap=ctx.lineJoin='round';
  ctx.lineWidth=19;
  ctx.beginPath();
  ctx.moveTo(...point(path[0]));
  for(let i=1;i<path.length&&i<=Math.ceil(elapsed);i++){
    const fraction=Math.min(1,elapsed-i+1);
    const [x,y]=path[i-1], [endX,endY]=path[i];
    ctx.lineTo(...point([x+(endX-x)*fraction,y+(endY-y)*fraction]));
  }
  ctx.stroke();
}

async function generateExample(canvases){
  const images=new Float32Array(3*784);
  canvases.forEach((canvas,index)=>images.set(normalizeDrawing(canvas),index*784));
  await modelReady;
  const labels=(await models.classify(images)).map(result=>result.digit);
  const result=await models.solve(images,labels,powerValue);
  if(!result.valid)throw new Error('Could not generate the tutorial result.');
  pixels=result.proposed;
}

function buildPreview(){
  const layout=document.querySelector('#mnist-interaction').cloneNode(true);
  layout.removeAttribute('id');
  // The preview is inert and the live demo keeps its own IDs and state.
  layout.querySelectorAll('[id]').forEach(element=>{element.id='tutorial-'+element.id;});
  panel.replaceChildren(layout);
  layout.querySelectorAll('.status,.integer-note,.domain-note').forEach(note=>{note.hidden=true;});
  const captions=Array.from(layout.querySelectorAll('.recognized-digit'));
  const options=layout.querySelector('.power-options');
  const selectValues=new Set(['0',String(powerValue),'1','2']);
  for(const option of options.children){
    option.hidden=!selectValues.has(option.textContent);
    option.setAttribute('aria-selected',String(option.textContent===String(powerValue)));
  }
  const solve=layout.querySelector('#tutorial-solve');
  solve.disabled=false;
  solve.textContent='Solve';
  return {
    canvases:Array.from(layout.querySelectorAll('.drawing')),captions,options,solve,
    output:layout.querySelector('#tutorial-proposed-output'),
    power:layout.querySelector('#tutorial-power'),
    summary:layout.querySelector('#tutorial-relation-summary'),
  };
}

function play(){
  cancelAnimationFrame(animation);
  const ui=buildPreview();
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let start,lastStage=-1,drawn=false;

  function frame(now){
    if(!dialog.open)return;
    start??=now;
    const elapsed=reduce?5250:(now-start)%duration;
    const stage=elapsed<2750?0:elapsed<3800?1:elapsed<4650?2:elapsed<5250?3:4;
    if(stage===0||!drawn){
      ui.canvases.forEach((canvas,i)=>{
        const progress=(elapsed-750*i)/750;
        drawProgress(canvas,paths[i],progress);
        ui.captions[i].textContent=progress>=1?String(i+1):'—';
      });
      drawn=stage!==0;
    }
    if(stage>=1&&!exampleResult){
      exampleResult=generateExample(ui.canvases).catch(()=>{resultFailed=true;});
    }
    if(lastStage!==stage){
      ui.options.hidden=stage!==1;
      ui.power.value=stage>=2?String(powerValue):'1';
      ui.solve.classList.toggle('pressed',stage===3);
      ui.summary.textContent='';
      paintImage(ui.output);
      step.textContent=['Write three digits','Choose a power','Choose a power','Select Solve','Result'][stage];
      lastStage=stage;
    }
    if(stage===4&&pixels&&!ui.summary.textContent){
      paintImage(ui.output,pixels);
      ui.summary.textContent='1 : 2 :: 3 : ?   ·   power = '+powerValue;
      step.textContent='Result: 1 : 2 :: 3 : 5';
    }
    if(stage===4&&resultFailed){
      step.textContent='The model could not generate the tutorial result.';
      resultFailed=false;
      exampleResult=null;
      return;
    }
    if(!reduce||!ui.summary.textContent)animation=requestAnimationFrame(frame);
  }
  animation=requestAnimationFrame(frame);
}

document.querySelector('#open-tutorial').addEventListener('click',()=>{
  dialog.showModal();
  play();
});
dialog.addEventListener('close',()=>{
  if(dialog.open)return;
  cancelAnimationFrame(animation);
  panel.replaceChildren();
});
