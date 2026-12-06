/* PACS 工具（軀幹、頭部兩頁共用，兩份必須一致）：測量尺、橢圓 ROI、角度、Cobb、註記、關鍵影像、匯出、反相、自動播放、MIP／厚層、分格與同步 */
(function(){
"use strict";
const ANN=[],KEYS=[];let kNamed=false,seq=0,draft=null,selId=0,pend=null;
let playing=false,fps=10,lastT=0,acc=0;
const IC2={
  ruler:'<path d="M1 11.2L11.2 1 15 4.8 4.8 15zM3 11.2l1.8 1.8L13 4.8 11.2 3l-1 1 1.1 1.1-.8.8-1.1-1.1-1 1 1.6 1.6-.8.8-1.6-1.6-1 1 1.1 1.1-.8.8-1.1-1.1-1 1 1.6 1.6-.8.8-1.6-1.6z"/>',
  roi:'<path d="M8 2.5c3.9 0 7 2.5 7 5.5s-3.1 5.5-7 5.5S1 11 1 8s3.1-5.5 7-5.5zm0 1.6C5 4.100 2.600 5.900 2.600 8S5 11.900 8 11.900 13.400 10.100 13.400 8 11 4.100 8 4.100z"/>',
  ang:'<path d="M1.500 13.400h13V15h-13zM1.300 14.100L11.600 1.800l1.200 1L2.500 15.100z"/>',
  cobb:'<path d="M1 4.600l14-3 .3 1.500-14 3zM1 11.400l14 3-.3 1.500-14-3z"/>',
  note:'<path d="M2 2h6v1.500H4.600l6.300 6.300-1.100 1.100-6.300-6.300V8H2zM9 12.500h6V14H9z"/>',
  clear:'<path d="M6 1.500h4l.6 1.500H14v1.500H2V3h3.400zM3.200 5.500h9.600l-.7 9H3.900z"/>',
  star:'<path d="M8 1.200l2 4.400 4.800.5-3.600 3.200 1 4.700L8 11.600 3.800 14l1-4.700L1.200 6.100 6 5.600z"/>',
  exp:'<path d="M7.200 1.500h1.600v7.200l2.400-2.400 1.100 1.100L8 11.700 3.700 7.400l1.100-1.100 2.400 2.400zM2 13h12v1.600H2z"/>',
  inv:'<path d="M2 2h12v12H2zm1.500 1.500v9H8v-9z"/>',
  play:'<path d="M4 2l10 6-10 6z"/>',
  pause:'<path d="M3.500 2h3.200v12H3.500zm5.800 0h3.200v12H9.300z"/>'};
const icon=p=>`<svg viewBox="0 0 16 16" aria-hidden="true">${p}</svg>`;
const coarse=()=>matchMedia('(pointer:coarse)').matches;
const cid=()=>S.id||'h1';
const hidden=()=>!!(window.QZ&&QZ.on&&QZ.on());
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const TOOLS={ruler:'尺',roi:'ROI',ang:'角度',cobb:'Cobb',note:'註記'};
const drawing=()=>S.tool in TOOLS;
const VN={ax:'軸',cor:'冠',sag:'矢'};
/* 保留：測量、註記、關鍵影像存在這台裝置的瀏覽器（存取失敗就只留在這次） */
const AK='pacsAnn.v1',KK='pacsKey.v1';
function rd(k){try{const v=JSON.parse(localStorage.getItem(k)||'null');return Array.isArray(v)?v:[];}catch(e){return [];}}
function wr(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
const FIELDS=['id','cid','v','s','t','a','b','c','d','txt'];
function save(){wr(AK,ANN.filter(a=>!a.demo&&a.v in VN).map(a=>{const o={};for(const k of FIELDS)if(a[k]!==undefined)o[k]=a[k];return o;}));}
const saveK=()=>wr(KK,KEYS);
function load(){
  for(const a of rd(AK))if(a&&a.t in TOOLS&&a.a&&a.b&&a.v in VN){ANN.push(a);seq=Math.max(seq,a.id|0);}
  for(const k of rd(KK))if(k&&k.cid&&(k.v in VN||k.mp&&/^(oax|ocor|osag|cpr)$/.test(k.v)))KEYS.push(k);
}
const visible=P=>{const s=sliceOf(P.v),c=cid();return ANN.filter(a=>a.cid===c&&a.v===P.v&&a.s===s&&(!a.demo||S.demo));};
function toImg(P,cx,cy){const T=P.tf,d=DPR();return [clamp((cx*d-T.ox)/T.kx,0,T.w),clamp((cy*d-T.oy)/T.ky,0,T.h)];}
// 以 mm 計算（像素不一定是正方形）
function mm(P,p,q){const D=dimsOf(P.v,cs());return [(q[0]-p[0])*D.sw,(q[1]-p[1])*D.sh];}
function angOf(u,w,abs){const L=Math.hypot(u[0],u[1])*Math.hypot(w[0],w[1]);if(!L)return 0;let c=(u[0]*w[0]+u[1]*w[1])/L;if(abs)c=Math.abs(c);return Math.acos(clamp(c,-1,1))*180/Math.PI;}
function rulerLen(P,a){const u=mm(P,a.a,a.b);return Math.hypot(u[0],u[1]);}
// 橢圓內的顯示值（厚層時是該厚度的值）
function roiStat(P,a){
  const D=dimsOf(P.v,cs()),H=P.hu,w=D.w,h=D.h;
  const cx=(a.a[0]+a.b[0])/2,cy=(a.a[1]+a.b[1])/2,rx=Math.abs(a.b[0]-a.a[0])/2,ry=Math.abs(a.b[1]-a.a[1])/2;
  let n=0,s=0,s2=0;
  if(rx>0&&ry>0)for(let j=Math.max(0,Math.floor(cy-ry));j<=Math.min(h-1,Math.ceil(cy+ry));j++)
    for(let i=Math.max(0,Math.floor(cx-rx));i<=Math.min(w-1,Math.ceil(cx+rx));i++){
      const u=(i+.5-cx)/rx,v=(j+.5-cy)/ry;if(u*u+v*v>1)continue;const q=H[j*w+i];n++;s+=q;s2+=q*q;}
  if(!n){const q=H[clamp(Math.floor(cy),0,h-1)*w+clamp(Math.floor(cx),0,w-1)];n=1;s=q;s2=q*q;}
  const m=s/n;return {m:Math.round(m),sd:Math.round(Math.sqrt(Math.max(0,s2/n-m*m))),area:Math.PI*rx*D.sw*ry*D.sh};
}
function label(P,a){
  if(a.t==='ruler')return rulerLen(P,a).toFixed(1)+' mm';
  if(a.t==='roi'){const r=roiStat(P,a);return `${r.m}±${r.sd} HU　${r.area.toFixed(r.area<100?1:0)} mm²`;}
  if(a.t==='ang')return a.c?angOf(mm(P,a.b,a.a),mm(P,a.b,a.c)).toFixed(1)+'°':'';
  if(a.t==='cobb')return a.c&&a.d?'Cobb '+angOf(mm(P,a.a,a.b),mm(P,a.c,a.d),true).toFixed(1)+'°':'';
  return a.txt||'';
}
const isArrow=(a,T,d)=>a.t==='note'&&Math.hypot((a.b[0]-a.a[0])*T.kx,(a.b[1]-a.a[1])*T.ky)>=6*d;
function drawOne(P,g,T,d,a,W,H){
  const on=a.id&&a.id===selId,col=a.col||(a.demo?'#5ec8ff':on?'#ffb454':'#8dff6a'),pt=p=>[T.ox+p[0]*T.kx,T.oy+p[1]*T.ky];
  const A=pt(a.a),B=pt(a.b),C=a.c?pt(a.c):null,D=a.d?pt(a.d):null,arrow=isArrow(a,T,d),segs=[];
  if(a.t==='ruler'||a.t==='cobb'||a.t==='ang'||a.t==='seg'||arrow)segs.push([A,B]);
  if(a.t==='ang'&&C)segs.push([B,C]);
  if(a.t==='cobb'&&C&&D)segs.push([C,D]);
  const path=()=>{g.beginPath();
    for(const [p,q] of segs){g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);}
    if(a.t==='ruler'){const L=Math.hypot(B[0]-A[0],B[1]-A[1])||1,nx=-(B[1]-A[1])/L*5*d,ny=(B[0]-A[0])/L*5*d;
      g.moveTo(A[0]-nx,A[1]-ny);g.lineTo(A[0]+nx,A[1]+ny);g.moveTo(B[0]-nx,B[1]-ny);g.lineTo(B[0]+nx,B[1]+ny);}
    if(a.t==='roi')g.ellipse((A[0]+B[0])/2,(A[1]+B[1])/2,Math.abs(B[0]-A[0])/2,Math.abs(B[1]-A[1])/2,0,0,7);
    if(arrow){const L=Math.hypot(B[0]-A[0],B[1]-A[1]),ux=(B[0]-A[0])/L,uy=(B[1]-A[1])/L,h=10*d,w=5*d;
      g.moveTo(A[0]+ux*h-uy*w,A[1]+uy*h+ux*w);g.lineTo(A[0],A[1]);g.lineTo(A[0]+ux*h+uy*w,A[1]+uy*h-ux*w);}
    if(a.t==='ang'&&C){const t1=Math.atan2(A[1]-B[1],A[0]-B[0]),t2=Math.atan2(C[1]-B[1],C[0]-B[0]);let dt=t2-t1;while(dt>Math.PI)dt-=2*Math.PI;while(dt<-Math.PI)dt+=2*Math.PI;
      const r=Math.min(16*d,Math.hypot(A[0]-B[0],A[1]-B[1])*.4,Math.hypot(C[0]-B[0],C[1]-B[1])*.4);g.moveTo(B[0]+r*Math.cos(t1),B[1]+r*Math.sin(t1));g.arc(B[0],B[1],r,t1,t2,dt<0);}};
  g.lineCap='round';g.lineJoin='round';path();g.strokeStyle='rgba(0,0,0,.7)';g.lineWidth=3.5*d;g.stroke();path();g.strokeStyle=col;g.lineWidth=1.5*d;g.stroke();
  const mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];
  let m1,m2;
  if(a.t==='cobb'&&C&&D){m1=mid(A,B);m2=mid(C,D);g.save();g.setLineDash([4*d,4*d]);g.strokeStyle=col;g.lineWidth=1*d;g.beginPath();g.moveTo(m1[0],m1[1]);g.lineTo(m2[0],m2[1]);g.stroke();g.restore();}
  const txt=label(P,a),big=a.t==='note';
  if(big)g.font=`600 ${13*d}px system-ui,-apple-system,"PingFang TC",sans-serif`;
  const tw=txt?g.measureText(txt).width:0,rb=(coarse()?12:9)*d,nb=on?(a.t==='note'?2:1):0,need=tw+6*d+nb*(rb*2+4*d),hh=(big?20:18)*d;
  let tx,ty;
  if(a.t==='ruler'){tx=(A[0]+B[0])/2+8*d;ty=(A[1]+B[1])/2-12*d;}
  else if(a.t==='roi'){tx=Math.max(A[0],B[0])+6*d;ty=(A[1]+B[1])/2;if(tx+need>W-4*d)tx=Math.min(A[0],B[0])-6*d-need;}
  else if(a.t==='ang'){const p=C||B,ux=(A[0]-B[0])+(p[0]-B[0]),uy=(A[1]-B[1])+(p[1]-B[1]),L=Math.hypot(ux,uy)||1;tx=B[0]-ux/L*22*d-tw/2;ty=B[1]-uy/L*22*d;}
  else if(a.t==='cobb'){const p=m1&&m2?mid(m1,m2):B;tx=p[0]+8*d;ty=p[1];}
  else if(arrow){tx=B[0]>=A[0]?B[0]+4*d:B[0]-4*d-tw-6*d;ty=B[1];}
  else if(a.t==='seg'){tx=B[0]+(a.lx||6)*d-(a.lx<0?tw:0);ty=B[1]+(a.ly||0)*d;}
  else{tx=A[0]-tw/2;ty=A[1];}
  tx=clamp(tx,6*d,Math.max(6*d,W-need-4*d));ty=clamp(ty,12*d,H-12*d);
  const box={id:a.id,x:tx-3*d,y:ty-hh/2,w:txt?tw+6*d:0,h:hh,segs,t:a.t,ell:a.t==='roi'?[A,B]:null,xb:0,yb:0,rb:0,xe:0,ye:0};
  if(txt){g.fillStyle='rgba(0,0,0,.72)';g.fillRect(tx-3*d,ty-hh/2,tw+6*d,hh);g.fillStyle=col;g.textBaseline='middle';g.textAlign='left';g.fillText(txt,tx,ty+.5*d);}
  if(on){
    const bx=txt?tx+tw+3*d:B[0]+6*d,btn=(x,ic)=>{g.fillStyle=ic==='x'?'#d8413a':'#3d6fd8';g.beginPath();g.arc(x,ty,rb,0,7);g.fill();g.strokeStyle='#fff';g.lineWidth=1.8*d;const k=rb*.42;g.beginPath();
      if(ic==='x'){g.moveTo(x-k,ty-k);g.lineTo(x+k,ty+k);g.moveTo(x+k,ty-k);g.lineTo(x-k,ty+k);}else{g.moveTo(x-k,ty+k);g.lineTo(x+k,ty-k);g.moveTo(x-k*1.2,ty+k*1.2);g.lineTo(x-k*.6,ty+k*1.2);}g.stroke();};
    let x=bx+rb+2*d;
    if(a.t==='note'){box.xe=x;box.ye=ty;btn(x,'e');x+=rb*2+4*d;}
    box.xb=x;box.yb=ty;box.rb=rb;btn(x,'x');}
  if(a.id&&!a.demo)P.annBox.push(box);
}
// 作用格（三面觀時是點選的那一面）
function actPane(){return PANES.find(P=>S.tri?P.v===S.act:P.ci===S.ac)||PANES[0];}
// 斜切與拉直（V5.0）：同一層還要同一個框架／同一條路徑才算
const kSame=(k,P)=>!k.mp||!!(window.MPR&&MPR.sameSnap(P.v,k.mp));
function isKey(P){if(P.v==='3d')return false;const s=sliceOf(P.v),c=cid();return KEYS.some(k=>k.cid===c&&k.v===P.v&&k.s===s&&kSame(k,P));}
function draw(P,g,T,d){
  P.el.classList.toggle('inv',!!S.inv);
  P.annBox=[];
  if(pend&&(!PANES.includes(pend.P)||pend.P===P&&(pend.cid!==cid()||pend.s!==sliceOf(P.v))))pend=null;
  if(hidden())return;
  const W=P.cv.width,H=P.cv.height;
  g.save();g.font=`${12*d}px system-ui,-apple-system,"PingFang TC",sans-serif`;
  for(const a of visible(P)){drawOne(P,g,T,d,a,W,H);g.font=`${12*d}px system-ui,-apple-system,"PingFang TC",sans-serif`;}
  if(pend&&pend.P===P&&draft!==pend)drawOne(P,g,T,d,pend,W,H);
  if(draft&&draft.P===P)drawOne(P,g,T,d,draft,W,H);
  const k=isKey(P);
  if(k){g.font=`700 ${17*d}px system-ui,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.lineWidth=3*d;g.strokeStyle='rgba(0,0,0,.8)';g.strokeText('★',W/2+24*d,13*d);g.fillStyle='#ffd23f';g.fillText('★',W/2+24*d,13*d);}
  g.restore();
  if(P===actPane()){const b=$('#keyBtn');if(b)b.setAttribute('aria-pressed',String(k));}
}
function drag(P,st,r,e){
  if(!P.tf)return;  // 這一格還在載入、還沒畫過
  const p=toImg(P,e.clientX-r.left,e.clientY-r.top);
  if(!draft){selId=0;
    if(pend&&pend.P===P&&pend.t===S.tool){draft=pend;if(pend.t==='cobb')pend.c=toImg(P,st.x0-r.left,st.y0-r.top);}
    else{pend=null;draft={id:0,cid:cid(),v:P.v,s:sliceOf(P.v),t:drawing()?S.tool:'ruler',a:toImg(P,st.x0-r.left,st.y0-r.top),b:p,P};}}
  if(draft===pend){if(draft.t==='ang')draft.c=p;else draft.d=p;}else draft.b=p;
  renderAll();
}
function big(P,p,q,both){const T=P.tf,d=DPR(),dx=(q[0]-p[0])*T.kx,dy=(q[1]-p[1])*T.ky;return both?Math.abs(dx)>=4*d&&Math.abs(dy)>=4*d:Math.hypot(dx,dy)>=4*d;}
function finish(a){delete a.P;a.id=++seq;ANN.push(a);selId=0;save();return a;}
function commit(ok){
  const D=draft;draft=null;
  if(D&&D===pend){
    if(ok&&(D.t==='ang'||big(D.P,D.c,D.d))){pend=null;finish(D);}
    else if(D.t==='cobb'){delete D.c;delete D.d;}
  }else if(D&&ok&&big(D.P,D.a,D.b,D.t==='roi')){
    if(D.t==='ang'||D.t==='cobb'){pend=D;toast(D.t==='ang'?'再點第三點（或拖過去）完成角度':'再畫第二條線完成 Cobb 角');}
    else{const P=D.P;finish(D);if(D.t==='note')edit(D,P,true);}
  }
  renderAll();
}
// 三點角：滑鼠移動時預覽第二臂
function hover(P,cx,cy){if(pend&&!draft&&pend.P===P&&pend.t==='ang'&&P.tf){pend.c=toImg(P,cx,cy);renderAll();}}
function cancel(){if(draft){if(draft===pend&&draft.t==='cobb'){delete pend.c;delete pend.d;}draft=null;renderAll();}}
function del(id){const k=ANN.findIndex(a=>a.id===id);if(k>=0)ANN.splice(k,1);if(selId===id)selId=0;save();renderAll();}
function segDist(X,Y,p,q){const vx=q[0]-p[0],vy=q[1]-p[1],L2=vx*vx+vy*vy||1,t=clamp(((X-p[0])*vx+(Y-p[1])*vy)/L2,0,1);return Math.hypot(X-p[0]-t*vx,Y-p[1]-t*vy);}
// 點一下：命中標籤或線就選取，點 × 刪除、✎ 改字；註記工具點空白處放文字；三點角點第三點完成。回傳 true 表示這一下被用掉了
function tap(P,cx,cy){
  if(hidden()||!P.annBox)return false;
  const d=DPR(),X=cx*d,Y=cy*d,tol=(coarse()?14:9)*d;
  if(pend&&pend.P===P&&pend.t==='ang'&&S.tool==='ang'){pend.c=toImg(P,cx,cy);const a=pend;pend=null;finish(a);renderAll();return true;}
  for(const b of P.annBox){
    if(b.rb&&Math.hypot(X-b.xb,Y-b.yb)<=b.rb+4*d){del(b.id);return true;}
    if(b.xe&&Math.hypot(X-b.xe,Y-b.ye)<=b.rb+4*d){const a=ANN.find(q=>q.id===b.id);if(a)edit(a,P,false);return true;}}
  let hit=0,best=tol;
  for(const b of P.annBox){
    if(b.w&&X>=b.x&&X<=b.x+b.w&&Y>=b.y&&Y<=b.y+b.h){hit=b.id;best=0;break;}
    let dist=1e9;
    for(const [p,q] of b.segs)dist=Math.min(dist,segDist(X,Y,p,q));
    if(b.ell){const [A,B]=b.ell,mx=(A[0]+B[0])/2,my=(A[1]+B[1])/2,rx=Math.abs(B[0]-A[0])/2||1,ry=Math.abs(B[1]-A[1])/2||1;dist=Math.abs(Math.hypot((X-mx)/rx,(Y-my)/ry)-1)*Math.min(rx,ry);}
    if(dist<best){best=dist;hit=b.id;}
  }
  if(hit){selId=selId===hit?0:hit;renderAll();return true;}
  if(selId){selId=0;renderAll();return false;}
  if(S.tool==='note'&&P.tf){const p=toImg(P,cx,cy),a=finish({id:0,cid:cid(),v:P.v,s:sliceOf(P.v),t:'note',a:p,b:p,txt:''});edit(a,P,true);renderAll();return true;}
  return false;
}
/* 註記文字框：放在 body，不吃到影像區的方向鍵 */
function closeEd(){const e=$('#pacsEd');if(e)e.remove();}
function edit(a,P,isNew){
  closeEd();if(!P.tf)return;
  const r=P.cv.getBoundingClientRect(),T=P.tf,d=DPR(),x=r.left+(T.ox+a.b[0]*T.kx)/d,y=r.top+(T.oy+a.b[1]*T.ky)/d,arrow=isArrow(a,T,d);
  const e=document.createElement('div');e.id='pacsEd';e.setAttribute('role','group');e.setAttribute('aria-label','註記文字');
  e.innerHTML=`<input type="text" maxlength="60" enterkeyhint="done" aria-label="註記文字" placeholder="${arrow?'文字（留空只留箭頭）':'註記文字'}"><button type="button" data-k="ok">確定</button><button type="button" data-k="no">取消</button>`;
  document.body.appendChild(e);
  const inp=e.querySelector('input');inp.value=a.txt||'';
  const w=e.offsetWidth,h=e.offsetHeight;
  e.style.left=clamp(x-w/2,8,innerWidth-w-8)+'px';e.style.top=(y+14+h<innerHeight-8?y+14:Math.max(8,y-14-h))+'px';
  const done=ok=>{const v=inp.value.trim();closeEd();
    if(ok)a.txt=v;
    if(!a.txt&&!arrow){del(a.id);return;}
    save();renderAll();$('#stage').focus({preventScroll:true});};
  inp.addEventListener('keydown',ev=>{ev.stopPropagation();if(ev.key==='Enter'&&!ev.isComposing){ev.preventDefault();done(true);}else if(ev.key==='Escape'){ev.preventDefault();done(false);}});
  e.querySelector('[data-k="ok"]').onclick=()=>done(true);e.querySelector('[data-k="no"]').onclick=()=>done(false);
  if(isNew||!coarse())inp.focus({preventScroll:true});
}
function setTool(k){pend=null;draft=null;S.tool=k;syncUI();renderAll();}
function clearAll(){const n=ANN.filter(a=>!a.demo).length;for(let i=ANN.length-1;i>=0;i--)if(!ANN[i].demo)ANN.splice(i,1);selId=0;draft=null;pend=null;closeEd();save();renderAll();toast(n?`已清除 ${n} 個測量與註記`:'沒有測量或註記');}
// 基礎概念的示範標註（藍色、不存檔、不能選）：list 內每筆 {t,a,b,c,d}，放在作用格目前的層
function demo(list){
  for(let i=ANN.length-1;i>=0;i--)if(ANN[i].demo)ANN.splice(i,1);
  if(list)for(const x of list){const v=x.v||curV();ANN.push(Object.assign({id:0,demo:true,cid:cid(),v,s:sliceOf(v)},x));}
  renderAll();
}
/* 關鍵影像 */
function cname(c){const m=(typeof META!=='undefined'&&META&&META.cases||[]).find(x=>x.id===c);return m?thName(m):c;}
function thumb(P){
  // 先同步重畫這一格（畫布可能剛被清空、等下一個 frame 才畫），再只裁影像範圍、不含黑邊
  try{if(typeof drawPane0==='function'){if(typeof setLUT==='function')setLUT();drawPane0(P);}const W=P.cv.width,H=P.cv.height,T=P.tf;
    let x0=0,y0=0,x1=W,y1=H;if(T){x0=Math.max(0,T.ox);y0=Math.max(0,T.oy);x1=Math.min(W,T.ox+T.w*T.kx);y1=Math.min(H,T.oy+T.h*T.ky);}
    if(x1-x0<2||y1-y0<2){x0=0;y0=0;x1=W;y1=H;}
    const c=document.createElement('canvas'),k=Math.min(1,96/Math.max(x1-x0,y1-y0));c.width=Math.max(1,Math.round((x1-x0)*k));c.height=Math.max(1,Math.round((y1-y0)*k));
    c.getContext('2d').drawImage(P.cv,x0,y0,x1-x0,y1-y0,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.7);}catch(e){return '';}
}
function toggleKey(){
  if(hidden())return;const P=actPane();if(!P)return;
  if(P.v==='3d'){toast('3D 不能標記關鍵影像；可用匯出 PNG');return;}
  inCell(P.ci,()=>{if(!cs())return;
    const s=sliceOf(P.v),c=cid(),i=KEYS.findIndex(k=>k.cid===c&&k.v===P.v&&k.s===s&&kSame(k,P)),mp=P.v in VN?null:(window.MPR?MPR.snap(P.v):null);
    if(!(P.v in VN)&&!mp){toast('這個畫面不能標記關鍵影像');return;}
    if(i>=0){KEYS.splice(i,1);toast('已取消關鍵影像');}
    else{KEYS.push({cid:c,v:P.v,s,n:dimsOf(P.v,cs()).n,W:S.W,L:S.L,win:S.win,thk:S.thk,proj:S.proj,th:thumb(P),...(mp?{mp}:{})});toast('已標記關鍵影像（左側序列最下方）');}});
  saveK();buildKeys();renderAll();
}
const kText=k=>k.v==='cpr'?`拉直 ${k.mp&&k.mp.name||''} ${k.s*(window.MPR?MPR.CPR_STEP:5)}°`:`${VN[k.v]||(window.MPR&&MPR.NAME[k.v])||k.v} ${k.s+1}/${k.n||'?'}`;
function buildKeys(){
  const box=$('#klist');
  if(box){
    box.innerHTML=`<div class="kh">關鍵影像${KEYS.length?`<small>${KEYS.length}</small>`:''}</div>`+(KEYS.length?KEYS.map((k,i)=>`<div class="ki"><button type="button" class="kj" data-i="${i}" title="跳到這一張"><img src="${k.th||''}" alt=""><span><b>${cname(k.cid)}</b><small>${kText(k)}</small></span></button><button type="button" class="kx" data-i="${i}" aria-label="移除這張關鍵影像" title="移除">×</button></div>`).join(''):'<p class="kn">工具列 ★ 把這一層標成關鍵影像</p>');
    box.querySelectorAll('.kj').forEach(b=>{b.onclick=()=>jump(+b.dataset.i);});
    box.querySelectorAll('.kx').forEach(b=>{b.onclick=()=>{KEYS.splice(+b.dataset.i,1);saveK();buildKeys();renderAll();};});
  }
  const sel=$('#keySel');
  if(sel)sel.innerHTML=`<option value="">★ ${KEYS.length?KEYS.length+' 張':'關鍵'} ▾</option>`+(KEYS.length?KEYS.map((k,i)=>`<option value="${i}">${cname(k.cid)}・${kText(k)}</option>`).join(''):'<option value="" disabled>還沒有：按 ★ 標記這一層</option>');
}
async function jump(i){
  const k=KEYS[i];if(!k)return;
  if(hidden()){toast('測驗中不能跳到關鍵影像');return;}
  stop();pend=null;draft=null;selId=0;closeEd();
  if((S.tour>=0||S.demo)&&typeof endTour==='function')endTour();
  if(k.cid!==S.id){await switchCase(k.cid,true);if(S.id!==k.cid||!cs())return;}
  if(!cs())return;
  if(S.tri&&!k.mp)S.act=k.v;else{S.tri=false;S.view=k.v;}
  if(k.mp&&window.MPR)MPR.restore(k.v,k.mp);
  setSlice(k.v,k.s);S.thk=k.thk;S.proj=k.proj||'avg';S.W=k.W;S.L=k.L;S.win=k.win;if(k.win)S.pwin=k.win;
  setLUT();layoutPanes();syncUI();renderAll();
}
/* 匯出：作用格影像＋標註＋四角資訊合成一張 PNG */
function exportPng(){
  if(hidden())return;const P=actPane();if(!P||!(P.tf||P.v==='3d'))return;
  inCell(P.ci,()=>{if(!cs())return;
    const W=P.cv.width,H=P.cv.height,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
    g.drawImage(P.cv,0,0);
    const pr=P.el.getBoundingClientRect(),d=W/pr.width;
    for(const el of P.el.querySelectorAll('.cn.tl,.cn.br,.cn.bl .wl,.ori')){
      const t=el.innerText.trim();if(!t)continue;const st=getComputedStyle(el);if(st.display==='none'||st.visibility==='hidden')continue;
      const r=el.getBoundingClientRect(),fs=parseFloat(st.fontSize)||12,lh=parseFloat(st.lineHeight)||fs*1.3;
      const al=el.matches('.ori')?'center':el.closest('.br')?'right':'left';
      g.font=`${st.fontWeight} ${fs*d}px ${st.fontFamily}`;g.textAlign=al;g.textBaseline='middle';
      const x=((al==='right'?r.right:al==='center'?(r.left+r.right)/2:r.left)-pr.left)*d;
      t.split('\n').forEach((s,i)=>{const y=(r.top-pr.top+lh*(i+.5))*d;g.lineWidth=3*d;g.strokeStyle=S.inv?'rgba(255,255,255,.85)':'rgba(0,0,0,.85)';g.strokeText(s,x,y);g.fillStyle=st.color;g.fillText(s,x,y);});
    }
    let url;try{url=c.toDataURL('image/png');}catch(e){toast('匯出失敗');return;}
    showExp(url,`CT_${cname(cid())}_${P.v==='3d'?'3D_'+(P.wl.textContent.split('・')[1]||''):(VN[P.v]||P.v)+(sliceOf(P.v)+1)}.png`.replace(/[\\/:*?"<>|\s]+/g,'_'));
  });
}
function showExp(url,name){
  let dl=$('#pacsExp');
  if(!dl){dl=document.createElement('dialog');dl.id='pacsExp';dl.setAttribute('closedby','any');dl.setAttribute('aria-labelledby','pacsExpH');
    dl.innerHTML='<h3 id="pacsExpH">匯出影像</h3><img alt="匯出的影像"><p>手機長按圖片、電腦按右鍵「另存圖片」；也可以按下載（有些環境會擋下載）。</p><div class="row"><a class="tbtn" download>下載 PNG</a><button type="button" class="tbtn" data-k="x">關閉</button></div>';
    document.body.appendChild(dl);
    dl.querySelector('[data-k="x"]').onclick=()=>dl.close();
    if(!('closedBy' in HTMLDialogElement.prototype))dl.addEventListener('click',e=>{if(e.target!==dl)return;const r=dl.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dl.close();});
    dl.addEventListener('close',()=>{$('#stage').focus({preventScroll:true});});}
  dl.querySelector('img').src=url;const a=dl.querySelector('a');a.href=url;a.download=name;
  dl.showModal();
}
/* 分格：每格有自己的組別、切面、層位、縮放、調窗與厚度；S.ac 是作用格，S.ctx 是目前繪製或操作的格 */
const CK=['id','view','cur','zoom','panX','panY','W','L','win','pwin','thk','proj'],XYZ=['x','y','z'];
const LAYN={'1x1':1,'1x2':2,'2x2':4};
// 頭部組沒有共同椎體時，用宿主在 meta 的 lm（顱頂、蝶鞍、枕骨大孔）對齊；順序由上往下
const VERT=['lm_top','lm_sella','lm_fm'].concat(['C1','C2','C3','C4','C5','C6','C7','T1','T2','T3','T4','T5','T6','T7','T8','T9','T10','T11','T12','L1','L2','L3','L4','L5','S1'].map(k=>'vertebrae_'+k));
let lastCells=null,lastAc=-1,lc=null;
function cellify(){
  const keys=CK.filter(k=>k!=='id'||'id' in S),c={};
  for(const k of keys)c[k]=S[k];
  S.cells=[c];S.ac=0;S.ctx=0;S.lay='1x1';S.zoomed=null;S.syncS=true;S.syncW=false;S.syncZ=false;
  for(const k of keys)Object.defineProperty(S,k,{get(){return S.cells[S.ctx][k];},set(v){S.cells[S.ctx][k]=v;},enumerable:true,configurable:true});
}
const caseOf=c=>'id' in c?CASES[c.id]:cs();
const ready=()=>S.cells.some(caseOf);
function inCell(ci,f){const o=S.ctx;S.ctx=ci;try{return f();}finally{S.ctx=o;}}
function each(f){S.cells.forEach((c,i)=>inCell(i,f));}
const ids=()=>new Set(S.cells.concat(S.zoomed?S.zoomed.cells:[]).map(c=>c.id));
function markCur(){lastCells=S.cells;lastAc=S.ac;lc=Object.assign({},S.cells[S.ac].cur);}
// 兩組共有、沒碰到掃描邊界的椎體中心
function vcent(C){
  if(C.vc)return C.vc;const o=Object.assign({},C.m.lm||{}),pres=new Set(C.m.present);
  for(const k of VERT){const i=KEY2I[k];if(!i||!pres.has(i))continue;const r=C.m.zrange[i];if(r&&r[0]>0&&r[1]<C.Z-1)o[k]=(r[0]+r[1])/2;}
  return C.vc=o;
}
function pairs(A,B){const a=vcent(A),b=vcent(B);return VERT.filter(k=>k in a&&k in b).map(k=>[a[k],b[k]]);}
function mapZ(A,B,z){
  const p=pairs(A,B);if(!p.length)return null;
  const r=A.sp[2]/B.sp[2],e=p[p.length-1];
  if(z<=p[0][0])return p[0][1]+(z-p[0][0])*r;
  if(z>=e[0])return e[1]+(z-e[0])*r;
  for(let i=1;i<p.length;i++)if(z<=p[i][0])return p[i-1][1]+(z-p[i-1][0])/(p[i][0]-p[i-1][0])*(p[i][1]-p[i-1][1]);
  return null;
}
function push(c,a,ax){
  const A=caseOf(a),B=caseOf(c);if(!A||!B)return;
  if(A===B){for(const k of ax)c.cur[k]=a.cur[k];c.oob=false;c.nosync=false;return;}
  if(!pairs(A,B).length){c.nosync=true;c.oob=false;return;}
  c.nosync=false;
  if(ax.includes('z')){const r=Math.round(mapZ(A,B,a.cur.z));c.oob=r<0||r>B.Z-1;c.cur.z=clamp(r,0,B.Z-1);}
  if(ax.includes('x'))c.cur.x=clamp(Math.round((a.cur.x-A.X/2)*A.sp[0]/B.sp[0]+B.X/2),0,B.X-1);
  if(ax.includes('y'))c.cur.y=clamp(Math.round((a.cur.y-A.Y/2)*A.sp[1]/B.sp[1]+B.Y/2),0,B.Y-1);
}
function syncCells(){
  if(S.cells.length<2||S.tri){lastCells=null;return;}
  const a=S.cells[S.ac];if(!caseOf(a))return;
  for(const c of S.cells){if(c===a)continue;
    if(S.syncW){c.W=a.W;c.L=a.L;c.win=a.win;c.pwin=a.pwin;}
    if(S.syncZ){c.zoom=a.zoom;c.panX=a.panX;c.panY=a.panY;}}
  if(!S.syncS){lastCells=null;for(const c of S.cells){c.oob=false;c.nosync=false;}return;}
  if(lastCells!==S.cells||lastAc!==S.ac){markCur();return;}
  const ax=XYZ.filter(k=>a.cur[k]!==lc[k]);if(!ax.length)return;
  for(const c of S.cells)if(c!==a)push(c,a,ax);
  lc=Object.assign({},a.cur);
}
function setSync(k){
  S['sync'+k]=!S['sync'+k];
  if(k==='S'&&S.syncS){const a=S.cells[S.ac];for(const c of S.cells)if(c!==a)push(c,a,XYZ);markCur();}
  sync();renderAll();
}
function focus(P){
  const c=S.cells[P.ci];if(!c||!caseOf(c))return false;
  if(S.ac!==P.ci){const pid=S.id;S.ac=S.ctx=P.ci;c.oob=false;c.nosync=false;markCur();
    if(S.id!==pid){S.sel=null;showCard();buildTour();buildList();if(window.QZ)QZ.panel();}
    syncUI();renderAll();}
  return true;
}
function blank(P,t){const g=P.cv.getContext('2d'),W=P.cv.width,H=P.cv.height,d=DPR();P.annBox=[];g.setTransform(1,0,0,1,0,0);g.fillStyle='#000';g.fillRect(0,0,W,H);g.fillStyle='#9aa0a6';g.font=`${13*d}px system-ui,-apple-system,"PingFang TC",sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(t,W/2,H/2);}
function over(P){if(S.cells.length>1&&S.cells[P.ci].oob&&P.v==='ax')blank(P,'超出掃描範圍');}
function tag(mode){
  if(S.cells.length<2)return '';const c=S.cells[S.ctx];if(!('id' in c))return '';
  const m=cs().m;let t=mode==='min'?`${thName(m)}${m.age?' '+m.age+'Y':''}`:'';
  if(c.nosync&&S.syncS)t+=(t?'　':'')+'未同步（'+(typeof SYNCN==='string'?SYNCN:'無共同椎體')+'）';
  return t;
}
function toast(t){let e=$('#pacsToast');if(!e){e=document.createElement('div');e.id='pacsToast';e.setAttribute('role','status');$('#stage').appendChild(e);}e.textContent=t;e.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>{e.hidden=true;},2600);}
function plan(n,a){
  if(typeof PLAN==='function'){const r=PLAN(n,a);if(r)return r;}   // 宿主頁 PLAN 回 null＝走下面的預設
  if(!('id' in a)){const d=THKS[2],t=THKS[0];return n===2?[{thk:d},{thk:t}]:[{thk:d,view:'ax'},{thk:t,view:'ax'},{thk:d,view:'cor'},{thk:d,view:'sag'}];}
  const x=a.id[0],ce=x+'ce',nc=x+'nc',b=a.id===ce||a.id===nc?[ce,nc]:[a.id,ce];
  if(n===2)return b.map(id=>({id}));
  return LOWMEM()?[{id:b[0],view:'ax'},{id:b[1],view:'ax'},{id:b[0],view:'cor'},{id:b[1],view:'cor'}]:['fce','fnc','mce','mnc'].map(id=>({id,view:'ax'}));
}
const mk=(p,a)=>Object.assign({},a,{cur:Object.assign({},a.cur),zoom:1,panX:0,panY:0,proj:'avg',oob:false,nosync:false,fresh:true},p);
function place(c){
  if(!c.fresh)return;const B=caseOf(c);if(!B)return;c.fresh=false;
  const a=S.cells[S.ac];if('id' in c&&c.id!==a.id)c.cur={x:B.X>>1,y:B.Y>>1,z:B.Z>>1};
  if(c!==a)push(c,a,XYZ);
}
async function loadCells(){
  const cells=S.cells;
  for(const c of cells){
    if('id' in c&&!CASES[c.id]){
      try{await loadCase(c.id);}catch(e){c.id=(cells[S.ac]||cells[0]).id;$('#loading').hidden=true;toast('這一組載入失敗，改放目前組別');}
      if(S.cells!==cells)return;
    }
    place(c);
  }
  if('id' in cells[0])evict();
  markCur();renderAll();
}
function setLay(k){
  cancel();S.zoomed=null;
  const a=S.cells[S.ac],old=S.cells;a.oob=false;
  if(S.tri)S.view=S.act;
  if(k==='tri'){S.cells=[a];S.ac=S.ctx=0;S.lay='1x1';S.act=a.view;S.tri=true;S.fromTri=false;layoutPanes();loadCells();return;}
  S.tri=false;S.fromTri=false;
  const n=LAYN[k];let out;
  if(n===1)out=[a];
  else if(old.length>1){
    const keep=old.length<=n?old.slice():[a].concat(old.filter(c=>c!==a)).slice(0,n),low='id' in a&&LOWMEM();
    out=keep.concat(plan(n,a).slice(keep.length).map((p,j)=>mk(low?Object.assign({},p,{id:keep[(keep.length+j)%keep.length].id}):p,a)));
  }else{
    const P=plan(n,a);let i=P.findIndex(p=>'id' in a?p.id===a.id:p.thk===a.thk);if(i<0)i=0;
    out=P.map((p,j)=>j===i?a:mk(p,a));
  }
  S.cells=out;S.ac=S.ctx=out.indexOf(a);S.lay=k;layoutPanes();loadCells();
}
function toSingle(){if(S.cells.length<2&&!S.zoomed)return;const a=S.cells[S.ac];S.cells=[a];S.ac=S.ctx=0;S.lay='1x1';S.zoomed=null;a.oob=false;}
const snapLay=()=>({cells:S.cells,ac:S.ac,lay:S.lay,zoomed:S.zoomed});
function restoreLay(o){S.cells=o.cells;S.ac=S.ctx=o.ac;S.lay=o.lay;S.zoomed=o.zoomed;}
// 換組後：有別格可對照就對到同一解剖位置
function placed(cell){
  if(S.cells.length<2||!S.syncS){return;}
  const ref=S.cells.find(c=>c!==cell&&caseOf(c));
  if(ref){push(cell,ref,XYZ);cell.oob=false;cell.nosync=false;}
  markCur();
}
function dbl(P){
  if(S.cells.length>1){const a=S.cells[P.ci];S.zoomed={cells:S.cells,ac:P.ci,lay:S.lay};S.cells=[a];S.ac=S.ctx=0;S.lay='1x1';layoutPanes();return true;}
  if(S.zoomed){restoreLay(Object.assign({},S.zoomed,{zoomed:null}));layoutPanes();return true;}
  return false;
}
function dragThumbs(){document.querySelectorAll('#slist .th').forEach(b=>{b.ondragstart=e=>{e.dataTransfer.setData('text/plain',b.dataset.id);e.dataTransfer.effectAllowed='copy';};});}
function dropZone(P){
  const el=P.el;
  el.addEventListener('dragover',e=>{if(hidden())return;e.preventDefault();e.dataTransfer.dropEffect='copy';el.classList.add('drop');});
  el.addEventListener('dragleave',e=>{if(!el.contains(e.relatedTarget))el.classList.remove('drop');});
  el.addEventListener('drop',e=>{e.preventDefault();el.classList.remove('drop');if(hidden())return;const v=e.dataTransfer.getData('text/plain');if(!v||!focus(P))return;if(typeof switchCase==='function')switchCase(v);else setThk(v);});
}
/* 播放 */
function tick(t){
  if(!playing)return;
  if(!cs()){requestAnimationFrame(tick);return;}
  let dt=t-lastT;lastT=t;if(dt>500)dt=0;
  acc+=dt*fps/1000;const n=Math.floor(acc);
  if(n){acc-=n;const v=curV(),N=dimsOf(v,cs()).n;setSlice(v,(sliceOf(v)+n)%N);renderAll();}
  requestAnimationFrame(tick);
}
function setPlay(on){if(on===playing)return;playing=on;acc=0;if(on){lastT=performance.now();requestAnimationFrame(tick);}sync();}
function stop(){setPlay(false);}function sync(){
  const b=$('#playBtn');if(!b)return;
  b.innerHTML=icon(playing?IC2.pause:IC2.play)+(playing?'暫停':'播放');b.setAttribute('aria-pressed',String(playing));
  $('#invBtn').setAttribute('aria-pressed',String(!!S.inv));mark('#measSeg',S.tool);mark('#projSeg',S.proj);$('#thkSel').value=String(S.thk);
  const ms=$('#measSel');if(ms)ms.value=drawing()?S.tool:'';
  if(!kNamed&&typeof META!=='undefined'&&META&&META.cases){kNamed=true;buildKeys();}  // init 時組別名稱還沒載入
  mark('#laySeg',S.tri?'tri':S.lay);$('#syncG').style.display=S.cells.length>1?'':'none';
  document.querySelectorAll('#syncSeg button').forEach(x=>x.setAttribute('aria-pressed',String(!!S['sync'+x.dataset.k])));
}
function setInv(on){S.inv=on;setLUT();sync();renderAll();}
const CSS=`#measSel,#keySel{display:none}.serOff #keySel{display:inline-block}
@media(max-width:640px){#measSeg{display:none}#measSel,#keySel{display:inline-block}}
.klist{border-top:1px solid var(--line);margin-top:8px;padding-top:6px}.serOff .series .klist{display:none}
.klist .kh{font-size:12px;font-weight:600;color:var(--mute);margin:0 0 6px;display:flex;gap:6px;align-items:center}.klist .kh small{background:var(--chip);border:1px solid var(--line);border-radius:9px;padding:0 6px;color:var(--ink)}
.klist .kn{font-size:12px;color:var(--mute);margin:0}
.klist .ki{display:flex;align-items:stretch;gap:4px;margin-bottom:6px}
.klist .kj{flex:1;min-width:0;display:flex;gap:8px;align-items:center;text-align:left;border:1px solid var(--line);background:var(--chip);color:var(--ink);border-radius:8px;padding:4px;cursor:pointer;font:inherit}
.klist .kj:hover{border-color:var(--acc)}.klist .kj img{width:44px;height:44px;object-fit:contain;background:#000;border-radius:4px;flex:none}
.klist .kj span{display:flex;flex-direction:column;min-width:0;font-size:12px;line-height:1.35}.klist .kj b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.klist .kj small{color:var(--mute)}
.klist .kx{flex:none;width:28px;border:1px solid var(--line);background:var(--chip);color:var(--mute);border-radius:8px;cursor:pointer;font-size:16px}.klist .kx:hover{color:var(--warn);border-color:var(--warn)}
#pacsEd{position:fixed;z-index:60;display:flex;gap:4px;padding:6px;background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.35)}
#pacsEd input{font-size:16px;width:min(220px,56vw);padding:4px 8px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink)}
#pacsEd button{font:inherit;font-size:13px;padding:4px 10px;border-radius:6px;border:1px solid var(--line);background:var(--chip);color:var(--ink);cursor:pointer}#pacsEd [data-k="ok"]{background:var(--acc);color:var(--accInk);border-color:var(--acc)}
#pacsExp{max-width:min(720px,calc(100vw - 32px));max-height:calc(100dvh - 32px);padding:14px;border:1px solid var(--line);border-radius:12px;background:var(--panel);color:var(--ink)}
#pacsExp::backdrop{background:rgba(0,0,0,.6)}#pacsExp h3{margin:0 0 8px;font-size:15px}
#pacsExp img{display:block;max-width:100%;max-height:60dvh;margin:0 auto;background:#000;border-radius:6px}
#pacsExp p{font-size:12px;color:var(--mute);margin:8px 0}#pacsExp .row{display:flex;gap:8px;justify-content:flex-end}#pacsExp .tbtn{text-decoration:none}`;
function init(){
  cellify();
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  load();
  segBtns('#laySeg',[['1x1','1×1'],['1x2','1×2'],['2x2','2×2'],['tri','三面']],setLay);
  document.querySelectorAll('#laySeg button').forEach(b=>{b.setAttribute('data-lock','');});
  $('#syncSeg').innerHTML=[['S','翻層'],['W','調窗'],['Z','縮放']].map(([k,t])=>`<button data-k="${k}" data-lock title="各格同步${t}">${t}</button>`).join('');
  document.querySelectorAll('#syncSeg button').forEach(b=>{b.onclick=()=>setSync(b.dataset.k);});
  const pick=k=>{if(k==='clear')clearAll();else if(k)setTool(S.tool===k?'ptr':k);};
  segBtns('#measSeg',[['ruler','尺',IC2.ruler],['roi','ROI',IC2.roi],['ang','角度',IC2.ang],['cobb','Cobb',IC2.cobb],['note','註記',IC2.note],['clear','清除',IC2.clear]],pick);
  document.querySelectorAll('#measSeg button').forEach(b=>{b.setAttribute('data-lock','');});
  const TT={ruler:'按住拖曳量長度',roi:'按住拖曳拉出橢圓，看平均 HU±SD 與面積',ang:'三點角：拖出第一臂到頂點，再點第三點',cobb:'Cobb 角：畫兩條線（例如兩個終板），量兩線夾角',note:'拖曳畫箭頭（放開可加字）；點一下只放文字',clear:'刪掉所有測量與註記'};
  for(const k in TT)$(`#measSeg [data-k="${k}"]`).title=TT[k];
  const ms=document.createElement('select');ms.id='measSel';ms.setAttribute('data-lock','');ms.setAttribute('aria-label','測量與註記工具');
  ms.innerHTML='<option value="">測量 ▾</option>'+Object.entries(TOOLS).map(([k,t])=>`<option value="${k}">${t}</option>`).join('')+'<option value="clear">清除全部</option>';
  ms.onchange=()=>{const k=ms.value;if(k==='clear'){clearAll();ms.value=drawing()?S.tool:'';}else setTool(k||'ptr');};
  $('#measSeg').after(ms);
  const tg=document.createElement('span');tg.className='tg';
  tg.innerHTML=`<span class="lbl">影像</span><span class="seg"><button type="button" id="keyBtn" data-lock aria-pressed="false" title="把這一層標成關鍵影像（再按一次取消）">${icon(IC2.star)}關鍵</button><button type="button" id="expBtn" data-lock title="匯出作用格影像（含標註與四角資訊）">${icon(IC2.exp)}匯出</button></span><select id="keySel" data-lock aria-label="關鍵影像清單"></select>`;
  $('#measSeg').closest('.tg').after(tg);
  $('#keyBtn').onclick=toggleKey;$('#expBtn').onclick=exportPng;
  const ks=$('#keySel');ks.onchange=()=>{const v=ks.value;ks.value='';if(v!=='')jump(+v);};
  const kl=document.createElement('div');kl.id='klist';kl.className='klist';kl.setAttribute('aria-label','關鍵影像');$('#slist').after(kl);
  buildKeys();
  const iv=$('#invBtn');iv.innerHTML=icon(IC2.inv)+'反相';iv.onclick=()=>setInv(!S.inv);
  $('#playBtn').onclick=()=>setPlay(!playing);
  const fs=$('#fpsSel');fs.innerHTML=[2,5,10,15,20,30].map(n=>`<option value="${n}">${n} 層/秒</option>`).join('');fs.value=String(fps);fs.onchange=e=>{fps=+e.target.value;};
  segBtns('#projSeg',[['avg','平均'],['mip','MIP']],k=>{S.proj=k;if(k==='mip'&&S.thk<=(typeof MIPMIN!=='undefined'?MIPMIN:THKS[0]))S.thk=10;renderAll();});
  document.querySelectorAll('#projSeg button').forEach(b=>{b.setAttribute('data-lock','');});
  $('#projSeg [data-k="avg"]').title='厚度內的層取平均';$('#projSeg [data-k="mip"]').title='厚度內的層取最大值';
  const ts=$('#thkSel');ts.innerHTML=THKS.map(n=>`<option value="${n}">${n} mm</option>`).join('');ts.onchange=e=>setThk(e.target.value);
  sync();
}
// Esc：先取消草稿、未完成的角度或選取；用掉回傳 true
function esc(){if(draft){cancel();return true;}if(pend){pend=null;renderAll();return true;}if(selId){selId=0;renderAll();return true;}return false;}
function key(e){
  if((e.key==='Delete'||e.key==='Backspace')&&selId){e.preventDefault();del(selId);return;}
  if(e.key===' '&&!(e.target&&e.target.closest&&e.target.closest('button,a,summary'))){e.preventDefault();if(!$('#playBtn').disabled)setPlay(!playing);}
}
// 測驗開始：停播放、回指標、關反相（測驗結束由 quiz.js 還原反相）
function quizStart(){stop();toSingle();selId=0;draft=null;pend=null;closeEd();S.tool='ptr';S.inv=false;S.proj='avg';setLUT();syncUI();}
function tourStep(){stop();toSingle();S.inv=false;S.proj='avg';setLUT();}
window.PACS={init,sync,draw,drag,commit,cancel,tap,hover,drawing,esc,key,stop,quizStart,tourStep,demo,jump,buildKeys,toggleKey,exportPng,ann:ANN,keys:KEYS,inCell,each,focus,dbl,ready,syncCells,tag,over,blank,dropZone,dragThumbs,ids,toast,toSingle,snapLay,restoreLay,placed,setLay};
})();
