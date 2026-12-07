import {loadSessions,normalizeDrawing} from './inference.js';
import {bindDrawing,paintImage} from './drawing.js';

const section=document.querySelector('.kana-demo');
const $=selector=>section.querySelector(selector);
const clearAll=$('#kana-clear-all'),solve=$('#kana-solve'),status=$('#kana-status');
const output=$('#kana-output'),relation=$('#kana-relation'),note=$('#kana-note');

let loadPromise,recognitionQueue=Promise.resolve();
let busy=false,revision=0;
const states=[];

function load(){
  if(!loadPromise){
    const url=new URL('./kana/metadata.json',import.meta.url);
    const metadata=fetch(url).then(response=>{
      if(!response.ok)throw new Error('Could not load the kana data.');
      return response.json();
    });
    const sessions=loadSessions('kana',['classifier','encoder','decoder']);
    loadPromise=Promise.all([metadata,sessions]).catch(error=>{
      loadPromise=null;
      throw error;
    });
  }
  return loadPromise;
}

async function classify(sessions,images){
  // The exported classifier takes exactly three images to share a single batch shape.
  const data=new Float32Array(3*784);
  images.forEach((image,index)=>data.set(image,index*784));
  const scores=(await sessions.classifier.run({
    images:new ort.Tensor('float32',data,[3,1,28,28]),
  })).logits.data;
  return images.map((_,index)=>{
    const row=scores.subarray(index*49,(index+1)*49);
    return row.indexOf(Math.max(...row));
  });
}

function resetOutput(){
  revision++;
  paintImage(output);
  relation.textContent='';
  note.hidden=true;
  status.textContent='';
  status.classList.remove('error');
}

function clear(state){
  clearTimeout(state.timer);
  state.version++;
  state.image=null;
  paintImage(state.canvas);
  state.label.textContent='—';
}

function recognize(state){
  const version=state.version;
  recognitionQueue=recognitionQueue.catch(()=>{}).then(async()=>{
    if(version!==state.version||busy||!state.image)return;
    try{
      const [metadata,sessions]=await load();
      if(version!==state.version||busy)return;
      const [label]=await classify(sessions,[state.image]);
      if(version===state.version)state.label.textContent=metadata.characters[label];
    }catch(error){
      if(version===state.version){
        state.label.textContent='—';
        status.textContent=error.message;
        status.classList.add('error');
      }
    }
  });
}

section.querySelectorAll('.kana-card').forEach(card=>{
  const canvas=card.querySelector('canvas'),label=card.querySelector('output');
  const state={canvas,label,image:null,version:0,timer:null};
  states.push(state);
  paintImage(canvas);
  card.querySelector('.clear').addEventListener('click',()=>{
    if(busy)return;
    clear(state);
    resetOutput();
  });
  bindDrawing(canvas,{
    enabled:()=>!busy,
    onStroke(starting){
      clearTimeout(state.timer);
      state.version++;
      state.image=null;
      if(starting){label.textContent='…';resetOutput();}
      state.timer=setTimeout(()=>{
        state.image=normalizeDrawing(canvas);
        recognize(state);
      },120);
    },
    onEnd(){
      clearTimeout(state.timer);
      state.image=normalizeDrawing(canvas);
      recognize(state);
    },
  });
});

function canChangeVowel(metadata,labels){
  const [a,b,c]=labels;
  if(a===b)return true;
  const [first,second,third]=labels.map(label=>metadata.features[label]);
  return first&&second&&third&&first.row===second.row&&first.vowel===third.vowel&&
    Object.values(metadata.features).some(f=>f.row===third.row&&f.vowel===second.vowel);
}

async function run(){
  if(busy)return;
  if(states.some(state=>!state.image)){
    status.textContent='Write three kana.';
    status.classList.add('error');
    return;
  }
  busy=solve.disabled=clearAll.disabled=true;
  resetOutput();
  const currentRevision=revision;
  try{
    const [metadata,sessions]=await load();
    status.textContent='Solving…';
    const images=states.map(state=>state.image);
    const labels=await classify(sessions,images);
    if(currentRevision!==revision)return;
    const characters=labels.map(label=>metadata.characters[label]);
    states.forEach((state,i)=>state.label.textContent=characters[i]);
    relation.textContent=`${characters[0]} : ${characters[1]} :: ${characters[2]} : ?`;
    if(!canChangeVowel(metadata,labels)){
      note.hidden=false;
      status.textContent='';
      return;
    }
    const input=new Float32Array(2352);
    images.forEach((image,i)=>input.set(image,i*784));
    const means=(await sessions.encoder.run({
      images:new ort.Tensor('float32',input,[3,1,28,28]),
      labels:new ort.Tensor('int64',BigInt64Array.from(labels,BigInt),[3]),
    })).means.data;
    const latent=Float32Array.from(means.subarray(0,32),(_,i)=>means[32+i]+means[64+i]-means[i]);
    const result=(await sessions.decoder.run({latent:new ort.Tensor('float32',latent,[1,32])})).image.data;
    if(currentRevision!==revision)return;
    paintImage(output,result);
    status.textContent='';
  }catch(error){
    status.textContent=error.message;
    status.classList.add('error');
  }finally{
    busy=solve.disabled=clearAll.disabled=false;
  }
}

paintImage(output);
clearAll.addEventListener('click',()=>{
  if(busy)return;
  states.forEach(clear);
  resetOutput();
});
solve.addEventListener('click',run);
