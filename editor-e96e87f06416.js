/* Editor PDD estático: no sube información a ningún servidor. */
(() => {
  'use strict';
  const W=2479,H=3508;          // 300 ppp, A4: páginas de referencia
  const PW=594.96;   // geometría PDF original (puntos)
  const defaultModel='pdf-adjunto';
  const models={
    'pdf-adjunto':{name:'PDD original'},
    observado:{name:'PDD con observaciones'},
  };
  const $=id=>document.getElementById(id);
  const state={model:defaultModel,page:2,zoom:1,images:{},busy:false};
  const entries={name:$('fullName'),dni:$('dni'),date:$('date'),time:$('time'),font:$('fontSize'),dark:$('textDarkness')};
  const rand=(a,b)=>Math.floor(Math.random()*(b-a+1))+a;
  const two=v=>String(v).padStart(2,'0');
  function randomTime(){
    const seconds=rand(8*3600+30*60,16*3600+30*60);
    return [Math.floor(seconds/3600), Math.floor(seconds/60)%60, seconds%60].map(two).join(':');
  }
  const today=()=>{const d=new Date();return `${d.getFullYear()}-${two(d.getMonth()+1)}-${two(d.getDate())}`};
  function showToast(message){const node=$('toast');node.textContent=message;node.classList.add('visible');clearTimeout(showToast._timer);showToast._timer=setTimeout(()=>node.classList.remove('visible'),4500);}
  function readValues(){
    const date=entries.date.value;
    const [year,month,day]=(date||'').split('-');
    const dateLong=year&&month&&day?`${day}/${month}/${year}`:'';
    const dShort=year&&month&&day?`${Number(day)}/${month}/${year.slice(-2)}`:'';
    const rawTime=entries.time.value.trim();
    const parsedTime=PDDTime.parse(rawTime);
    const clock=parsedTime ? (parsedTime.hour % 12 || 12)+':'+two(parsedTime.minute)+(parsedTime.hour<12?' a.m.':' p.m.') : '';
    const clock24=parsedTime?.normalized || '';
    return {name:entries.name.value.trim(),dni:entries.dni.value.trim(),dateLong,dShort,clock,clock24,font:parseFloat(entries.font.value),dark:Number(entries.dark.value)};
  }
  // El encabezado y la celda derecha conservan sus respectivos formatos al imprimir.
  function printValues(){
    const values=readValues();
    return {...values,printed:true};
  }
  function headers(values){
    return [
      {text:values.dShort+', '+values.clock,x:24,y:22.5},
      {text:'.::Plataforma de Debida Diligencia::.',x:285.2,y:22.5}
    ];
  }
  function timestamp(date,clock){return [date,clock].filter(Boolean).join(' ');}

  // Coordenadas del escaneo en un ancho de referencia de 1000 unidades.
  function drawEdits(ctx,page,v,model){
    ctx.save();
    ctx.scale(W/1000,W/1000);
    function field(text,x,y,w,h,multiline=false,header=false){
      let size=(header?7.995:6.55)*v.font/6.55*1000/PW;
      const stretch=multiline?0.90:1;
      const width=w/stretch;
      const words=text.split(/\s+/);
      let lines;
      do {
        ctx.font=(header?'400 ':'700 ')+size+'px Arial, sans-serif';
        lines=[''];
        for(const word of words){
          let n=lines.length-1;
          const next=(lines[n]+' '+word).trim();
          if(multiline && lines[n] && ctx.measureText(next).width>width)lines.push(word);
          else lines[n]=next;
        }
        if(lines.length*size*1.12<=h-2 && lines.every(line=>ctx.measureText(line).width<=width))break;
        size-=.25;
      }while(size>3);
      ctx.fillStyle=header?'#000':('rgb('+[v.dark+1,v.dark,v.dark+8].join(',')+')');
      ctx.filter=header?'none':'blur(0.9px)';
      ctx.textBaseline='middle';
      ctx.save();
      ctx.translate(x,y+h/2);
      ctx.scale(stretch,1);
      lines.forEach((line,n)=>ctx.fillText(line,0,(n-(lines.length-1)/2)*size*1.12,width));
      ctx.restore();
    }
    if(!v.printed){
      const item=headers(v)[0];
      ctx.font=(7.995*1000/PW)+'px Arial, sans-serif';
      ctx.textBaseline='alphabetic';
      ctx.fillStyle='#000';
      ctx.fillText(item.text,item.x*1000/PW,item.y*1000/PW);
    }
    if(page===2 && model==='observado'){
      field(v.name.toLocaleUpperCase('es'),206,99,272,26,true);
      field(/^\d{8}$/.test(v.dni)?v.dni:'',206,183,272,25);
      field(timestamp(v.dateLong,v.clock24),631,182,272,45);
    }else if(page===2){

      field(v.name.toLocaleUpperCase('es'),208,100,274,27,true);
      field(/^\d{8}$/.test(v.dni)?v.dni:'',208,185,274,26);
      field(timestamp(v.dateLong,v.clock24),637.5,184.5,270,44);
    }
    ctx.restore();
  }
  function ensureModelImages(model){
    const pages=window.PDDImages?.[model];
    if(pages?.[1] && pages[2] && pages[3])return Promise.resolve(pages);
    return Promise.reject(new Error('No se pudieron cargar las tres páginas de la plantilla. Recarga el editor.'));
  }
  async function loadImg(model,page){
    if(state.imageModel!==model){
      state.images={};
      state.imageModel=model;
    }
    const cache=state.images;
    if(!cache[page]){
      cache[page]=ensureModelImages(model).then(bundle=>new Promise((resolve,reject)=>{
        const img=new Image();
        img.onload=()=>resolve(img);
        img.onerror=()=>reject(new Error('No se pudo cargar la página '+page+'.'));
        img.src=bundle[page];
      })).catch(error=>{delete cache[page];throw error;});
    }
    return cache[page];
  }
  async function drawCanvas(canvas,page,model,v,previewToken){
    const img=await loadImg(model,page);
    if(previewToken!==undefined && previewToken!==serial)return canvas;
    paintPage(canvas,img,page,model,v);
  }
  function paintPage(canvas,img,page,model,v){
    canvas.width=W;canvas.height=H;
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:page===2});
    ctx.fillStyle='white';ctx.fillRect(0,0,W,H);
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,W,H);
    if(v.printed){
      ctx.fillStyle='white';
      ctx.fillRect(0,0,W,Math.round(H*27/841.92));
    }
    drawEdits(ctx,page,v,model);
    return canvas;
  }
  let serial=0;
  function setZoom(z){
    state.zoom=Math.min(2.75,Math.max(.5,z));
    const pane=$('pages'), style=getComputedStyle(pane);
    const w=pane.clientWidth-2*parseFloat(style.paddingLeft)-2;
    const h=pane.clientHeight-2*parseFloat(style.paddingTop)-2;
    $('canvas').style.width=Math.max(1,Math.min(w,h*W/H)*state.zoom)+'px';
    $('zoomValue').textContent=Math.round(state.zoom*100)+' %';
    $('zoomIn').disabled=state.zoom===2.75;
    $('zoomOut').disabled=state.zoom===.5;
  }
  async function render(){
    const token=++serial, canvas=$('canvas');
    const page=state.page, model=state.model;
    $('workspace-title').textContent=models[model].name;
    $('pageCounter').textContent='Página '+page+' de 3';
    $('prevPage').disabled=page===1;
    $('nextPage').disabled=page===3;
    canvas.setAttribute('aria-label','Página '+page+' del modelo '+models[model].name);
    try{
      await drawCanvas(canvas,page,model,readValues(),token);
      if(token===serial){canvas.style.visibility='visible';if($('toast').textContent==='Cargando plantilla…')showToast('');}
    }catch(error){if(token===serial){canvas.style.visibility='hidden';showToast(error.message);}}
  }
  function navigate(page,model){
    if(printModel!==model)preloadPrint(model);
    state.page=page;state.model=model;$('canvas').style.visibility='hidden';
    $('pages').scrollTo(0,0);showToast('Cargando plantilla…');render();
  }
  let frame;
  function requestRender(){cancelAnimationFrame(frame);frame=requestAnimationFrame(render);}
  let printModel,printImages,printReady;
  function preloadPrint(model){
    printModel=model;
    printImages=null;
    printReady=Promise.all([1,2,3].map(page=>loadImg(model,page))).then(images=>{
      if(printModel===model)printImages=images;
      return images;
    });
    printReady.catch(()=>{}); // El botón permite reintentar una carga fallida.
  }
  const editorTitle=document.title;
  function outputName(dni){ return dni+"_PDD"; }
  function buildPrintView(){
    const stack=$('printPages');
    stack.replaceChildren();
    validate();
    if(!$('editor-form').checkValidity() || !printImages){
      stack.textContent='Revisa los campos y pulsa Imprimir cuando la plantilla esté lista.';
      return;
    }
    const values=printValues();
    document.title=outputName(values.dni);
    for(const [index,img] of printImages.entries()){
      const sheet=document.createElement('canvas');
      paintPage(sheet,img,index+1,state.model,values);
      const wrapper=document.createElement('section');
      wrapper.className='printed-sheet';
      wrapper.append(sheet);
      const ns='http://www.w3.org/2000/svg';
      const header=document.createElementNS(ns,'svg');
      header.setAttribute('viewBox','0 0 595.28 28');
      header.setAttribute('class','print-header');
      for(const item of headers(values)){
        const label=document.createElementNS(ns,'text');
        label.setAttribute('x',item.x);
        label.setAttribute('y',item.y);
        label.setAttribute('font-family','Arial, sans-serif');
        label.setAttribute('font-size','7.995');
        label.textContent=item.text;
        header.append(label);
      }
      wrapper.append(header);
      stack.append(wrapper);
    }
  }
  async function exportPdf(action){
    if(state.busy)return;
    validate();
    if(!$('editor-form').reportValidity())return;
    state.busy=true;showToast('Preparando las tres páginas…');
    const buttons=[$('download'),$('print'),$('model')];buttons.forEach(b=>b.disabled=true);
    try{
      if(action==='print'){
        const model=state.model;
        if(!printImages)preloadPrint(model);
        await printReady;
        if(state.model!==model)throw new Error('El modelo cambió. Vuelve a pulsar Imprimir.');
        if(!$('editor-form').reportValidity())return;
        document.title=outputName(entries.dni.value);
        window.print();
        showToast('');
        return;
      }
      const model=state.model;const v=printValues();
      const images=[];
      const tmp=document.createElement("canvas");
      for(let page=1;page<=3;page++){

        await drawCanvas(tmp,page,model,v);
        images.push(await PDDExport.encodePage(tmp));
      }
      tmp.width=tmp.height=1;
      const pdf=PDDExport.makePdf(images,headers(v));
      const url=URL.createObjectURL(pdf);
      const name=outputName(v.dni)+'.pdf';
      const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
      showToast('PDF A4 generado.');
      setTimeout(()=>URL.revokeObjectURL(url),240000);
    }catch(e){console.error(e);showToast('No se pudo preparar el documento. '+e.message);}
    finally{state.busy=false;buttons.forEach(b=>b.disabled=false);}
  }
  function validate(){
    const t=PDDTime.parse(entries.time.value);
    const message=t?'':'Hora inválida. Usa el formato de 24 horas, por ejemplo 14:20 o 14:20:35.';
    entries.time.setCustomValidity(message);$('timeError').textContent=message;
    entries.time.setAttribute('aria-invalid',String(!t));
    const bad=!/^\d{8}$/.test(entries.dni.value);
    const msg=bad?'El DNI debe contener exactamente ocho dígitos.':'';
    entries.dni.setCustomValidity(msg);entries.dni.setAttribute('aria-invalid',String(bad));$('dniError').textContent=msg;
    $('fontSizeLabel').textContent=entries.font.value+' pt';$('darknessLabel').textContent=entries.dark.value;
  }
  function reset(){
    $('editor-form').reset();
    $('model').value=state.model;
    entries.date.value="2026-11-28";entries.time.value=randomTime();validate();requestRender();
  }
  function init(){
    window.addEventListener('beforeprint',buildPrintView);
    window.addEventListener('afterprint',()=>{document.title=editorTitle; $('printPages').replaceChildren();});
    reset();setZoom(1);navigate(2,defaultModel);
    new ResizeObserver(()=>setZoom(state.zoom)).observe($('pages'));
    $('editor-form').onsubmit=e=>e.preventDefault();
    $('editor-form').oninput=()=>{validate();requestRender();};
    entries.time.onblur=()=>{const parsed=PDDTime.parse(entries.time.value);if(parsed)entries.time.value=parsed.normalized;validate();requestRender();};

    $('model').onchange=()=>navigate(state.page,$('model').value);
    $('restore').onclick=reset;
    $('randomTime').onclick=()=>{let next;do{next=randomTime();}while(next===entries.time.value);entries.time.value=next;validate();requestRender();};
    $('prevPage').onclick=()=>navigate(state.page-1,state.model);$('nextPage').onclick=()=>navigate(state.page+1,state.model);
    $('zoomIn').onclick=()=>setZoom(state.zoom+.25);$('zoomOut').onclick=()=>setZoom(state.zoom-.25);$('zoomReset').onclick=()=>setZoom(1);
    $('download').onclick=()=>exportPdf('download');$('print').onclick=()=>exportPdf('print');
  }
  document.addEventListener('DOMContentLoaded',init);
})();
