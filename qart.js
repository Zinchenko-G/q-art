// QR Model 2. Each row lists alignment centers, parity bytes and block counts (L/M/Q/H).
const specs = {
  10:[[6,28,50],[18,26,24,28],[4,5,8,8]],
  15:[[6,26,48,70],[22,24,30,24],[6,10,12,18]],
  20:[[6,34,62,90],[28,26,30,28],[8,16,20,25]]
};
const exp=new Uint8Array(512), log=new Uint8Array(256);
for(let i=0,x=1;i<255;i++){
  exp[i]=exp[i+255]=x; log[x]=i;
  x<<=1; if(x&256)x^=285;
}
const mul=(a,b)=>a&&b?exp[log[a]+log[b]]:0;
function parity(data,n){
  let g=[1];
  for(let i=0;i<n;i++){
    g.push(0);
    for(let j=g.length-1;j>0;j--)g[j]^=mul(g[j-1],exp[i]);
  }
  const r=new Uint8Array(n);
  for(const b of data){
    const f=b^r[0];
    for(let j=0;j<n;j++)r[j]=(r[j+1]||0)^mul(f,g[j+1]);
  }
  return r;
}
function bch(v,n,p){
  let r=v;
  for(let i=0;i<n;i++)r=(r<<1)^((r>>(n-1))?p:0);
  return (v<<n)|r;
}
function frame(v,level){
  const n=17+4*v,m=new Int8Array(n*n).fill(-1);
  function set(x,y,b){if(x>=0&&y>=0&&x<n&&y<n)m[y*n+x]=Number(b)}
  for(let i=0;i<n;i++){set(6,i,1-i%2);set(i,6,1-i%2)}
  function square(x,y,r,dark){
    for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++)
      set(x+a,y+b,dark(Math.max(Math.abs(a),Math.abs(b))));
  }
  for(const [x,y] of [[3,3],[n-4,3],[3,n-4]])square(x,y,4,d=>d!==2&&d!==4);
  for(const x of specs[v][0])for(const y of specs[v][0]){
    if((x===6&&(y===6||y===n-7))||(y===6&&x===n-7))continue;
    square(x,y,2,d=>d!==1);
  }
  const version=bch(v,12,0x1f25),format=bch([1,0,3,2][level]<<3,10,0x537)^0x5412;
  for(let i=0;i<18;i++){
    const a=n-11+i%3,b=Math.floor(i/3),bit=version>>i&1;
    set(a,b,bit);set(b,a,bit);
  }
  for(let i=0;i<15;i++){
    const bit=format>>i&1;
    if(i<8)set(8,i<6?i:i+1,bit);
    else set(i===8?7:14-i,8,bit);
    if(i<8)set(n-1-i,8,bit);else set(8,n-15+i,bit);
  }
  set(8,n-8,1);
  const pos=[];
  let up=true;
  for(let x=n-1;x>0;x-=2){
    if(x===6)x--;
    for(let j=0;j<n;j++)for(let k=0;k<2;k++){
      const p=(up?n-1-j:j)*n+x-k;
      if(m[p]<0)pos.push(p);
    }
    up=!up;
  }
  return {n,m,pos};
}
// A basis vector toggles one unused payload bit and its associated parity bits.
// Lock high-priority pixels first, eliminating their pivots from subsequent choices.
const cache=new Map();
function basis(len,e){
  const key=len+'/'+e;
  if(!cache.has(key)){
    const rows=[];
    for(let i=0;i<len*8;i++){
      const data=new Uint8Array(len);data[i>>3]=128>>(i%8);
      const row=new Uint32Array(Math.ceil((len+e)/4));
      row[i>>5]|=1<<(i%32);
      parity(data,e).forEach((b,j)=>{
        for(let k=0;k<8;k++)if(b&(128>>k)){
          const t=(len+j)*8+k;row[t>>5]|=1<<(t%32);
        }
      });
      rows.push(row);
    }
    cache.set(key,rows);
  }
  return cache.get(key);
}
function fit(data,e,fixed,positions,target,weight){
  const bytes=[...data,...parity(data,e)],bits=new Uint32Array(Math.ceil(bytes.length/4));
  bytes.forEach((b,j)=>{for(let k=0;k<8;k++)if(b&(128>>k))bits[j>>2]|=1<<(8*(j%4)+k)});
  const rows=basis(data.length,e).slice(fixed*8).map(r=>r.slice());
  const order=positions.map((_,i)=>i).sort((a,b)=>weight[positions[b]]-weight[positions[a]]);
  for(const i of order){
    if(!rows.length)break;
    const w=i>>5,mask=1<<(i%32),j=rows.findIndex(r=>r[w]&mask);
    if(j<0)continue;
    const pivot=rows[j];rows[j]=rows[rows.length-1];rows.pop();
    if(Number(!!(bits[w]&mask))!==target[positions[i]])
      for(let k=0;k<bits.length;k++)bits[k]^=pivot[k];
    for(const r of rows)if(r[w]&mask)for(let k=0;k<r.length;k++)r[k]^=pivot[k];
  }
  return positions.map((_,i)=>bits[i>>5]>>>(i%32)&1);
}
function qart(url,v,level,gray){
  const {n,m,pos}=frame(v,level),e=specs[v][1][level],count=specs[v][2][level];
  const capacity=Math.floor(pos.length/8)-count*e;
  const payload=new TextEncoder().encode(url);
  if(payload.length+3>capacity)throw Error('Ссылка не помещается. Увеличьте сетку или снизьте коррекцию.');
  // Byte mode, 16-bit length, then a four-bit terminator. Art replaces standard pad bytes.
  const data=new Uint8Array(capacity);
  data[0]=64|(payload.length>>12);data[1]=payload.length>>4;data[2]=payload.length<<4;
  payload.forEach((b,i)=>{data[i+2]|=b>>4;data[i+3]=b<<4});
  const mask=p=>1-((p%n+Math.floor(p/n))%2);
  const target=new Uint8Array(m.length),weight=new Float32Array(m.length);
  let seed=17;
  for(let p=0;p<m.length;p++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    target[p]=Number(gray[p]<seed/4294967296)^mask(p);
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const edge=Math.abs(gray[p]-(gray[p-1]??gray[p]))+Math.abs(gray[p]-(gray[p-n]??gray[p]));
    weight[p]=seed/4294967296+edge*.6;
  }
  const short=Math.floor(capacity/count);
  const blocks=Array.from({length:count},(_,i)=>({len:short+Number(i>=count-capacity%count),p:[]}));
  let cursor=0,offset=0;
  function take(b){b.p.push(...pos.slice(cursor,cursor+8));cursor+=8}
  for(let j=0;j<=short;j++)for(const b of blocks)if(j<b.len)take(b);
  for(let j=0;j<e;j++)for(const b of blocks)take(b);
  for(const b of blocks){
    const bits=fit(data.slice(offset,offset+b.len),e,Math.max(0,payload.length+3-offset),b.p,target,weight);
    b.p.forEach((p,i)=>m[p]=bits[i]^mask(p));offset+=b.len;
  }
  for(const p of pos.slice(cursor))m[p]=mask(p);
  return {n,m,free:capacity-payload.length-3};
}
