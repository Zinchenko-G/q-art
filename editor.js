const el=id=>document.getElementById(id);
const canvas=el('qr'),ctx=canvas.getContext('2d');
let picture=null,svg='',timer,revision=0;
function sample(n){
  const surface=document.createElement('canvas');
  surface.width=surface.height=n*4;
  const g=surface.getContext('2d');
  g.fillStyle='white';g.fillRect(0,0,n*4,n*4);
  g.translate(n*2,n*2);
  const scale=n*4*Number(el('zoom').value)/100;
  if(picture){
    const s=scale/Math.min(picture.width,picture.height);
    g.drawImage(picture,-picture.width*s/2,-picture.height*s/2,picture.width*s,picture.height*s);
  }else{
    g.scale(scale/100,scale/100);g.translate(-50,-50);
    g.fillStyle='#222';g.beginPath();g.arc(66,28,12,0,2*Math.PI);g.fill();
    g.fillStyle='#555';g.fill(new Path2D('M0 74L25 45L48 69L77 43L100 70V81H0Z'));
    g.fillStyle='#111';g.fill(new Path2D('M0 83L42 28L87 83Z M42 38L25 60L37 53L42 59L48 51L58 58Z'),'evenodd');
    g.fillRect(14,86,72,2);g.fillRect(28,91,44,2);
  }
  const px=g.getImageData(0,0,n*4,n*4).data;
  const contrast=+el('contrast').value/100,light=+el('light').value/100;
  return Float32Array.from({length:n*n},(_,p)=>{
    let sum=0;
    for(let y=0;y<4;y++)for(let x=0;x<4;x++){
      const i=4*((Math.floor(p/n)*4+y)*4*n+(p%n)*4+x);
      sum+=.299*px[i]+.587*px[i+1]+.114*px[i+2];
    }
    const value=Math.max(0,Math.min(1,(sum/(16*255)-.5)*contrast+.5+light));
    return el('invert').checked?1-value:value;
  });
}
function render(){
  const link=el('url').value.trim(),v=+el('size').value,color=el('ink').value;
  try{
    if(!/^https?:\/\//i.test(link))throw Error('Введите ссылку с http:// или https://');
    try{new URL(link)}catch{throw Error('Проверьте адрес сайта.')}
    const {n,m,free}=qart(link,v,+el('level').value,sample(17+4*v));
    const side=n+8,unit=Math.floor(1024/side),margin=Math.floor((1024-unit*n)/2);
    canvas.width=canvas.height=1024;
    ctx.fillStyle='white';ctx.fillRect(0,0,1024,1024);ctx.fillStyle=color;
    let path='';
    m.forEach((dark,i)=>{
      if(!dark)return;
      const x=i%n,y=Math.floor(i/n);
      ctx.fillRect(margin+x*unit,margin+y*unit,unit,unit);
      path+='M'+(x+4)+' '+(y+4)+'h1v1h-1Z';
    });
    svg='<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 '+side+' '+side+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path fill="'+color+'" d="'+path+'"/></svg>';
    el('grid').textContent=n+' × '+n+' · PNG 1024 px';
    const [r,g,b]=color.slice(1).match(/../g).map(x=>parseInt(x,16));
    el('status').textContent=.299*r+.587*g+.114*b>145?'Выберите более тёмный цвет для уверенного считывания.':
      free<100?'Для рисунка мало места. Увеличьте сетку или сократите ссылку.':
      link==='https://example.com'?'Сейчас закодирована демонстрационная ссылка example.com.':'Код готов к скачиванию.';
    el('png').disabled=el('svg').disabled=false;
  }catch(error){
    ctx.clearRect(0,0,canvas.width,canvas.height);
    el('grid').textContent='';el('status').textContent=error.message;
    el('png').disabled=el('svg').disabled=true;
  }
}
function schedule(){
  for(const [id,out] of [['zoom','z'],['contrast','c'],['light','l']])el(out).value=el(id).value+'%';
  el('png').disabled=el('svg').disabled=true;
  clearTimeout(timer);timer=setTimeout(render,75);
}
document.querySelectorAll('input:not([type=file]),select').forEach(input=>input.oninput=schedule);
el('file').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;
  const ticket=++revision,src=URL.createObjectURL(file),img=new Image();
  event.target.value='';
  try{
    img.src=src;await img.decode();if(ticket!==revision)return;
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
el('png').onclick=()=>canvas.toBlob(blob=>save(blob,'png'));
el('svg').onclick=()=>save(new Blob([svg],{type:'image/svg+xml'}),'svg');
schedule();
