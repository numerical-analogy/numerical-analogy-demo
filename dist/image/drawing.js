export function paintImage(canvas,pixels){
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!pixels){
    ctx.fillStyle='black';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    return;
  }
  const raster=canvas.width===28?canvas:document.createElement('canvas');
  if(raster!==canvas)raster.width=raster.height=28;
  const rasterCtx=raster.getContext('2d');
  const image=rasterCtx.createImageData(28,28);
  for(let i=0;i<784;i++){
    const value=Math.round(Math.max(0,Math.min(1,pixels[i]))*255);
    image.data[i*4]=image.data[i*4+1]=image.data[i*4+2]=value;
    image.data[i*4+3]=255;
  }
  rasterCtx.putImageData(image,0,0);
  if(raster!==canvas){
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(raster,0,0,canvas.width,canvas.height);
  }
}

export function bindDrawing(canvas,{enabled,onStart,onStroke,onEnd}){
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  let activePointer=null,last=null;

  function stroke(event){
    const bounds=canvas.getBoundingClientRect();
    const x=(event.clientX-bounds.left)*canvas.width/bounds.width;
    const y=(event.clientY-bounds.top)*canvas.height/bounds.height;
    ctx.strokeStyle=ctx.fillStyle='white';
    ctx.lineWidth=19;
    ctx.lineCap=ctx.lineJoin='round';
    ctx.beginPath();
    if(last){
      ctx.moveTo(last.x,last.y);
      ctx.lineTo(x,y);
      ctx.stroke();
    }else{
      ctx.arc(x,y,9.5,0,Math.PI*2);
      ctx.fill();
    }
    last={x,y};
  }

  canvas.addEventListener('pointerdown',event=>{
    if(!enabled()||activePointer!==null)return;
    event.preventDefault();
    activePointer=event.pointerId;
    canvas.setPointerCapture(activePointer);
    onStart?.();
    stroke(event);
    onStroke(true);
  });
  canvas.addEventListener('pointermove',event=>{
    if(event.pointerId!==activePointer)return;
    stroke(event);
    onStroke(false);
  });
  function finish(event){
    if(event.pointerId!==activePointer)return;
    activePointer=null;
    last=null;
    onEnd();
  }
  canvas.addEventListener('pointerup',finish);
  canvas.addEventListener('pointercancel',finish);
}
