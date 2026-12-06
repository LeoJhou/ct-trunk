/* 斜切面（oblique MPR）與沿血管拉直（curved MPR）：頭部 V3.3 起、軀幹 V4.9 起共用，兩邊檔案一致。
   頭部各組（a1、t1、h1）的預設斜面與拉直路徑內建在下面；其他頁用 MPR.addCase(id,{presets,cpr,preset}) 註冊自己的組，頭部不會多出選項。
   座標：體素 [x,y,z]（+x＝病人左、+y＝後、+z＝下），世界 mm＝體素×間距。
   每組一個斜切座標架 OB[id]：ex、ey、ez 三個正交單位向量＋中心 c（mm）。
   oax＝法線 ez、影像軸 ex/ey；ocor＝法線 ey、影像軸 ex/ez；osag＝法線 ex、影像軸 ey/ez。座標架是單位矩陣時和標準三切面一模一樣。 */
"use strict";
window.MPR=(()=>{
const STD={ax:1,cor:1,sag:1};
const OBV={oax:1,ocor:1,osag:1};
const COLV={oax:'#ffb84d',ocor:'#5aa8ff',osag:'#7ee08a'};
const NAME={oax:'斜軸切面',ocor:'斜冠狀面',osag:'斜矢狀面',cpr:'拉直血管'};
const SHORTN={ax:'軸',cor:'冠',sag:'矢',oax:'斜軸',ocor:'斜冠',osag:'斜矢',cpr:'拉直'};
const CPR_STEP=5,CPR_N=36;          // 拉直影像繞中心線旋轉：36 步 × 5°（0–175°）
const MAXPX=640;                    // 斜切影像最長邊（px），超過就放大像素
let FAST=false;                     // 拖曳旋轉時：最近鄰取樣、厚層步距加倍

/* ---------- 向量 ---------- */
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.hypot(a[0],a[1],a[2]);
const nrm=a=>{const l=len(a)||1;return [a[0]/l,a[1]/l,a[2]/l];};
// 繞單位軸 a 轉 th（Rodrigues）
const rot=(v,a,th)=>{const c=Math.cos(th),s=Math.sin(th),k=dot(a,v)*(1-c),x=cross(a,v);return [v[0]*c+x[0]*s+a[0]*k,v[1]*c+x[1]*s+a[1]*k,v[2]*c+x[2]*s+a[2]*k];};
const ortho=(v,n)=>nrm(sub(v,mul(n,dot(v,n))));
// 三種建座標架（右手系，ex×ey＝ez）
function frameZ(ez,xh){ez=nrm(ez);let ex=sub(xh,mul(ez,dot(xh,ez)));if(len(ex)<0.2){xh=[0,1,0];ex=sub(xh,mul(ez,dot(xh,ez)));}ex=nrm(ex);return {ex,ey:cross(ez,ex),ez};}
function frameYZ(ey,zh){ey=nrm(ey);const ez=ortho(zh,ey);return {ex:cross(ey,ez),ey,ez};}
function frameXZ(ex,zh){ex=nrm(ex);const ez=ortho(zh,ex);return {ex,ey:cross(ez,ex),ez};}
// 3×3 對稱矩陣特徵向量（Jacobi）：回傳 [{val,vec}] 由大到小
function eig3(A){
  const a=A.map(r=>r.slice()),V=[[1,0,0],[0,1,0],[0,0,1]];
  for(let it=0;it<50;it++){
    let p=0,q=1;if(Math.abs(a[0][2])>Math.abs(a[p][q])){p=0;q=2;}if(Math.abs(a[1][2])>Math.abs(a[p][q])){p=1;q=2;}
    if(Math.abs(a[p][q])<1e-10)break;
    const th=(a[q][q]-a[p][p])/(2*a[p][q]),t=Math.sign(th||1)/(Math.abs(th)+Math.sqrt(th*th+1)),c=1/Math.sqrt(t*t+1),s=t*c;
    for(let k=0;k<3;k++){const x=a[k][p],y=a[k][q];a[k][p]=c*x-s*y;a[k][q]=s*x+c*y;}
    for(let k=0;k<3;k++){const x=a[p][k],y=a[q][k];a[p][k]=c*x-s*y;a[q][k]=s*x+c*y;}
    for(let k=0;k<3;k++){const x=V[k][p],y=V[k][q];V[k][p]=c*x-s*y;V[k][q]=s*x+c*y;}
  }
  return [0,1,2].map(i=>({val:a[i][i],vec:[V[0][i],V[1][i],V[2][i]]})).sort((x,y)=>y.val-x.val);
}
function pca(P){const n=P.length,m=[0,0,0];P.forEach(p=>{m[0]+=p[0];m[1]+=p[1];m[2]+=p[2];});m[0]/=n;m[1]/=n;m[2]/=n;
  const A=[[0,0,0],[0,0,0],[0,0,0]];P.forEach(p=>{const d=sub(p,m);for(let i=0;i<3;i++)for(let j=0;j<3;j++)A[i][j]+=d[i]*d[j];});
  const E=eig3(A);return {m,ax:E.map(e=>nrm(e.vec))};}

/* ---------- 每組的斜切座標架 ---------- */
const OB={};
const cur=()=>S.cur;
const spOf=C=>C.sp;
const v2mm=(C,x,y,z)=>[x*C.sp[0],y*C.sp[1],z*C.sp[2]];
function get(C){
  C=C||cs();let o=OB[C.id];
  if(!o){o=OB[C.id]={ex:[1,0,0],ey:[0,1,0],ez:[0,0,1],c:v2mm(C,S.cur.x,S.cur.y,S.cur.z),cv:null,rho:{},ver:1,G:{},cpr:null,ang:0,P:null};o.cv={...S.cur};}
  // 中心被別的操作（點選、跳到、換層）改動時，跟著 S.cur
  const k=S.cur;if(!o.cv||o.cv.x!==k.x||o.cv.y!==k.y||o.cv.z!==k.z){o.c=v2mm(C,k.x,k.y,k.z);o.cv={...k};}
  return o;
}
function axes(o,v){return v==='oax'?[o.ex,o.ey,o.ez]:v==='ocor'?[o.ex,o.ez,o.ey]:[o.ey,o.ez,o.ex];}
const isOb=v=>v in OBV;
const isStd=v=>v in STD;
function bump(o,C){o.ver++;o.G={};
  // 斜切面上的測量與註記依附舊的座標架，換了就清掉
  const A=PACS.ann;for(let i=A.length-1;i>=0;i--){const a=A[i];if(a.cid===C.id&&!(a.v in STD)&&!a.demo)A.splice(i,1);}}
function setCenterMM(C,o,p){
  o.c=p.slice();const k={x:Math.max(0,Math.min(C.X-1,Math.round(p[0]/C.sp[0]))),y:Math.max(0,Math.min(C.Y-1,Math.round(p[1]/C.sp[1]))),z:Math.max(0,Math.min(C.Z-1,Math.round(p[2]/C.sp[2])))};
  S.cur.x=k.x;S.cur.y=k.y;S.cur.z=k.z;o.cv={...k};}
function setFrame(C,F,c){const o=get(C);o.ex=F.ex;o.ey=F.ey;o.ez=F.ez;o.rho={};bump(o,C);if(c)setCenterMM(C,o,c);o.F0={ex:F.ex.slice(),ey:F.ey.slice(),ez:F.ez.slice(),c:o.c.slice()};}
function resetFrame(C){C=C||cs();if(!C)return;const o=get(C);o.ex=[1,0,0];o.ey=[0,1,0];o.ez=[0,0,1];o.rho={};o.F0=null;bump(o,C);}
// 關鍵影像 ★（V5.0）：斜切記框架、拉直記路徑；跳回時還原
const rhoEq=(a,b)=>{for(const k of new Set([...Object.keys(a||{}),...Object.keys(b||{})]))if(Math.abs((a[k]||0)-(b[k]||0))>1e-9)return false;return true;};
function snap(v,C){C=C||cs();const o=get(C);if(v==='cpr')return o.cpr&&o.P?{cpr:o.cpr,name:o.P.name}:null;
  return {ex:o.ex.slice(),ey:o.ey.slice(),ez:o.ez.slice(),rho:Object.assign({},o.rho),c:o.c.slice(),F0:o.F0||null};}
function sameSnap(v,m,C){C=C||cs();const o=C&&OB[C.id];if(!o||!m)return false;if(v==='cpr')return o.cpr===m.cpr;
  const e=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<1e-6);return e(o.ex,m.ex)&&e(o.ey,m.ey)&&e(o.ez,m.ez)&&rhoEq(o.rho,m.rho);}
function restore(v,m,C){C=C||cs();if(!C||!m)return;const o=get(C);
  if(v==='cpr'){if(o.cpr!==m.cpr)setCpr(m.cpr);return;}
  if(!sameSnap(v,m,C)){o.ex=m.ex.slice();o.ey=m.ey.slice();o.ez=m.ez.slice();o.rho=Object.assign({},m.rho);o.F0=m.F0;bump(o,C);}
  setCenterMM(C,o,m.c);}
// ↺ 第一層（V5.0）：斜切回到最後一次預設斜面或定長軸的框架（沒有就回正交），拉直回到旋轉 0°；沒變就不動
function resetView(C){C=C||cs();if(!C)return;const o=OB[C.id];if(!o)return;o.ang=0;
  const F=o.F0||{ex:[1,0,0],ey:[0,1,0],ez:[0,0,1]},same=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<1e-9);
  if(same(o.ex,F.ex)&&same(o.ey,F.ey)&&same(o.ez,F.ez)&&!Object.keys(o.rho).some(k=>o.rho[k])&&(!F.c||same(o.c,F.c)))return;
  o.ex=F.ex.slice();o.ey=F.ey.slice();o.ez=F.ez.slice();o.rho={};bump(o,C);if(F.c)setCenterMM(C,o,F.c);}

/* ---------- 影像網格 ---------- */
// 顯示用軸 U、W：影像軸繞法線反轉 rho（拖曳旋轉時本格畫面不動、只有十字線轉）
function grid(v,C){
  const o=get(C);if(o.G[v])return o.G[v];
  if(v==='cpr')return o.G[v]=cprGrid(C,o);
  const [u,wv,n]=axes(o,v),rho=o.rho[v]||0,a=nrm(cross(u,wv));
  const U=rot(u,a,-rho),W=rot(wv,a,-rho),sp=C.sp;
  const ext=[(C.X-1)*sp[0],(C.Y-1)*sp[1],(C.Z-1)*sp[2]];
  let r={U:[1e9,-1e9],W:[1e9,-1e9],N:[1e9,-1e9]};
  for(let k=0;k<8;k++){const p=[k&1?ext[0]:0,k&2?ext[1]:0,k&4?ext[2]:0];
    for(const [key,ax] of [['U',U],['W',W],['N',n]]){const t=dot(p,ax);if(t<r[key][0])r[key][0]=t;if(t>r[key][1])r[key][1]=t;}}
  const pix=d=>Math.hypot(d[0]*sp[0],d[1]*sp[1],d[2]*sp[2]);
  let sw=pix(U),sh=pix(W);const sd=pix(n);
  let w=Math.floor((r.U[1]-r.U[0])/sw+1e-6)+1,h=Math.floor((r.W[1]-r.W[0])/sh+1e-6)+1;
  const f=Math.max(w,h)/MAXPX;if(f>1){sw*=f;sh*=f;w=Math.floor((r.U[1]-r.U[0])/sw)+1;h=Math.floor((r.W[1]-r.W[0])/sh)+1;}
  const nn=Math.floor((r.N[1]-r.N[0])/sd+1e-6)+1;
  return o.G[v]={U,W,N:n,umin:r.U[0],wmin:r.W[0],nmin:r.N[0],sw,sh,sd,h,n:nn,rho,uvec:u,wvec:wv,wpx:w};
}
function dims(v,C){const G=grid(v,C);return {w:G.wpx,h:G.h,sw:G.sw,sh:G.sh,n:G.n,sd:G.sd,st:0};}
function slice(v,C){C=C||cs();const o=get(C);if(v==='cpr')return o.ang;const G=grid(v,C);
  return Math.max(0,Math.min(G.n-1,Math.round((dot(o.c,G.N)-G.nmin)/G.sd)));}
function setSlice(v,s,C){C=C||cs();const o=get(C);
  if(v==='cpr'){o.ang=((Math.round(s)%CPR_N)+CPR_N)%CPR_N;return;}
  const G=grid(v,C);s=Math.max(0,Math.min(G.n-1,Math.round(s)));
  const t=G.nmin+s*G.sd;setCenterMM(C,o,add(o.c,G.N,t-dot(o.c,G.N)));}
// 影像像素 (i,j)（可為小數）→ mm
function pix2mm(v,i,j,C){C=C||cs();const o=get(C),G=grid(v,C);
  if(v==='cpr'){const P=o.P;if(!P)return null;const k=Math.max(0,Math.min(P.n-1,Math.round(P.flip?P.n-1-j:j)));const L=cprLat(P,k,o.ang);return add(P.p[k],L,(i-(G.wpx-1)/2)*G.sw);}
  const t=G.nmin+slice(v,C)*G.sd;
  return add(add(add(mul(G.U,G.umin+i*G.sw),G.W,G.wmin+j*G.sh),G.N,t),[0,0,0]);}
// 體素 → [i,j,slice]（小數）；拉直圖：離中心線超過 3 mm 時 slice 給 999（不畫）
function toIJ(v,x,y,z,C){C=C||cs();const o=get(C),G=grid(v,C),p=v2mm(C,x,y,z);
  if(v==='cpr'){const P=o.P;if(!P)return [0,0,999];let best=1e18,k=0;for(let q=0;q<P.n;q++){const d=sub(p,P.p[q]),dd=dot(d,d);if(dd<best){best=dd;k=q;}}
    const d=sub(p,P.p[k]),L=cprLat(P,k,o.ang),M=cprPerp(P,k,o.ang);
    const i=(G.wpx-1)/2+dot(d,L)/G.sw;
    return [i,P.flip?P.n-1-k:k,i<0||i>G.wpx-1||Math.abs(dot(d,M))>3||Math.abs(dot(d,P.t[k]))>3?999:o.ang];}
  return [(dot(p,G.U)-G.umin)/G.sw,(dot(p,G.W)-G.wmin)/G.sh,(dot(p,G.N)-G.nmin)/G.sd];}

/* ---------- 取樣 ---------- */
function tri(C,fx,fy,fz){
  const X=C.X,Y=C.Y,Z=C.Z;
  if(fx<-.5||fy<-.5||fz<-.5||fx>X-.5||fy>Y-.5||fz>Z-.5)return -1024;
  if(fx<0)fx=0;else if(fx>X-1)fx=X-1;if(fy<0)fy=0;else if(fy>Y-1)fy=Y-1;if(fz<0)fz=0;else if(fz>Z-1)fz=Z-1;
  let x0=fx|0,y0=fy|0,z0=fz|0;if(x0>X-2)x0=X-2;if(y0>Y-2)y0=Y-2;if(z0>Z-2)z0=Z-2;
  const ax=fx-x0,ay=fy-y0,az=fz-z0,v=C.vol,XY=X*Y,o=(z0*Y+y0)*X+x0;
  const a=v[o],b=v[o+1],c=v[o+X],d=v[o+X+1],e=v[o+XY],f=v[o+XY+1],g=v[o+XY+X],h=v[o+XY+X+1];
  const c0=(a+(b-a)*ax)+((c+(d-c)*ax)-(a+(b-a)*ax))*ay,c1=(e+(f-e)*ax)+((g+(h-g)*ax)-(e+(f-e)*ax))*ay;
  return c0+(c1-c0)*az;
}
function near(C,fx,fy,fz){const x=Math.round(fx),y=Math.round(fy),z=Math.round(fz);if(x<0||y<0||z<0||x>=C.X||y>=C.Y||z>=C.Z)return -1024;return C.vol[(z*C.Y+y)*C.X+x];}
function labAt(C,fx,fy,fz){const x=Math.round(fx),y=Math.round(fy),z=Math.round(fz);if(x<0||y<0||z<0||x>=C.X||y>=C.Y||z>=C.Z)return 0;return C.lab[(z*C.Y+y)*C.X+x];}
// 填 P.hu、P.labs（快取），每次重畫只重做灰階
function fill(P){
  const C=cs(),o=get(C),v=P.v,G=grid(v,C),w=G.wpx,h=G.h,s=slice(v,C);
  if(!P.img||P.img.width!==w||P.img.height!==h){P.img=new ImageData(w,h);P.off.width=w;P.off.height=h;P.labs=new Uint8Array(w*h);P.hu=new Int16Array(w*h);P.mk='';}
  const key=[C.id,v,o.ver,s,S.thk,S.proj,FAST?1:0,v==='cpr'?o.cpr:''].join();
  if(P.mk!==key){P.mk=key;(v==='cpr'?sampleCpr:sampleOb)(P,C,o,G,s);}
  const d=P.img.data,H=P.hu;
  for(let k=0,q=0;k<w*h;k++,q+=4){let hv=H[k]+1024;if(hv<0)hv=0;else if(hv>4095)hv=4095;const g=LUT[hv];d[q]=d[q+1]=d[q+2]=g;d[q+3]=255;}
}
function slabN(sd){let n=Math.max(1,Math.round(S.thk/sd)),step=sd;if(FAST&&n>2){n=Math.ceil(n/2);step*=2;}return [n,step];}
function sampleOb(P,C,o,G,s){
  const w=G.wpx,h=G.h,sp=C.sp,t=G.nmin+s*G.sd,mip=S.proj==='mip',smp=FAST?near:tri;
  const iv=p=>[p[0]/sp[0],p[1]/sp[1],p[2]/sp[2]];
  const B=iv(add(add(mul(G.U,G.umin),G.W,G.wmin),G.N,t)),du=iv(mul(G.U,G.sw)),dw=iv(mul(G.W,G.sh));
  const [n,step]=slabN(G.sd),dn=iv(mul(G.N,step)),k0=-Math.floor((n-1)/2);
  const H=P.hu,L=P.labs;
  for(let j=0,k=0;j<h;j++){let fx=B[0]+dw[0]*j,fy=B[1]+dw[1]*j,fz=B[2]+dw[2]*j;
    for(let i=0;i<w;i++,k++,fx+=du[0],fy+=du[1],fz+=du[2]){
      L[k]=labAt(C,fx,fy,fz);
      let hv;
      if(n===1)hv=smp(C,fx,fy,fz);
      else{let m=mip?-32768:0;for(let q=0;q<n;q++){const z=k0+q,u=smp(C,fx+dn[0]*z,fy+dn[1]*z,fz+dn[2]*z);if(mip){if(u>m)m=u;}else m+=u;}hv=mip?m:m/n;}
      H[k]=Math.round(hv);
    }}
}

/* ---------- 十字線（斜切三面） ---------- */
// 回傳本格兩條線：方向（螢幕）、代表哪個切面、中心（螢幕）
function lines(P){
  const C=cs(),o=get(C),v=P.v,G=grid(v,C),T=P.tf;if(!T||!isOb(v))return null;
  const ci=(dot(o.c,G.U)-G.umin)/G.sw,cj=(dot(o.c,G.W)-G.wmin)/G.sh;
  const cx=T.ox+(ci+.5)*T.kx,cy=T.oy+(cj+.5)*T.ky;
  const scr=(a,b)=>{const x=a*T.kx/G.sw,y=b*T.ky/G.sh,l=Math.hypot(x,y)||1;return [x/l,y/l];};
  const r=G.rho,du=scr(Math.cos(r),Math.sin(r)),dw=scr(-Math.sin(r),Math.cos(r));
  // 沿 u 的線＝法線為 w 的切面；沿 w 的線＝法線為 u 的切面
  const of={oax:['ocor','osag'],ocor:['oax','osag'],osag:['oax','ocor']}[v];
  return {cx,cy,L:[{d:du,v:of[0],c:COLV[of[0]]},{d:dw,v:of[1],c:COLV[of[1]]}]};
}
function drawCross(P,g,d){
  const X=lines(P);if(!X)return;const W=P.cv.width,H=P.cv.height,R=handleR(P);
  for(const l of X.L){
    g.strokeStyle=l.c;g.globalAlpha=.75;g.lineWidth=1.2*d;g.beginPath();g.moveTo(X.cx-l.d[0]*4*W,X.cy-l.d[1]*4*W);g.lineTo(X.cx+l.d[0]*4*W,X.cy+l.d[1]*4*W);g.stroke();
    g.globalAlpha=1;g.fillStyle=l.c;
    for(const sgn of [1,-1]){const hx=X.cx+l.d[0]*R*sgn,hy=X.cy+l.d[1]*R*sgn;g.beginPath();g.arc(hx,hy,5.5*d,0,7);g.fill();g.strokeStyle='#000';g.lineWidth=1*d;g.stroke();}
  }
  g.globalAlpha=1;g.strokeStyle='#fff';g.lineWidth=1.2*d;g.beginPath();g.arc(X.cx,X.cy,3.5*d,0,7);g.stroke();
}
const handleR=P=>Math.min(P.cv.width,P.cv.height)*0.36;
function handleAt(P,cx,cy){const X=lines(P);if(!X)return null;const d=DPR(),x=cx*d,y=cy*d,R=handleR(P),tol=22*d;
  for(const l of X.L)for(const sgn of [1,-1]){if(Math.hypot(X.cx+l.d[0]*R*sgn-x,X.cy+l.d[1]*R*sgn-y)<tol)return {cx:X.cx/d,cy:X.cy/d};}return null;}
// 拖曳把手：本格法線不動，另外兩個切面繞它轉（螢幕角 → mm 角）
function angleOf(P,cx,cy,c0){const G=grid(P.v,cs()),T=P.tf,d=DPR();return Math.atan2((cy-c0.cy)*d/T.ky*G.sh,(cx-c0.cx)*d/T.kx*G.sw);}
function rotate(P,dth){
  if(!dth)return;const C=cs(),o=get(C),G=grid(P.v,C),a=nrm(cross(G.uvec,G.wvec));
  o.ex=rot(o.ex,a,dth);o.ey=rot(o.ey,a,dth);o.ez=rot(o.ez,a,dth);
  // 重新正交化，避免累積誤差
  o.ez=nrm(o.ez);o.ex=ortho(o.ex,o.ez);o.ey=cross(o.ez,o.ex);
  o.rho[P.v]=(o.rho[P.v]||0)+dth;bump(o,C);
}
// 方向字母：主要分量＋（第二分量夠大時）次要分量
function letter(d){const L=[d[0]>0?'L':'R',d[1]>0?'P':'A',d[2]>0?'I':'S'],a=d.map(Math.abs),k=[0,1,2].sort((p,q)=>a[q]-a[p]);return L[k[0]]+(a[k[1]]>0.38?L[k[1]]:'');}
function ori(v){const C=cs();if(v==='cpr'){const o=get(C);return o.P&&o.P.flip?['遠端','近端','','']:['近端','遠端','',''];}
  const G=grid(v,C);return [letter(mul(G.W,-1)),letter(G.W),letter(mul(G.U,-1)),letter(G.U)];}

/* ---------- 預設斜面 ---------- */
const vpts=id=>(VS[id]||[]);
const vline=(C,id)=>{const q=vpts(C.id).find(p=>p.id===id);return q?(q.line&&q.line.length?q.line:[q.p]).map(p=>v2mm(C,p[1],p[2],p[0])):[];};
const vpt=(C,id)=>{const q=vpts(C.id).find(p=>p.id===id);return q?v2mm(C,q.p[1],q.p[2],q.p[0]):null;};
const PRESETS={
  a1:[['arch','主動脈弓（candy-cane）'],['carR','右頸動脈分叉長軸'],['carL','左頸動脈分叉長軸'],['ba','基底動脈長軸']],
  t1:[['ba','基底動脈長軸']],
  h1:[['onR','右視神經（眶軸）'],['onL','左視神經（眶軸）']]
};
const PFN={};
// 其他頁註冊：presets＝[[key,名稱]]、cpr＝[[key,名稱,[血管id 或 '@點id'],半寬mm]]、preset(k,C,H)＝回傳 {F,c} 或 null（HLP＝向量與建座標架工具）
const HLP={vline,vpt,pca,frameZ,frameYZ,frameXZ,add,sub,mul,dot,cross,nrm,len,ortho};
function addCase(id,d){if(d.presets)PRESETS[id]=d.presets;if(d.cpr)CPRDEF[id]=d.cpr;if(d.preset)PFN[id]=d.preset;}
function preset(k){
  const C=cs();if(!C)return false;let F=null,c=null;
  if(PFN[C.id]){const r=PFN[C.id](k,C,HLP);if(!r||!r.F)return false;setFrame(C,r.F,r.c);return true;}
  if(k==='arch'){const P=vline(C,'a1_aorta');if(P.length<5)return false;const A=pca(P);let ex=A.ax[2];if(ex[0]<0)ex=mul(ex,-1);F=frameXZ(ex,[0,0,1]);c=A.m;}
  else if(k==='carR'||k==='carL'){
    const sd=k==='carR'?'R':'L',side=sd==='R'?'right':'left',bif=vpt(C,'a1_cca_bif_'+sd),eca=vpt(C,'a1_eca_'+sd);if(!bif)return false;
    const cc=vline(C,'a1_common_carotid_artery_'+side).filter(p=>{const d=p[2]-bif[2];return d>0&&d<25;});
    const ic=vline(C,'a1_internal_carotid_artery_'+side).filter(p=>{const d=bif[2]-p[2];return d>0&&d<30;});
    const P=cc.concat(ic,[bif],eca?[eca,eca]:[]);if(P.length<5)return false;
    const A=pca(P);let ex=A.ax[2];if(ex[0]<0)ex=mul(ex,-1);
    const lo=cc.length?cc.reduce((a,p)=>p[2]>a[2]?p:a):add(bif,[0,0,20]),hi=ic.length?ic.reduce((a,p)=>p[2]<a[2]?p:a):add(bif,[0,0,-20]);
    F=frameXZ(ex,sub(lo,hi));c=bif;}
  else if(k==='ba'){
    let ez,m;
    if(C.id==='t1'){const P=vline(C,'t1_cow_ba');if(P.length<3)return false;const A=pca(P);ez=A.ax[0];m=A.m;}
    else{const tip=vpt(C,'a1_basilar_tip'),b=vpt(C,'a1_basilar'),r=vpt(C,'a1_va_v4_R'),l=vpt(C,'a1_va_v4_L');if(!tip||!b)return false;
      const lo=r&&l?mul(add(r,l),.5):b;ez=sub(lo,tip);m=mul(add(tip,lo),.5);}
    if(ez[2]<0)ez=mul(ez,-1);F=frameZ(ez,[1,0,0]);c=m;}
  else if(k==='onR'||k==='onL'){
    const l=KEY2I[k==='onR'?'optic_nerve_right':'optic_nerve_left'];if(!l)return false;const zr=C.m.zrange[l];if(!zr)return false;
    const P=[];for(let z=zr[0];z<=zr[1];z++){const b=z*C.X*C.Y;for(let p=0;p<C.X*C.Y;p++)if(C.lab[b+p]===l)P.push(v2mm(C,p%C.X,(p/C.X)|0,z));}
    if(P.length<10)return false;const A=pca(P);let ey=A.ax[0];if(ey[1]<0)ey=mul(ey,-1);F=frameYZ(ey,[0,0,1]);c=A.m;}
  if(!F)return false;setFrame(C,F,c);return true;
}

/* ---------- 兩點定長軸 ---------- */
let AX1=null;
function axisTap(p){const C=cs();if(!AX1||AX1.id!==C.id){AX1={id:C.id,p};return 1;}
  const a=AX1.p;AX1=null;let ez=sub(p,a);if(len(ez)<3)return -1;if(ez[2]<0)ez=mul(ez,-1);setFrame(C,frameZ(ez,[1,0,0]),mul(add(a,p),.5));return len(ez);}
function axisCancel(){AX1=null;}
const axisPending=()=>!!AX1&&cs()&&AX1.id===cs().id;
function axisMark(P,g,d){if(!axisPending()||!P.tf)return;const C=cs(),p=AX1.p;const [i,j,s]=toIJView(P.v,p,C);const S0=sliceView(P.v,C);
  if(Math.abs(s-S0)>2)return;const T=P.tf,x=T.ox+(i+.5)*T.kx,y=T.oy+(j+.5)*T.ky;g.strokeStyle='#ff6bd6';g.lineWidth=2*d;g.beginPath();g.arc(x,y,7*d,0,7);g.moveTo(x-11*d,y);g.lineTo(x+11*d,y);g.moveTo(x,y-11*d);g.lineTo(x,y+11*d);g.stroke();}
// 標準切面也要能畫第一點
function toIJView(v,p,C){if(isStd(v)){const x=p[0]/C.sp[0],y=p[1]/C.sp[1],z=p[2]/C.sp[2];return v==='ax'?[x,y,z]:v==='cor'?[x,z,y]:[y,z,x];}return toIJ(v,p[0]/C.sp[0],p[1]/C.sp[1],p[2]/C.sp[2],C);}
function sliceView(v,C){return isStd(v)?(v==='ax'?S.cur.z:v==='cor'?S.cur.y:S.cur.x):slice(v,C);}

/* ---------- 沿血管拉直（curved MPR） ---------- */
const CPRDEF={
  a1:[['arch','主動脈弓',['a1_aorta'],25],
      ['carR','右頸動脈：頭臂幹→總頸→內頸',['a1_brachiocephalic_trunk','a1_common_carotid_artery_right','@a1_cca_bif_R','a1_internal_carotid_artery_right'],20],
      ['carL','左頸動脈：總頸→內頸',['a1_common_carotid_artery_left','@a1_cca_bif_L','a1_internal_carotid_artery_left'],20]],
  t1:[['mcaR','右 ICA→MCA',['t1_cow_ica_right','t1_cow_mca_right'],15],['mcaL','左 ICA→MCA',['t1_cow_ica_left','t1_cow_mca_left'],15],
      ['acaR','右 ICA→ACA',['t1_cow_ica_right','t1_cow_aca_right'],15],['acaL','左 ICA→ACA',['t1_cow_ica_left','t1_cow_aca_left'],15],
      ['pcaR','基底動脈→右 PCA',['t1_cow_ba','t1_cow_pca_right'],15],['pcaL','基底動脈→左 PCA',['t1_cow_ba','t1_cow_pca_left'],15]]
};
function chain(C,ids){
  const segs=ids.map(id=>id[0]==='@'?[vpt(C,id.slice(1))].filter(Boolean):vline(C,id)).filter(s=>s.length);if(!segs.length)return [];
  const D=(a,b)=>len(sub(a,b));
  let out=segs[0].slice();
  if(segs.length>1){const n=segs[1],e=[n[0],n[n.length-1]];const dS=Math.min(D(out[0],e[0]),D(out[0],e[1])),dE=Math.min(D(out[out.length-1],e[0]),D(out[out.length-1],e[1]));if(dS<dE)out.reverse();}
  for(let i=1;i<segs.length;i++){let s=segs[i].slice();const e=out[out.length-1];if(D(s[s.length-1],e)<D(s[0],e))s.reverse();out=out.concat(s);}
  return out;
}
function buildPath(C,key){
  const def=(CPRDEF[C.id]||[]).find(d=>d[0]===key);if(!def)return null;
  let P=chain(C,def[2]);if(P.length<2)return null;
  // 平滑（移動平均，窗 7）
  const sm=P.map((p,i)=>{let s=[0,0,0],n=0;for(let k=Math.max(0,i-3);k<=Math.min(P.length-1,i+3);k++){s=add(s,P[k]);n++;}return mul(s,1/n);});
  sm[0]=P[0];sm[sm.length-1]=P[P.length-1];
  // 依弧長均勻重取樣
  const ps=Math.min(...C.sp),acc=[0];for(let i=1;i<sm.length;i++)acc.push(acc[i-1]+len(sub(sm[i],sm[i-1])));
  const L=acc[acc.length-1],n=Math.max(2,Math.floor(L/ps)+1),p=[];
  for(let k=0,i=0;k<n;k++){const s=k*ps;while(i<sm.length-2&&acc[i+1]<s)i++;const f=(s-acc[i])/((acc[i+1]-acc[i])||1);p.push(add(sm[i],sub(sm[i+1],sm[i]),Math.min(1,Math.max(0,f))));}
  // 切線＋最小旋轉座標架
  const t=p.map((q,k)=>nrm(sub(p[Math.min(n-1,k+2)],p[Math.max(0,k-2)])));
  const N=[ortho(Math.abs(t[0][0])<0.9?[1,0,0]:[0,1,0],t[0])];
  for(let k=1;k<n;k++){let m=ortho(N[k-1],t[k]);if(!isFinite(m[0]))m=N[k-1];N.push(m);}
  const B=N.map((m,k)=>cross(t[k],m));
  const flip=p[n-1][2]<p[0][2]&&Math.abs(p[n-1][2]-p[0][2])>0.3*L;
  return {key,name:def[1],half:def[3],p,t,N,B,n,L,ps,flip};
}
const cprLat=(P,k,a)=>{const th=a*CPR_STEP*Math.PI/180;return add(mul(P.N[k],Math.cos(th)),P.B[k],Math.sin(th));};
const cprPerp=(P,k,a)=>{const th=a*CPR_STEP*Math.PI/180;return add(mul(P.N[k],-Math.sin(th)),P.B[k],Math.cos(th));};
function cprGrid(C,o){const P=o.P;if(!P)return {wpx:2,h:2,sw:1,sh:1,n:CPR_N,sd:CPR_STEP};const w=2*Math.round(P.half/P.ps)+1;return {wpx:w,h:P.n,sw:P.ps,sh:P.ps,n:CPR_N,sd:CPR_STEP};}
function setCpr(key){const C=cs();if(!C)return false;const o=get(C),P=buildPath(C,key);if(!P)return false;o.cpr=key;o.P=P;o.ang=0;bump(o,C);
  const m=P.p[Math.floor(P.n/2)];setCenterMM(C,o,m);return true;}
function sampleCpr(P0,C,o,G,s){
  const P=o.P,w=G.wpx,h=G.h,sp=C.sp,mip=S.proj==='mip',[n,step]=slabN(P?P.ps:1),k0=-Math.floor((n-1)/2),H=P0.hu,L=P0.labs;
  if(!P){H.fill(-1024);L.fill(0);return;}
  for(let j=0,k=0;j<h;j++){const r=P.flip?h-1-j:j,c=P.p[r],La=cprLat(P,r,s),M=cprPerp(P,r,s);
    for(let i=0;i<w;i++,k++){const q=add(c,La,(i-(w-1)/2)*P.ps),fx=q[0]/sp[0],fy=q[1]/sp[1],fz=q[2]/sp[2];
      L[k]=labAt(C,fx,fy,fz);
      if(n===1)H[k]=Math.round(tri(C,fx,fy,fz));
      else{let m=mip?-32768:0;for(let z=0;z<n;z++){const e=(k0+z)*step,u=tri(C,fx+M[0]*e/sp[0],fy+M[1]*e/sp[1],fz+M[2]*e/sp[2]);if(mip){if(u>m)m=u;}else m+=u;}H[k]=Math.round(mip?m:m/n);}
    }}
}
// 拉直圖左緣刻度：每 10 mm 一格、每 50 mm 標數字
function drawRuler(P,g,d){const C=cs(),o=get(C),Pp=o.P,T=P.tf;if(!Pp||!T)return;
  g.strokeStyle='rgba(255,255,255,.75)';g.fillStyle='rgba(255,255,255,.85)';g.lineWidth=1*d;g.font=`${10.5*d}px system-ui,sans-serif`;g.textBaseline='middle';
  const x0=T.ox-2*d;
  for(let mm=0;mm<=Pp.L;mm+=10){const k=mm/Pp.ps,j=Pp.flip?Pp.n-1-k:k,y=T.oy+(j+.5)*T.ky,big=mm%50===0;
    g.beginPath();g.moveTo(x0,y);g.lineTo(x0-(big?9:5)*d,y);g.stroke();if(big&&mm)g.fillText(mm+' mm',Math.max(2*d,x0-58*d),y);}
}

return {isOb,isStd,COLV,NAME,SHORTN,CPR_N,CPR_STEP,get,dims,slice,setSlice,pix2mm,toIJ,fill,drawCross,handleAt,angleOf,rotate,ori,
  presets:id=>PRESETS[id]||[],preset,addCase,resetFrame,resetView,snap,sameSnap,restore,axisTap,axisCancel,axisPending,axisMark,cprList:id=>(CPRDEF[id]||[]).map(d=>[d[0],d[1]]),setCpr,
  cprName:()=>{const C=cs();const o=C&&OB[C.id];return o&&o.P?o.P.name:'';},drawRuler,setCenter:(p)=>{const C=cs();setCenterMM(C,get(C),p);},
  set fast(b){FAST=b;},get fast(){return FAST;},OB};
})();
