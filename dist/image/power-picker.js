export function bindPowerPicker(picker,powers,onChange){
  const input=picker.querySelector('input');
  const list=picker.querySelector('[role="listbox"]');
  const toggle=picker.querySelector('button');
  const options=powers.map((power,index)=>{
    const option=document.createElement('li');
    option.id=`power-option-${index}`;
    option.setAttribute('role','option');
    option.setAttribute('aria-selected','false');
    option.textContent=String(power);
    return option;
  });
  list.append(...options);

  let active=null,visible=options;

  function highlight(option){
    active?.setAttribute('aria-selected','false');
    active=option;
    if(option){
      option.setAttribute('aria-selected','true');
      input.setAttribute('aria-activedescendant',option.id);
      option.scrollIntoView({block:'nearest'});
    }else{
      input.removeAttribute('aria-activedescendant');
    }
  }

  function close(){
    list.hidden=true;
    input.setAttribute('aria-expanded','false');
    highlight(null);
  }

  function open(filter=''){
    visible=options.filter(option=>{
      option.hidden=!option.textContent.startsWith(filter);
      return !option.hidden;
    });
    highlight(null);
    if(!visible.length){close();return;}
    list.hidden=false;
    list.scrollTop=0;
    input.setAttribute('aria-expanded','true');
  }

  function setPower(value){
    input.value=String(value);
    close();
    onChange();
  }

  input.addEventListener('input',()=>{
    onChange();
    open(input.value.trim());
  });
  input.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!list.hidden){
      event.preventDefault();
      event.stopPropagation();
      close();
    }else if(event.key==='Enter'&&active){
      event.preventDefault();
      setPower(active.textContent);
    }else if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault();
      if(list.hidden)open();
      const index=visible.indexOf(active);
      const next=event.key==='ArrowDown'?index+1:index<0?visible.length-1:index-1;
      highlight(visible[Math.max(0,Math.min(visible.length-1,next))]);
    }
  });
  toggle.addEventListener('click',()=>{
    const shouldOpen=list.hidden;
    input.focus({preventScroll:true});
    if(shouldOpen)open();
    else close();
  });
  list.addEventListener('mousedown',event=>event.preventDefault());
  list.addEventListener('click',event=>{
    const option=event.target.closest('[role="option"]');
    if(option){setPower(option.textContent);input.focus({preventScroll:true});}
  });
  picker.addEventListener('focusout',event=>{
    if(!picker.contains(event.relatedTarget))close();
  });

  return setPower;
}
