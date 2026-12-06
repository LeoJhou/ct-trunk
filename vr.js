/* 3D 體積成像（頭部 CT、軀幹 CT 共用）：WebGL2 光線投射，VR 與 MIP 兩種模式。
   座標：體素 x 增加＝病人左、y 增加＝後、z 增加＝下（z=0 在頭側）；世界座標用 mm。
   相機（正交）：θ>0＝LAO、θ<0＝RAO；φ>0＝CRA（從頭側往下看）、φ<0＝CAU。
   d＝(-sinθcosφ, cosθcosφ, sinφ)、right＝(cosθ, sinθ, 0)、up＝d×right；AP 時病人右在畫面左。
   紋理：強度 R8（HU −100～1400）＋類別 R8（原分區 id；200＝其他血管、201＝骨、202 以上＝宿主頁自訂的血管類別）。
   各組設定由宿主頁 VR.addCase(id,{…}) 註冊（見 addCase 註解）；沒註冊的組只顯示 HU 估算的骨。
   遮罩 data/{id}_vr.gz.wasm（每體素 1 byte）：maskMap 有給就照表換成類別，沒給就直接當類別；0＝照原分區。
   手機或超過 3D 紋理上限時降採樣（取 8 格中 HU 最高者，細血管不會消失）。 */
window.VR=(()=>{
const LO=-100,RNG=1500;                       // 強度紋理：HU → 0..255
const i8=hu=>{let v=(hu-LO)/RNG*255;return v<0?0:v>255?255:v;};
const RED='#d9534f',IVORY='#e9dfc6';
const VIEWS=[['ap','AP（正面）',0,0],['lat','側面（左側）',90,0],['top','從頭側往下',0,90],['bot','從腳側往上',0,-90],['rao','RAO 30°',-30,0],['lao','LAO 30°',30,0]];
/* 各組設定（宿主頁註冊）：
   ves 血管分區 id（含 202 以上自訂類別）、vcol 分區色、vname 圖例名稱（同名合併）、bone 骨類別 id（含 201）、
   oth 有「其他血管」類別 200、mask 讀 {id}_vr.gz.wasm、maskOn 只在這些分區查遮罩（不給＝全部）、maskMap 遮罩值→類別、
   hubone 沒遮罩時分區 0 且 HU 高於此值算骨、keepVes 降採樣時區塊內有 ves 分區就取它（細血管不被旁邊的高 HU 吃掉）、ramp 透明度斜坡 HU {v:血管,b:骨}、def 開啟時狀態 {bone,oth,seg,th,ph,z}、
   over(g,K,proj,st,clip) 在 3D 畫面上加畫自訂標示（不給就不畫）、views 視角清單（不給用預設）、boneName 圖例的骨名稱、mipBad／mipTip 切 MIP 時提醒的窗值與文字、sel(c) 點到自訂類別時的選取、vnote 圖例最後一行的附註（例如「分區自動估算」） */
const CFG={},DEFC={ves:[],vcol:{},vname:{},bone:[201],oth:false,mask:false,maskOn:null,maskMap:null,hubone:250,
  ramp:{v:[180,350],b:[200,450]},def:{bone:true,oth:false,seg:true,th:0,ph:0},views:VIEWS,boneName:'骨（自動估算）',mipBad:[],mipTip:'',sel:null,keepVes:false,over:null,vnote:''};
const cf=id=>CFG[id]||DEFC;
function addCase(id,o){CFG[id]=Object.assign({},DEFC,o);}
const CLIPS=[['','不剪裁'],['top','剪掉上方'],['bot','剪掉下方'],['ant','剪掉前方'],['post','剪掉後方'],['rt','剪掉右側'],['lt','剪掉左側'],['axz','軸切面以上剪掉']];
(()=>{const e=document.createElement('style');e.textContent=`
.pane.vr3 canvas{cursor:grab}.pane.vr3 canvas:active{cursor:grabbing}
.vrbar{position:absolute;left:6px;right:6px;top:6px;display:flex;flex-wrap:wrap;gap:4px;z-index:3;pointer-events:none}
.vrbar>*{pointer-events:auto;font:12px/1.2 system-ui,-apple-system,"PingFang TC",sans-serif;color:#e6e9ee;background:rgba(20,24,30,.78);border:1px solid rgba(255,255,255,.22);border-radius:6px;padding:4px 7px;min-height:26px}
.vrbar button{cursor:pointer}.vrbar button[aria-pressed="true"]{background:#5aa8ff;color:#08111c;border-color:#5aa8ff}
.vrbar button[data-k=mode]{font-weight:700;min-width:42px}
.vrbar select{max-width:118px}.vrbar input[type=range]{width:84px;padding:0 4px;accent-color:#5aa8ff}
.vrbar [hidden]{display:none}
.pane.vr3 .cn.br{line-height:15px;font-size:11.5px}
@media (max-width:640px){.vrbar>*{font-size:11.5px;padding:3px 5px;min-height:28px}.vrbar select{max-width:96px}}`;document.head.appendChild(e);})();
const ST=new WeakMap();   // 每格（cell 物件）各自的 3D 狀態
const TEX={};let order=[];
const stat={};let gl=null,cv=null,prog=null,U={},okGL=null,maxT=0,palTex=null,warned=false,slowToast=false,hint=false;

function state(){const c=S.cells[S.ctx];let s=ST.get(c);
  if(!s||s.id!==S.id){const d=cf(S.id).def;s=Object.assign({id:S.id,mode:'vr',clip:'',cf:0.3,slow:false},d);ST.set(c,s);S.zoom=d.z||1;S.panX=S.panY=0;}
  return s;}

/* ---------- WebGL ---------- */
const VS=`#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}`;
const FS=`#version 300 es
precision highp float;precision highp sampler3D;
uniform sampler3D uV,uC;uniform sampler2D uPal;
uniform vec3 uBox,uLo,uHi,uCen,uR,uU,uD,uSp,uGs;
uniform float uPx,uStep,uRef;uniform vec2 uRes,uRV,uRB,uWL;uniform int uMode;
out vec4 o;
void main(){
  vec2 q=(gl_FragCoord.xy-.5*uRes)*uPx;
  vec3 ro=uCen+uR*q.x+uU*q.y;
  vec3 dd=uD;dd=sign(dd)*max(abs(dd),vec3(1e-6))+vec3(equal(dd,vec3(0.)))*1e-6;
  vec3 iv=1./dd,t0=(uLo-ro)*iv,t1=(uHi-ro)*iv,mn=min(t0,t1),mx=max(t0,t1);
  float a=max(max(mn.x,mn.y),mn.z),b=min(min(mx.x,mx.y),mx.z);
  if(b<=a){o=vec4(0.,0.,0.,1.);return;}
  float t=a+uStep*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
  if(uMode==1){
    float m=0.;
    for(int i=0;i<4096;i++){if(t>b)break;vec3 p=(ro+uD*t)/uBox;
      int c=int(texture(uC,p).r*255.+.5);
      if(texelFetch(uPal,ivec2(c,1),0).r<.5)m=max(m,texture(uV,p).r);
      t+=uStep;}
    float g=clamp((m-uWL.x)*uWL.y,0.,1.);o=vec4(vec3(g),1.);return;
  }
  vec3 acc=vec3(0.);float al=0.;
  for(int i=0;i<4096;i++){
    if(t>b||al>.97)break;
    vec3 p=(ro+uD*t)/uBox;
    int c=int(texture(uC,p).r*255.+.5);
    vec4 pc=texelFetch(uPal,ivec2(c,0),0);
    if(pc.a>0.){
      float v=texture(uV,p).r;vec2 rp=pc.a>.75?uRB:uRV;
      float s=clamp((v-rp.x)/(rp.y-rp.x),0.,1.);
      if(s>0.){
        float aa=1.-pow(1.-s*.9,uStep/uRef);
        vec3 g=vec3(texture(uV,p+vec3(uGs.x,0,0)).r-texture(uV,p-vec3(uGs.x,0,0)).r,
                    texture(uV,p+vec3(0,uGs.y,0)).r-texture(uV,p-vec3(0,uGs.y,0)).r,
                    texture(uV,p+vec3(0,0,uGs.z)).r-texture(uV,p-vec3(0,0,uGs.z)).r)/uSp;
        float gl=length(g);vec3 n=gl>1e-5?-g/gl:-uD;
        float lam=abs(dot(n,uD));
        vec3 col=pc.rgb*(.28+.72*lam)+vec3(.22)*pow(lam,30.);
        acc+=(1.-al)*aa*col;al+=(1.-al)*aa;
      }
    }
    t+=uStep;
  }
  o=vec4(acc,1.);
}`;
function initGL(){
  if(okGL!==null)return okGL;
  cv=document.createElement('canvas');
  gl=cv.getContext('webgl2',{antialias:false,depth:false,alpha:false,premultipliedAlpha:false});
  if(!gl){okGL=false;return false;}
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();for(const k in TEX)delete TEX[k];order=[];okGL=null;gl=null;});
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o;};
  try{prog=gl.createProgram();gl.attachShader(prog,sh(gl.VERTEX_SHADER,VS));gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));}
  catch(e){console.warn('VR shader',e);okGL=false;return false;}
  for(const n of ['uV','uC','uPal','uBox','uLo','uHi','uCen','uR','uU','uD','uSp','uGs','uPx','uStep','uRef','uRes','uRV','uRB','uWL','uMode'])U[n]=gl.getUniformLocation(prog,n);
  maxT=gl.getParameter(gl.MAX_3D_TEXTURE_SIZE);
  gl.bindVertexArray(gl.createVertexArray());
  palTex=gl.createTexture();
  return okGL=true;
}

/* ---------- 紋理 ---------- */
async function fetchMask(id){
  try{const r=await fetch('data/'+id+'_vr.gz.wasm');if(!r.ok)return null;let u=new Uint8Array(await r.arrayBuffer());
    if(u[0]===0x1f&&u[1]===0x8b)u=new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    return u;}catch(e){console.warn('VR mask',e);return null;}
}
function tex3(data,X,Y,Z,lin){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_3D,t);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,X,Y,Z,0,gl.RED,gl.UNSIGNED_BYTE,data);
  const f=lin?gl.LINEAR:gl.NEAREST;gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,f);gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,f);
  for(const w of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,w,gl.CLAMP_TO_EDGE);return t;}
function drop(id){const T=TEX[id];if(!T)return;if(T.vt&&gl){gl.deleteTexture(T.vt);gl.deleteTexture(T.ct);}delete TEX[id];order=order.filter(k=>k!==id);}
function evict(keep){for(const k of Object.keys(TEX))if(!keep.has(k))drop(k);}
async function build(C){
  const id=C.id,{X,Y,Z}=C;
  const T={pending:true};TEX[id]=T;
  const K=cf(id),t0=performance.now(),mask=K.mask?await fetchMask(id):null;
  await new Promise(r=>setTimeout(r,30));
  if(TEX[id]!==T||!gl)return;
  const t1=performance.now();
  let ds=LOWMEM()?2:1;while(Math.max(X,Y,Z)/ds>maxT)ds*=2;
  const Xd=Math.ceil(X/ds),Yd=Math.ceil(Y/ds),Zd=Math.ceil(Z/ds),N=Xd*Yd*Zd;
  const inten=new Uint8Array(N),cls=new Uint8Array(N),vol=C.vol,lab=C.lab;
  const on=K.maskOn?new Uint8Array(256):null;if(on)for(const v of K.maskOn)on[v]=1;const mm=K.maskMap;
  const clsOf=(o,hu)=>{const l=lab[o];if(!on||on[l]){if(mask){const m=mask[o];if(m)return mm?(mm[m]??l):m;}else if(l===0&&K.hubone&&hu>K.hubone)return 201;}return l;};
  const kv=K.keepVes&&ds>1?new Uint8Array(256):null;if(kv)for(const v of K.ves)kv[v]=1;
  let k=0;
  for(let z=0;z<Zd;z++)for(let y=0;y<Yd;y++)for(let x=0;x<Xd;x++,k++){
    if(ds===1){const o=(z*Y+y)*X+x,h=vol[o];inten[k]=i8(h);cls[k]=clsOf(o,h);continue;}
    let best=-1e9,bo=0,vb=-1e9,vo=-1;
    for(let dz=0;dz<ds;dz++){const zz=z*ds+dz;if(zz>=Z)break;for(let dy=0;dy<ds;dy++){const yy=y*ds+dy;if(yy>=Y)break;
      for(let dx=0;dx<ds;dx++){const xx=x*ds+dx;if(xx>=X)break;const o=(zz*Y+yy)*X+xx;if(vol[o]>best){best=vol[o];bo=o;}if(kv&&kv[lab[o]]&&vol[o]>vb){vb=vol[o];vo=o;}}}}
    if(vo>=0){inten[k]=i8(vb);cls[k]=clsOf(vo,vb);continue;}
    inten[k]=i8(best);cls[k]=clsOf(bo,best);
  }
  if(TEX[id]!==T||!gl)return;
  stat.build={id,fetch:Math.round(t1-t0),cpu:Math.round(performance.now()-t1),ds};
  Object.assign(T,{pending:false,ds,Xd,Yd,Zd,cls,vt:tex3(inten,Xd,Yd,Zd,true),ct:tex3(cls,Xd,Yd,Zd,false)});
  order=order.filter(q=>q!==id).concat(id);
  const lim=LOWMEM()?1:2;while(order.length>lim){const old=order.find(q=>q!==id);if(!old)break;drop(old);}
  renderAll();
}

/* ---------- 調色盤（256×2：第 0 列＝顏色＋可見度〔a 0 隱藏、0.5 血管斜坡、1 骨斜坡〕，第 1 列 r＝MIP 時排除） ---------- */
const hex=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
function palette(st){
  const p=new Uint8Array(256*2*4),set=(c,col,a,ex)=>{const [r,g,b]=hex(col);p.set([r,g,b,a],c*4);p[(256+c)*4]=ex?255:0;};
  const K=cf(st.id);
  for(const c of K.ves)set(c,st.seg?(K.vcol[c]||RED):RED,128,0);
  if(K.oth)set(200,st.seg?(K.vcol[200]||'#a8a29a'):RED,st.oth?128:0,st.oth?0:255);
  for(const c of K.bone)set(c,IVORY,st.bone?255:0,st.bone?0:255);
  return p;
}

/* ---------- 相機 ---------- */
const rad=a=>a*Math.PI/180;
function cam(P,C,st){
  const th=rad(st.th),ph=rad(st.ph),D=[-Math.sin(th)*Math.cos(ph),Math.cos(th)*Math.cos(ph),Math.sin(ph)],R=[Math.cos(th),Math.sin(th),0];
  const Up=[D[1]*R[2]-D[2]*R[1],D[2]*R[0]-D[0]*R[2],D[0]*R[1]-D[1]*R[0]];
  const box=[C.X*C.sp[0],C.Y*C.sp[1],C.Z*C.sp[2]],diag=Math.hypot(...box);
  // 窄格（手機）右下圖例會蓋到血管末端：扣掉圖例寬度，影像往左讓位
  const W=P.cv.width,H=P.cv.height,d=DPR(),lw=P.cv.clientWidth<520?(P.legW||0):0,mpp=diag/(Math.min(W-lw*d,H)*0.94)/S.zoom;
  const cen=[0,1,2].map(i=>box[i]/2-R[i]*(S.panX-lw/2)*d*mpp+Up[i]*S.panY*d*mpp);
  return {D,R,U:Up,box,cen,mpp,W,H,lw};
}
function proj(K,w){const v=[w[0]-K.cen[0],w[1]-K.cen[1],w[2]-K.cen[2]];
  return [K.W/2+(v[0]*K.R[0]+v[1]*K.R[1]+v[2]*K.R[2])/K.mpp,K.H/2-(v[0]*K.U[0]+v[1]*K.U[1]+v[2]*K.U[2])/K.mpp];}
function clipBox(C,st,K){const lo=[0,0,0],hi=K.box.slice(),f=st.cf;
  switch(st.clip){case 'top':lo[2]=hi[2]*f;break;case 'bot':hi[2]*=1-f;break;case 'ant':lo[1]=hi[1]*f;break;case 'post':hi[1]*=1-f;break;
    case 'rt':lo[0]=hi[0]*f;break;case 'lt':hi[0]*=1-f;break;case 'axz':lo[2]=S.cur.z*C.sp[2];break;}
  return [lo,hi];}
const angTxt=st=>{const t=Math.round(st.th),p=Math.round(st.ph);if(!t&&!p)return 'AP';
  return [t?(t>0?'LAO ':'RAO ')+Math.abs(t)+'°':'',p?(p>0?'CRA ':'CAU ')+Math.abs(p)+'°':''].filter(Boolean).join(' ');};

/* ---------- 繪製 ---------- */
function render(P,C,st,T,K,fast){
  const mip=st.mode==='mip'||(fast&&st.slow);
  const lim=LOWMEM()?0.6e6:1.6e6;let r=Math.min(1,Math.sqrt(lim/(K.W*K.H)));if(fast)r*=LOWMEM()?0.5:0.55;
  const w=Math.max(1,Math.round(K.W*r)),h=Math.max(1,Math.round(K.H*r));
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}
  gl.viewport(0,0,w,h);gl.useProgram(prog);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_3D,T.vt);gl.uniform1i(U.uV,0);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_3D,T.ct);gl.uniform1i(U.uC,1);
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,palTex);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,256,2,0,gl.RGBA,gl.UNSIGNED_BYTE,palette(st));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.uniform1i(U.uPal,2);
  const [lo,hi]=clipBox(C,st,K),sp=C.sp.map(s=>s*T.ds),vs=Math.min(...sp);
  gl.uniform3fv(U.uBox,K.box);gl.uniform3fv(U.uLo,lo);gl.uniform3fv(U.uHi,hi);gl.uniform3fv(U.uCen,K.cen);
  gl.uniform3fv(U.uR,K.R);gl.uniform3fv(U.uU,K.U);gl.uniform3fv(U.uD,K.D);gl.uniform3fv(U.uSp,sp);gl.uniform3fv(U.uGs,[1/T.Xd,1/T.Yd,1/T.Zd]);
  gl.uniform1f(U.uPx,K.mpp/r);gl.uniform1f(U.uStep,vs*(fast?0.9:0.5));gl.uniform1f(U.uRef,Math.min(...C.sp));gl.uniform2f(U.uRes,w,h);
  const rp=cf(st.id).ramp,n=hu=>i8(hu)/255;
  gl.uniform2f(U.uRV,n(rp.v[0]),n(rp.v[1]));gl.uniform2f(U.uRB,n(rp.b[0]),n(rp.b[1]));
  gl.uniform2f(U.uWL,n(S.L-S.W/2),255/(S.W/RNG*255));gl.uniform1i(U.uMode,mip?1:0);
  gl.drawArrays(gl.TRIANGLES,0,3);
  if(!P.off3)P.off3=document.createElement('canvas');
  P.off3.width=w;P.off3.height=h;
  const t0=performance.now();P.off3.getContext('2d').drawImage(cv,0,0);
  return {mip,ms:performance.now()-t0};
}
function draw(P){
  const C=cs();if(!C)return;const st=state(),g=P.cv.getContext('2d');
  syncBar(P,st);
  if(!initGL()){PACS.blank(P,'這台裝置不支援 WebGL2，無法顯示 3D');return;}
  const T=TEX[C.id];
  if(!T){PACS.blank(P,'建立 3D 影像中…');build(C);return;}
  if(T.pending){PACS.blank(P,'建立 3D 影像中…');return;}
  const K=cam(P,C,st),fast=!!P.fast;
  const key=[C.id,st.th,st.ph,st.mode,st.bone,st.oth,st.seg,st.clip,st.cf,st.clip==='axz'?S.cur.z:0,S.zoom,S.panX,S.panY,
    st.mode==='mip'?S.W+'/'+S.L:'',K.W,K.H,K.lw,fast].join('|');
  let mip=st.mode==='mip';
  if(P.key3!==key){const t0=performance.now();const r=render(P,C,st,T,K,fast);mip=r.mip;P.key3=key;P.mip3=mip;
    const ms=performance.now()-t0+r.ms;
    if(fast&&!r.mip&&ms>60){st.slow=true;if(!slowToast){slowToast=true;PACS.toast('這台裝置轉動時先用 MIP 預覽，放開後顯示 VR');}}}
  else mip=P.mip3;
  g.setTransform(1,0,0,1,0,0);g.fillStyle='#000';g.fillRect(0,0,K.W,K.H);g.imageSmoothingEnabled=true;g.drawImage(P.off3,0,0,K.W,K.H);
  overlay(P,C,st,K,g);
  P.wl.textContent=(mip?'MIP':'VR')+'・'+angTxt(st)+(fast&&mip&&st.mode!=='mip'?'（轉動中預覽）':'');
  legend(P,st,mip);
  {const ow=P.br.offsetWidth,lw=P.cv.clientWidth<520&&ow?ow+10:0;if(lw!==(P.legW||0)){P.legW=lw;requestAnimationFrame(()=>draw(P));}}
}
function overlay(P,C,st,K,g){
  const d=DPR(),sp=C.sp;
  // 軸切面位置（同組 2D 格翻層時跟著動）
  const z=(S.cur.z+0.5)*sp[2],bx=K.box;
  const q=[[0,0],[bx[0],0],[bx[0],bx[1]],[0,bx[1]]].map(([x,y])=>proj(K,[x,y,z]));
  g.strokeStyle='rgba(255,215,94,.7)';g.lineWidth=1.2*d;g.beginPath();q.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.stroke();
  const c=proj(K,[(S.cur.x+.5)*sp[0],(S.cur.y+.5)*sp[1],z]);
  g.strokeStyle='#7ee0ff';g.lineWidth=1.6*d;g.beginPath();g.moveTo(c[0]-6*d,c[1]);g.lineTo(c[0]+6*d,c[1]);g.moveTo(c[0],c[1]-6*d);g.lineTo(c[0],c[1]+6*d);g.stroke();
  // 方向小座標軸（右下角上方）：L＝病人左、A＝前、S＝上
  const o=[K.W-34*d,K.H-(S.cn==='off'?30:48)*d],L=18*d;
  g.font=`${11*d}px system-ui,-apple-system,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.lineWidth=1.5*d;
  for(const [v,t,col] of [[[1,0,0],'L','#ff8a80'],[[0,-1,0],'A','#9fe39a'],[[0,0,-1],'S','#8fb8ff']]){
    const x=v[0]*K.R[0]+v[1]*K.R[1]+v[2]*K.R[2],y=v[0]*K.U[0]+v[1]*K.U[1]+v[2]*K.U[2];
    g.strokeStyle=col;g.beginPath();g.moveTo(o[0],o[1]);g.lineTo(o[0]+x*L,o[1]-y*L);g.stroke();
    if(Math.hypot(x,y)>0.25){g.fillStyle=col;g.fillText(t,o[0]+x*(L+7*d),o[1]-y*(L+7*d));}
  }
  g.textAlign='start';
  // 各頁自訂的 3D 標示（例如頭部的顱縫標點）：over(g,K,w=>畫面座標,st,[lo,hi] 剪裁盒)，世界座標單位 mm
  const ov=cf(st.id).over;if(ov)ov(g,K,w=>proj(K,w),st,clipBox(C,st,K));
}
function legend(P,st,mip){
  const K=cf(st.id),hv=K.ves.length||K.oth;
  if(mip||!hv||!st.seg||S.cn==='off'){P.br.innerHTML=hv&&!mip&&S.cn!=='off'?'<div>分區上色已關</div>':'';return;}
  const seen=new Set(),rows=[];
  for(const c of K.ves){const n=K.vname[c];if(!n||seen.has(n))continue;seen.add(n);rows.push([K.vcol[c],n]);}
  if(st.oth)rows.push([K.vcol[200]||'#a8a29a',K.vname[200]||'其他血管（自動估算）']);
  if(st.bone)rows.push([IVORY,K.boneName]);
  P.br.innerHTML=rows.map(([c,n])=>`<div><span style="color:${c}">■</span> ${n}</div>`).join('')+(K.vnote?`<div style="opacity:.75">${K.vnote}</div>`:'');
}

/* ---------- 點選：CPU 沿同一條射線累積 ---------- */
function pick(P,cx,cy){
  const C=cs(),T=TEX[C&&C.id];if(!C||!T||T.pending)return null;const st=state(),K=cam(P,C,st),d=DPR();
  const X=cx*d,Y=cy*d,qx=(X-K.W/2)*K.mpp,qy=(K.H/2-Y)*K.mpp;
  const ro=[0,1,2].map(i=>K.cen[i]+K.R[i]*qx+K.U[i]*qy),[lo,hi]=clipBox(C,st,K);
  let a=-1e9,b=1e9;for(let i=0;i<3;i++){const dv=K.D[i]||1e-9,t0=(lo[i]-ro[i])/dv,t1=(hi[i]-ro[i])/dv;a=Math.max(a,Math.min(t0,t1));b=Math.min(b,Math.max(t0,t1));}
  if(b<=a)return null;
  const pal=palette(st),rp=cf(st.id).ramp,sp=C.sp,stp=Math.min(...sp)*0.5,ref=Math.min(...sp),mip=st.mode==='mip';
  let al=0,best=-1e9,hit=null;
  for(let t=a;t<=b;t+=stp){
    const w=[ro[0]+K.D[0]*t,ro[1]+K.D[1]*t,ro[2]+K.D[2]*t];
    const x=Math.min(C.X-1,Math.max(0,Math.floor(w[0]/sp[0]))),y=Math.min(C.Y-1,Math.max(0,Math.floor(w[1]/sp[1]))),z=Math.min(C.Z-1,Math.max(0,Math.floor(w[2]/sp[2])));
    const ds=T.ds,c=T.cls[(Math.min(T.Zd-1,Math.floor(z/ds))*T.Yd+Math.min(T.Yd-1,Math.floor(y/ds)))*T.Xd+Math.min(T.Xd-1,Math.floor(x/ds))];
    const hu=C.vol[(z*C.Y+y)*C.X+x];
    if(mip){if(!pal[(256+c)*4]&&hu>best){best=hu;hit={x,y,z,c,hu};}continue;}
    const pa=pal[c*4+3];if(!pa)continue;
    const r=pa>200?rp.b:rp.v,s=Math.max(0,Math.min(1,(hu-r[0])/(r[1]-r[0])));if(!s)continue;
    const aa=1-Math.pow(1-s*.9,stp/ref);al+=(1-al)*aa;
    if(al>0.5)return {x,y,z,c,hu};
  }
  return hit;
}

/* ---------- 窗格工具列與操作 ---------- */
function syncBar(P,st){
  const b=P.bar;if(!b)return;const K=cf(st.id);
  if(b.dataset.vid!==st.id){b.dataset.vid=st.id;b.querySelector('[data-k=view]').innerHTML=viewOpts(K);}
  b.querySelector('[data-k=mode]').textContent=st.mode==='vr'?'VR':'MIP';
  b.querySelector('[data-k=mode]').title=st.mode==='vr'?'目前：體積成像（VR）；按一下改 MIP':'目前：最大密度投影（MIP）；按一下改 VR';
  for(const k of ['bone','oth','seg']){const e=b.querySelector(`[data-k=${k}]`);e.setAttribute('aria-pressed',String(!!st[k]));e.hidden=k==='oth'?!K.oth:k==='seg'?!(K.ves.length||K.oth):!K.bone.length;}
  const cs_=b.querySelector('select[data-k=clip]');if(cs_.value!==st.clip)cs_.value=st.clip;
  const r=b.querySelector('input[data-k=cf]');r.hidden=!st.clip||st.clip==='axz';r.value=String(Math.round(st.cf*100));
}
const viewOpts=K=>`<option value="">視角…</option>${K.views.map(([k,t])=>`<option value="${k}">${t}</option>`).join('')}<option value="reset">重設（含縮放）</option>`;
function bar(P){
  const el=document.createElement('div');el.className='vrbar';
  el.innerHTML=`<button data-k="mode"></button><button data-k="bone" title="顯示骨骼（去骨是自動估算）">骨骼</button><button data-k="oth" title="未分區的血管：從已分區動脈沿 HU 門檻自動長出">其他血管</button><button data-k="seg" title="依血管分區上色">分區色</button>`+
    `<select data-k="view" aria-label="視角"></select>`+
    `<select data-k="clip" aria-label="剪裁">${CLIPS.map(([k,t])=>`<option value="${k}">${t}</option>`).join('')}</select><input data-k="cf" type="range" min="5" max="90" step="1" aria-label="剪裁比例">`;
  const upd=f=>e=>{PACS.inCell(P.ci,()=>{PACS.focus(P);f(state(),e);});renderAll();};
  el.querySelector('[data-k=mode]').onclick=upd(st=>{st.mode=st.mode==='vr'?'mip':'vr';const K=cf(st.id);if(st.mode==='mip'&&K.mipBad.includes(S.win))PACS.toast(K.mipTip);});
  for(const k of ['bone','oth','seg'])el.querySelector(`[data-k=${k}]`).onclick=upd(st=>{st[k]=!st[k];});
  el.querySelector('[data-k=view]').onchange=upd((st,e)=>{const k=e.target.value;e.target.value='';
    if(k==='reset'){const d=cf(st.id).def;st.th=d.th;st.ph=d.ph;S.zoom=d.z||1;S.panX=S.panY=0;return;}
    const v=cf(st.id).views.find(x=>x[0]===k);if(v){st.th=v[2];st.ph=v[3];}});
  el.querySelector('[data-k=clip]').onchange=upd((st,e)=>{st.clip=e.target.value;});
  el.querySelector('[data-k=cf]').oninput=upd((st,e)=>{st.cf=e.target.value/100;});
  for(const e of el.querySelectorAll('button,select,input'))e.addEventListener('pointerdown',ev=>ev.stopPropagation());
  return el;
}
function bind(P){
  P.el.classList.add('vr3');P.bar=bar(P);P.el.appendChild(P.bar);
  P.ori.forEach(e=>e.hidden=true);P.tl.hidden=true;
  PACS.dropZone(P);
  const c=P.cv,ptrs=new Map();let st=null,pinch=null,lastTap=null,raf=0;
  const redraw=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;drawPane(P);});};
  c.addEventListener('contextmenu',e=>e.preventDefault());
  c.addEventListener('mousedown',e=>{if(e.button===1)e.preventDefault();});
  c.addEventListener('pointerdown',e=>{
    if(!PACS.focus(P))return;try{c.setPointerCapture(e.pointerId);}catch(_){}ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch={d0:Math.hypot(a.x-b.x,a.y-b.y),z0:S.zoom,mx:(a.x+b.x)/2,my:(a.y+b.y)/2,px:S.panX,py:S.panY};st=null;return;}
    const s3=PACS.inCell(P.ci,state),mip=s3.mode==='mip';
    let mode=e.button===2?(mip?'win':'pan'):(e.altKey||e.button===1)?'pan':e.shiftKey&&mip?'win':S.tool==='pan'?'pan':S.tool==='zoom'?'zoom':S.tool==='win'&&mip?'win':'rot';
    st={x0:e.clientX,y0:e.clientY,lx:e.clientX,ly:e.clientY,t0:performance.now(),mode,moved:false,W:S.W,L:S.L,Z:S.zoom};
    $('#stage').focus({preventScroll:true});
  });
  c.addEventListener('pointermove',e=>{
    if(ptrs.has(e.pointerId))ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch&&ptrs.size===2){const [a,b]=[...ptrs.values()],dd=Math.hypot(a.x-b.x,a.y-b.y);
      PACS.inCell(P.ci,()=>{S.zoom=Math.max(.4,Math.min(10,pinch.z0*Math.pow(dd/pinch.d0,2.6)));S.panX=pinch.px+(a.x+b.x)/2-pinch.mx;S.panY=pinch.py+(a.y+b.y)/2-pinch.my;});
      P.fast=true;redraw();return;}
    if(!st)return;
    const dx=e.clientX-st.lx,dy=e.clientY-st.ly;st.lx=e.clientX;st.ly=e.clientY;
    if(Math.hypot(e.clientX-st.x0,e.clientY-st.y0)>5)st.moved=true;if(!st.moved)return;
    PACS.inCell(P.ci,()=>{const s3=state();
      if(st.mode==='rot'){s3.th-=dx*0.45;if(s3.th>180)s3.th-=360;if(s3.th<=-180)s3.th+=360;s3.ph=Math.max(-90,Math.min(90,s3.ph+dy*0.45));}
      else if(st.mode==='pan'){S.panX+=dx;S.panY+=dy;}
      else if(st.mode==='zoom'){S.zoom=Math.max(.4,Math.min(10,st.Z*Math.exp(-(e.clientY-st.y0)*0.01)));}
      else if(st.mode==='win'){S.W=Math.max(1,st.W+(e.clientX-st.x0)*2);S.L=st.L-(e.clientY-st.y0);S.win=null;}
    });
    P.fast=st.mode!=='win';redraw();
  });
  const end=e=>{
    ptrs.delete(e.pointerId);
    if(pinch){if(ptrs.size<2)pinch=null;st=null;P.fast=false;renderAll();return;}
    const s=st;st=null;if(!s)return;
    if(s.moved){P.fast=false;renderAll();return;}
    if(e.type!=='pointerup'||e.button===2||performance.now()-s.t0>600)return;
    const r=c.getBoundingClientRect(),cx=e.clientX-r.left,cy=e.clientY-r.top;
    // 觸控點兩下＝放大／還原分格（滑鼠用 dblclick）
    if(e.pointerType!=='mouse'){const n=performance.now();if(lastTap&&n-lastTap.t<320&&Math.hypot(cx-lastTap.x,cy-lastTap.y)<30){lastTap=null;PACS.dbl(P);return;}lastTap={t:n,x:cx,y:cy};}
    tap(P,cx,cy,e.pointerType!=='mouse');
  };
  c.addEventListener('pointerup',end);c.addEventListener('pointercancel',end);
  c.addEventListener('wheel',e=>{e.preventDefault();if(!PACS.focus(P))return;
    PACS.inCell(P.ci,()=>{S.zoom=Math.max(.4,Math.min(10,S.zoom*Math.exp(-e.deltaY*(e.ctrlKey?0.025:0.0015))));});
    P.fast=true;redraw();clearTimeout(P.wt);P.wt=setTimeout(()=>{P.fast=false;renderAll();},180);},{passive:false});
  c.addEventListener('dblclick',e=>{if(e.pointerType&&e.pointerType!=='mouse')return;if(matchMedia('(pointer:coarse)').matches)return;PACS.dbl(P);});
  if(!hint){hint=true;PACS.toast('3D：拖曳＝旋轉、滾輪／雙指＝縮放、點一下＝2D 跳到該點'+(innerWidth<=640?'；版面選 1×2 可同時看 2D':''));}
}
function near(P,cx,cy,rad){let h=pick(P,cx,cy);if(h)return h;
  for(let r=3;r<=rad;r+=3){const n=Math.max(8,Math.round(r*2.2));for(let i=0;i<n;i++){const t=i/n*Math.PI*2;h=pick(P,cx+r*Math.cos(t),cy+r*Math.sin(t));if(h)return h;}}return null;}
function tap(P,cx,cy,touch){
  PACS.inCell(P.ci,()=>{
    const h=near(P,cx,cy,touch?14:8);
    if(!h){P.ro.textContent='';return;}
    S.cur.x=h.x;S.cur.y=h.y;S.cur.z=h.z;
    let t='';const K=cf(S.id);
    if(h.c===200)t='其他血管（未分區，自動估算）';
    else if(h.c===201)t='骨（自動估算）';
    else if(h.c>201)t=K.vname[h.c]||'';
    else if(h.c&&LAB[h.c-1]){const L=LAB[h.c-1];t=`${L.en} ${L.zh}`;S.sel={t:'lab',i:h.c};}
    if(!(h.c&&h.c<200&&LAB[h.c-1]))S.sel=h.c>201&&K.sel?K.sel(h.c):null;
    P.ro.textContent=`HU ${h.hu}`+(t?'　'+t:'');
    showCard();
  });
  renderAll();
}
function preset(o){const st=state(),d=cf(st.id).def;Object.assign(st,{clip:'',cf:0.3},o);S.zoom=st.z||d.z||1;S.panX=S.panY=0;}
// 第一層重設（↺／R）：目前格回到預設視角與縮放；骨骼、分區色、剪裁、VR／MIP 不動
function resetView(){const st=state(),d=cf(st.id).def;st.th=d.th;st.ph=d.ph;S.zoom=d.z||1;S.panX=S.panY=0;}
return {_pick:pick,_tex:()=>TEX,_cs:()=>cs(),addCase,bind,draw,evict,preset,resetView,stat,supported:()=>initGL()};
})();
