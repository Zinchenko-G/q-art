const el=id=>document.getElementById(id);
const canvas=el('qr'),ctx=canvas.getContext('2d');
let picture=null,svg='',timer,revision=0;
let embedded=false,area=null,drag=null;
const initialIntro=el('intro').textContent;
const clamp=(x,min,max)=>Math.max(min,Math.min(max,Math.round(x)));
function setMode(on){
  embedded=on;
  document.body.classList.toggle('embedded',on);
  el('single').setAttribute('aria-pressed',String(!on));
  el('embed').setAttribute('aria-pressed',String(on));
  el('heading').textContent=on?'QR внутри картинки':'Рисунок из модулей QR';
  el('intro').textContent=on?'Загрузите картинку любого формата кадра. Выбранный фрагмент станет рисунком QR с белой рамкой. Весь кадр сохранится в исходном размере.':initialIntro;
  el('zoomRow').hidden=el('standalone').hidden=el('svg').hidden=on;
  el('png').textContent=on?'Скачать всю картинку · PNG':'Скачать PNG';
  (on?el('box'):el('standalone')).prepend(canvas);
  schedule();
}
el('single').onclick=()=>setMode(false);
el('embed').onclick=()=>setMode(true);
function position(){
  const active=embedded&&!!picture;
  el('stage').hidden=el('placement').hidden=!active;
  el('empty').hidden=!embedded||!!picture;
  canvas.style.visibility=active&&el('original').checked?'hidden':'visible';
  if(!active)return;
  const w=picture.naturalWidth,h=picture.naturalHeight,max=Math.min(w,h);
  if(!area)area={span:Math.round(max*.55),left:w/2-max*.275,top:h/2-max*.275};
  area.span=clamp(area.span,Math.min(max,65),max);
  for(const [key,limit] of [['span',max],['left',w-area.span],['top',h-area.span]]){
    area[key]=clamp(area[key],0,limit);
    el(key).min=key==='span'?Math.min(max,65):0;
    el(key).max=limit;el(key).value=area[key];
    el(key+'Val').textContent=area[key]+' px';
  }
  Object.assign(el('box').style,{left:100*area.left/w+'%',top:100*area.top/h+'%',width:100*area.span/w+'%',height:100*area.span/h+'%'});
}
function point(event){
  const r=el('stage').getBoundingClientRect();
  return [(event.clientX-r.left)*picture.naturalWidth/r.width,(event.clientY-r.top)*picture.naturalHeight/r.height];
}
el('stage').onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  e.preventDefault();
  const [x,y]=point(e);
  if(!el('box').contains(e.target)){
    area.left=x-area.span/2;area.top=y-area.span/2;schedule();
  }
  drag={...area,x,y,id:e.pointerId,resize:e.target===el('grip')};
  el('stage').setPointerCapture(e.pointerId);
};
el('stage').onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const [x,y]=point(e),dx=x-drag.x,dy=y-drag.y;
  if(drag.resize)area.span=Math.min(picture.naturalWidth-drag.left,picture.naturalHeight-drag.top,drag.span+(Math.abs(dx)>Math.abs(dy)?dx:dy));
  else {area.left=drag.left+dx;area.top=drag.top+dy}
  schedule();
};
el('stage').onlostpointercapture=()=>{drag=null};
function geometry(n){
  const size=embedded?area.span:1024;
  const pad=el('frameStyle').value==='none'?0:+el('padding').value;
  const border=embedded?Math.ceil(pad*size/(n+2*pad)):Math.floor((size-Math.floor(size/(n+8))*n)/2);
  const width=embedded?size-2*border:Math.floor(size/(n+8))*n;
  return {size,border,width,edge:i=>border+Math.round(i*width/n)};
}
function updateFrame(){
  el('framePanel').hidden=!embedded;
  const style=el('frameStyle').value;
  el('frameOptions').hidden=style==='none';
  el('strokeOptions').hidden=el('strokeLabel').hidden=style==='plain';
  el('paddingVal').value=el('padding').value+' мод.';
  for(const key of ['opacity','thickness','radius'])el(key+'Val').value=el(key).value+'%';
  el('frameHint').textContent=style==='none'?
    'QR займёт весь квадрат. Без светлого поля камера может хуже распознавать код.':
    'Ширина поля измеряется в модулях QR. Для надёжного чтения оставьте вокруг кода хотя бы 4 светлых модуля. Толщина контура задаётся в процентах от ширины поля.';
}
el('frameReset').onclick=()=>{
  el('frameStyle').value='plain';
  for(const input of el('framePanel').querySelectorAll('input'))input.value=input.defaultValue;
  schedule();
};
function paintFrame({size,border,width}){
  if(!embedded||!border){
    ctx.fillStyle='white';ctx.fillRect(0,0,size,size);return;
  }
  const style=el('frameStyle').value;
  const radius=Math.min(size/4,border*2)*Number(el('radius').value)/100;
  const thickness=Math.max(1,border*Number(el('thickness').value)/100);
  function outline(inset){
    const path=new Path2D();
    path.roundRect(inset,inset,size-2*inset,size-2*inset,Math.max(0,radius-inset));
    return path;
  }
  ctx.save();
  ctx.fillStyle=el('paperColor').value;
  ctx.globalAlpha=Number(el('opacity').value)/100;
  ctx.fill(outline(0));
  ctx.globalAlpha=1;
  ctx.strokeStyle=el('strokeColor').value;
  ctx.lineWidth=thickness;
  if(style==='double'){
    ctx.lineWidth=thickness/3;
    ctx.stroke(outline(thickness/6));
    ctx.stroke(outline(5*thickness/6));
  }else if(style!=='plain'){
    if(style==='dashed')ctx.setLineDash([3*thickness,2*thickness]);
    if(style==='corners'){
      const length=Math.max(size*.19,radius+thickness);
      ctx.beginPath();
      for(const x of [0,size-length])for(const y of [0,size-length])
        ctx.rect(x,y,length,length);
      ctx.clip();
    }
    ctx.stroke(outline(thickness/2));
  }
  ctx.restore();
  ctx.fillStyle='white';
  ctx.fillRect(border,border,width,width);
}
function sample(n){
  const surface=document.createElement('canvas');
  surface.width=surface.height=n*4;
  const g=surface.getContext('2d');

  g.translate(n*2,n*2);
  const scale=n*4*Number(el('zoom').value)/100;
  if(embedded){
    const {border,width}=geometry(n);
    g.drawImage(picture,area.left+border,area.top+border,width,width,-2*n,-2*n,4*n,4*n);
  }else if(picture){
    const w=picture.naturalWidth,h=picture.naturalHeight,s=scale/Math.min(w,h);
    g.drawImage(picture,-w*s/2,-h*s/2,w*s,h*s);
  }else{
    g.scale(scale/100,scale/100);g.translate(-50,-50);
    g.fillStyle='#222';g.beginPath();g.arc(66,28,12,0,2*Math.PI);g.fill();
    g.fillStyle='#555';g.fill(new Path2D('M0 74L25 45L48 69L77 43L100 70V81H0Z'));
    g.fillStyle='#111';g.fill(new Path2D('M0 83L42 28L87 83Z M42 38L25 60L37 53L42 59L48 51L58 58Z'),'evenodd');
    g.fillRect(14,86,72,2);g.fillRect(28,91,44,2);
  }
  const px=g.getImageData(0,0,n*4,n*4).data;
  const contrast=+el('contrast').value/100,light=+el('light').value/100;
  const alpha=new Float32Array(n*n);
  const gray=Float32Array.from({length:n*n},(_,p)=>{
    let sum=0,coverage=0;
    for(let y=0;y<4;y++)for(let x=0;x<4;x++){
      const i=4*((Math.floor(p/n)*4+y)*4*n+(p%n)*4+x);
      const a=px[i+3]/255;
      coverage+=a;
      sum+=a*(.299*px[i]+.587*px[i+1]+.114*px[i+2])+(1-a)*255;
    }
    alpha[p]=coverage/16;
    const value=Math.max(0,Math.min(1,(sum/(16*255)-.5)*contrast+.5+light));
    return el('invert').checked?1-value:value;
  });
  return {gray,alpha};
}

function raster(gray,n,method){
  // The original encoder already applies a reproducible random threshold.
  if(method==='random')return gray;
  const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
  const kernels={
    floyd:[[1,0,7/16],[-1,1,3/16],[0,1,5/16],[1,1,1/16]],
    atkinson:[[1,0,1/8],[2,0,1/8],[-1,1,1/8],[0,1,1/8],[1,1,1/8],[0,2,1/8]]
  };
  const pixels=gray.slice(),kernel=kernels[method],cut=+el('cut').value/100;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x,old=pixels[i];
    const threshold=method==='bayer'?(bayer[(y%4)*4+x%4]+.5)/16:
      method==='threshold'?cut:.5;
    pixels[i]=Number(old>=threshold);
    if(kernel)for(const [dx,dy,w] of kernel){
      if(x+dx>=0&&x+dx<n&&y+dy<n)pixels[i+dy*n+dx]+=(old-pixels[i])*w;
    }
  }
  return pixels;
}
function tooLight(color){
  const [r,g,b]=color.slice(1).match(/../g).map(x=>parseInt(x,16));
  return .299*r+.587*g+.114*b>145;
}
let scanTimer;
function report(state,title,detail=''){
  el('scan').hidden=false;
  el('scan').dataset.state=state;
  el('scanTitle').textContent=title;
  el('scanDetail').textContent=detail;
}
// Decode rendered pixels independently of the encoder. Bound memory on large photos.
function readPixels(full,limit){
  const w=full?picture.naturalWidth:canvas.width,h=full?picture.naturalHeight:canvas.height;
  const scale=Math.min(1,limit/Math.max(w,h));
  const surface=document.createElement('canvas');
  surface.width=Math.max(1,Math.round(w*scale));
  surface.height=Math.max(1,Math.round(h*scale));
  const g=surface.getContext('2d'),sx=surface.width/w,sy=surface.height/h;
  g.fillStyle='white';g.fillRect(0,0,surface.width,surface.height);
  g.scale(sx,sy);
  if(full){
    g.drawImage(picture,0,0);
    g.drawImage(canvas,area.left,area.top);
  }else{
    if(embedded)g.drawImage(picture,area.left,area.top,area.span,area.span,0,0,w,h);
    g.drawImage(canvas,0,0);
  }
  const pixels=g.getImageData(0,0,surface.width,surface.height);
  const code=window.jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'dontInvert'});
  const size=pixels.width+' × '+pixels.height;
  if(full&&code){
    // Ignore another QR that may already be present in the photograph.
    const a=code.location.topLeftCorner,b=code.location.bottomRightCorner;
    const x=(a.x+b.x)/(2*sx),y=(a.y+b.y)/(2*sy);
    if(x<area.left||x>area.left+area.span||y<area.top||y>area.top+area.span)
      return {size,code:null};
  }
  return {size,code};
}
function checkReadability(expected){
  if(typeof window.jsQR!=='function'){
    report('warn','Проверка недоступна','Поместите jsQR.js рядом с index.html и обновите страницу.');
    return;
  }
  try{
    const crop=readPixels(false,1536);
    const scene=readPixels(embedded,embedded?1600:360);
    const results=[crop,scene];
    const mismatch=results.find(r=>r.code&&r.code.data!==expected);
    const details=results.map((r,i)=>
      (i?(embedded?'Весь кадр':'Уменьшенная копия'):'Область QR')+' ('+r.size+') — '+
      (!r.code?'не распознано':r.code.data===expected?'ссылка совпала':'другая ссылка')
    ).join('\n');
    if(mismatch)report('fail','Считанная ссылка отличается',details+'\nПрочитано: '+mismatch.code.data);
    else if(crop.code&&scene.code)report('ok','✓ QR считывается',details+'\n'+expected);
    else if(crop.code||scene.code)report('warn','QR считывается только в одном размере',details+'\nПопробуйте увеличить область QR, уменьшить сетку или усилить контраст.');
    else report('fail','Сканер не распознал QR',details+'\nПопробуйте более тёмный цвет, другую сетку или другой алгоритм растрирования.');
  }catch{
    report('warn','Не удалось выполнить проверку','Попробуйте изображение меньшего размера или проверьте код камерой телефона.');
  }
}
function render(){
  const link=el('url').value.trim(),v=+el('size').value,color=el('ink').value;
  try{
    if(embedded&&!picture)throw Error('Выберите исходное изображение.');
    if(embedded&&geometry(17+4*v).width<17+4*v)throw Error('Область слишком мала. Увеличьте квадрат или выберите меньшую сетку.');
    if(!/^https?:\/\//i.test(link))throw Error('Введите ссылку с http:// или https://');
    try{new URL(link)}catch{throw Error('Проверьте адрес сайта.')}
    const size=17+4*v,{gray,alpha}=sample(size);
    const pixels=raster(gray,size,el('method').value);
    const {n,m,free}=qart(link,v,+el('level').value,pixels);
    const enabled=el('twoTone').checked,accent=el('accent').value;
    const darkOnly=el('region').value==='dark';
    el('colorHint').textContent=darkOnly?
      'Цвет выделяет тёмные области с учётом яркости и негатива. Подходит для фото и логотипов на белом фоне.':
      'Прозрачный фон сохраняет цвет QR. У JPEG весь кадр непрозрачный. Для выделения силуэта выберите тёмные участки.';
    const side=n+8,layout=geometry(n),edge=layout.edge;
    canvas.width=canvas.height=layout.size;
    paintFrame(layout);
    const paths=['',''];
    m.forEach((dark,i)=>{
      if(!dark)return;
      const x=i%n,y=Math.floor(i/n);
      const group=Number(enabled&&alpha[i]>0&&(!darkOnly||gray[i]<(el('method').value==='threshold'?+el('cut').value/100:.5)));
      ctx.fillStyle=group?accent:color;
      ctx.fillRect(edge(x),edge(y),edge(x+1)-edge(x),edge(y+1)-edge(y));
      paths[group]+='M'+(x+4)+' '+(y+4)+'h1v1h-1Z';
    });
    svg='<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 '+side+' '+side+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path fill="'+color+'" d="'+paths[0]+'"/><path fill="'+accent+'" d="'+paths[1]+'"/></svg>';
    el('grid').textContent=embedded?picture.naturalWidth+' × '+picture.naturalHeight+' px':n+' × '+n+' · PNG 1024 px';
    el('status').textContent=(tooLight(color)||(paths[1]&&tooLight(accent)))?'Выберите более тёмный цвет для уверенного считывания.':
      free<100?'Для рисунка мало места. Увеличьте сетку или сократите ссылку.':
      link==='https://example.com'?'Сейчас закодирована демонстрационная ссылка example.com.':'Код готов к скачиванию.';
    if(embedded&&layout.width<3*n)el('status').textContent+=' Для более чёткого QR увеличьте область или уменьшите сетку.';
    el('png').disabled=el('svg').disabled=false;
    report('pending','Проверяем считываемость…');
    scanTimer=setTimeout(()=>checkReadability(link),350);
  }catch(error){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    el('grid').textContent='';el('status').textContent=error.message;
    el('png').disabled=el('svg').disabled=true;
  }
}
function schedule(){
  updateFrame();
  clearTimeout(scanTimer);
  el('scan').hidden=true;
  position();
  el('reset').textContent=embedded?'Убрать картинку':'Вернуть пример';
  if(!picture)el('source').textContent=embedded?'PNG, JPEG, WebP или GIF':'Пример с горным пейзажем';
  el('cutControls').hidden=el('method').value!=='threshold';
  el('cutValue').value=el('cut').value+'%';
  el('artControls').hidden=!el('twoTone').checked;
  for(const [id,out] of [['zoom','z'],['contrast','c'],['light','l']])el(out).value=el(id).value+'%';
  el('png').disabled=el('svg').disabled=true;
  clearTimeout(timer);timer=setTimeout(render,75);
}
document.querySelectorAll('input:not([type=file]),select').forEach(input=>input.oninput=schedule);
for(const key of ['span','left','top'])el(key).oninput=()=>{
  const value=+el(key).value;
  if(key==='span'){
    area.left+=(area.span-value)/2;area.top+=(area.span-value)/2;
  }
  area[key]=value;schedule();
};
el('original').oninput=position;
el('clean').oninput=()=>el('stage').classList.toggle('clean',el('clean').checked);
el('file').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;
  const ticket=++revision,src=URL.createObjectURL(file),img=new Image();
  event.target.value='';
  try{
    img.src=src;await img.decode();if(ticket!==revision)return;
    img.id='photo';img.alt='Исходная картинка';img.draggable=false;
    el('photo').replaceWith(img);area=null;el('original').checked=false;
    picture=img;el('source').textContent=file.name;el('filename').textContent='↑ Заменить картинку';schedule();
  }catch{if(ticket===revision)el('source').textContent='Не удалось открыть картинку. Попробуйте PNG или JPEG.'}
  finally{URL.revokeObjectURL(src)}
};
el('reset').onclick=()=>{
  revision++;picture=null;el('source').textContent='Пример с горным пейзажем';
  el('filename').textContent='↑ Загрузить картинку';
  for(const id of ['zoom','contrast','light'])el(id).value=el(id).defaultValue;
  el('invert').checked=false;schedule();
};
function save(blob,ext){
  if(!blob)return;
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download='qarta.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
el('png').onclick=()=>{
  try{
    let output=canvas;
    if(embedded){
      output=document.createElement('canvas');
      output.width=picture.naturalWidth;output.height=picture.naturalHeight;
      const g=output.getContext('2d');
      g.drawImage(picture,0,0);
      g.drawImage(canvas,area.left,area.top);
    }
    output.toBlob(blob=>{
      if(blob)save(blob,'png');
      else el('status').textContent='Не удалось сохранить PNG. Попробуйте картинку меньшего размера.';
    },'image/png');
  }catch{el('status').textContent='Браузер не смог сохранить картинку в этом размере.'}
};
el('svg').onclick=()=>save(new Blob([svg],{type:'image/svg+xml'}),'svg');
schedule();
