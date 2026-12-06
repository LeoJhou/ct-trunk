/* CT 閱片自我測驗：軀幹 CT 與頭部 CT 兩頁共用同一份檔案（兩邊的 web/quiz.js 內容必須一致，改一邊就複製到另一邊）。
   頁面只提供 QZ.init(adapter)，以及 drawPane／bindPane／readout／goStep／switchCase 裡的幾個呼叫點。 */
(function(){
'use strict';
const QZ={};window.QZ=QZ;
let A=null;                       // 頁面提供的差異部分
const MAG='#ff4fd8',OKC='#2fa86b',BADC='#e0524d';
const $q=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const shuf=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]];}return a;};
const pick=a=>a[Math.random()*a.length|0];
const LS={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d;}catch(e){return d;}},
          set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}};
const lk=n=>'ctq-'+A.id+'-'+n;
const DEF={types:['name','loc'],scope:'tour',grps:null,numbered:false,views:['ax'],n:10};
let cfg=null,R=null,saved=null;

/* ---------- 紀錄：雲端（data/users/<id>/）或這台裝置 ---------- */
const ST={where:'local',note:'',refs:null,wrong:{items:{}},rounds:{list:[]},q:{}};
function loadLocal(){
  ST.wrong=LS.get(lk('wrong'),{items:{}});if(!ST.wrong||typeof ST.wrong.items!=='object')ST.wrong={items:{}};
  ST.rounds=LS.get(lk('rounds'),{list:[]});if(!ST.rounds||!Array.isArray(ST.rounds.list))ST.rounds={list:[]};
}
async function initCloud(){
  if(typeof claude==='undefined'||!claude||typeof claude.use!=='function')return;
  ST.where='wait';panel();
  try{
    const [db,user]=await Promise.all([claude.use('db'),claude.use('user')]);
    if(!db||!user)throw {code:'none'};
    const uid=await user.id();if(!uid)throw {code:'none'};
    const col=db.collection('data/users/'+uid);
    const refs={wrong:col.doc('wrong'),rounds:col.doc('rounds')};
    const tm=new Promise((_,rej)=>setTimeout(()=>rej({code:'timeout'}),10000));
    const [w,r]=await Promise.race([Promise.all([refs.wrong.get(),refs.rounds.get()]),tm]);
    ST.refs=refs;ST.where='cloud';
    const wd=w.exists?w.data():null,rd=r.exists?r.data():null;
    if(wd&&wd.items&&typeof wd.items==='object')ST.wrong={items:wd.items};
    else if(Object.keys(ST.wrong.items).length)save('wrong');      // 雲端還沒有：把這台裝置的錯題本帶上去
    if(rd&&Array.isArray(rd.list))ST.rounds={list:rd.list};
    else if(ST.rounds.list.length)save('rounds');
    LS.set(lk('wrong'),ST.wrong);LS.set(lk('rounds'),ST.rounds);
  }catch(e){
    ST.where='local';
    const c=e&&e.code;
    if(c&&c!=='none')ST.note=c==='timeout'?'雲端沒有回應，改存這台裝置。':`雲端讀取失敗（${c}），改存這台裝置。`;
  }
  panel();
}
async function setRetry(ref,data){
  try{await ref.set(data);}
  catch(e){if(e&&e.code==='unavailable'){await new Promise(r=>setTimeout(r,1500));await ref.set(data);}else throw e;}
}
function save(n){
  LS.set(lk(n),ST[n]);
  if(ST.where!=='cloud')return;
  const w=ST.q[n]||(ST.q[n]={busy:false,dirty:false});
  if(w.busy){w.dirty=true;return;}
  w.busy=true;
  (async()=>{
    try{do{w.dirty=false;await setRetry(ST.refs[n],JSON.parse(JSON.stringify(ST[n])));}while(w.dirty&&ST.where==='cloud');}
    catch(e){
      ST.where='local';
      const c=e&&e.code;
      ST.note=c==='invalid_argument'||c==='not_granted'?'你的權限不能寫入雲端紀錄（被分享成「檢視」時就是這樣），這次改存這台裝置。'
        :`雲端寫入失敗（${c||'錯誤'}），這次改存這台裝置。`;
      panel();
    }
    w.busy=false;
  })();
}
function record(it,ok){
  const W=ST.wrong.items;
  if(ok){if(W[it.k]){delete W[it.k];save('wrong');}return;}
  const o=W[it.k]||{n:0};o.n++;o.t=Date.now();o.c=A.caseKey();W[it.k]=o;save('wrong');
}

/* ---------- 題庫 ---------- */
const numRe=()=>A.numberedRe||/^rib_|^vertebrae_/;
const pres=()=>new Set(cs().m.present);
function ptGroups(){const m=new Map();for(const p of A.points()){if(!m.has(p.en))m.set(p.en,[]);m.get(p.en).push(p);}return m;}
function winMap(){
  const m={},P=A.points();
  for(const s of A.steps()){
    const w={w:s.w,thk:s.thk};const put=k=>{if(!m[k])m[k]=w;};
    (s.hl||[]).forEach(k=>{if(KEY2I[k])put('L:'+k);});
    if(s.grp)LAB.forEach(L=>{if(L.g===s.grp)put('L:'+L.key);});
    (s.pts||[]).forEach(id=>{const p=P.find(q=>q.id===id);if(p)put('P:'+p.en);});
  }
  return m;
}
function buildPool(retry){
  const C=cs();if(!C)return [];
  const ps=pres(),re=numRe(),PG=ptGroups(),out=new Map(),P=A.points();
  const okLab=(l,anyNum)=>l&&ps.has(l)&&C.m.zrange[l]&&(anyNum||cfg.numbered||!re.test(LAB[l-1].key));
  const addL=(l,anyNum)=>{if(okLab(l,anyNum)){const L=LAB[l-1];out.set('L:'+L.key,{k:'L:'+L.key,t:'lab',l,en:L.en,zh:L.zh,g:L.g});}};
  const addP=en=>{const a=PG.get(en);if(a)out.set('P:'+en,{k:'P:'+en,t:'pt',en,zh:a[0].zh,insts:a});};
  if(retry){
    for(const k of Object.keys(ST.wrong.items)){if(k.startsWith('L:'))addL(KEY2I[k.slice(2)],true);else if(k.startsWith('P:'))addP(k.slice(2));}
  }else if(cfg.scope==='tour'){
    for(const s of A.steps()){
      (s.hl||[]).forEach(k=>addL(KEY2I[k]));
      if(s.grp)LAB.forEach((L,i)=>{if(L.g===s.grp)addL(i+1);});
      (s.pts||[]).forEach(id=>{const p=P.find(q=>q.id===id);if(p)addP(p.en);});
    }
  }else{
    const gs=new Set(cfg.grps||Object.keys(GROUPS).concat('_pt'));
    LAB.forEach((L,i)=>{if(gs.has(L.g))addL(i+1);});
    if(gs.has('_pt'))PG.forEach((a,en)=>addP(en));
  }
  const wm=winMap();
  return [...out.values()].map(it=>{const w=wm[it.k];
    it.w=(w&&w.w)||(it.t==='lab'&&A.groupWin[it.g])||A.defWin;it.thk=w&&w.thk;return it;});
}

/* ---------- 幾何 ---------- */
const GEO={};
function geo(l){
  const key=A.caseKey()+':'+l;if(GEO[key])return GEO[key];
  const C=cs(),zr=C.m.zrange[l],XY=C.X*C.Y,lab=C.lab,areas=[];let mx=0,bz=zr[0];
  for(let z=zr[0];z<=zr[1];z++){let n=0;const b=z*XY;for(let p=0;p<XY;p++)if(lab[b+p]===l)n++;areas.push(n);if(n>mx){mx=n;bz=z;}}
  let sx=0,sy=0,n=0;const b=bz*XY;
  for(let p=0;p<XY;p++)if(lab[b+p]===l){sx+=p%C.X;sy+=(p/C.X)|0;n++;}
  const zs=[];areas.forEach((a,k)=>{if(a>=mx*0.4)zs.push(zr[0]+k);});
  return GEO[key]={mx,bz,zs,zr,cx:n?Math.round(sx/n):C.X>>1,cy:n?Math.round(sy/n):C.Y>>1};
}
const v2x=(v,i,j,s)=>v==='ax'?[i,j,s]:v==='cor'?[i,s,j]:[s,i,j];
function labAt(v,s,i,j){
  const C=cs(),D=dimsOf(v,C);if(i<0||j<0||i>=D.w||j>=D.h)return 0;
  const [x,y,z]=v2x(v,i,j,s);return C.lab[(z*C.Y+y)*C.X+x];
}
function planeCount(v,s,l){
  const C=cs(),G=geo(l);let n=0;
  for(let z=G.zr[0];z<=G.zr[1];z++){
    if(v==='cor'){const b=(z*C.Y+s)*C.X;for(let x=0;x<C.X;x++)if(C.lab[b+x]===l)n++;}
    else{for(let y=0;y<C.Y;y++)if(C.lab[(z*C.Y+y)*C.X+s]===l)n++;}
  }
  return n;
}
function planeLabs(v,s){
  const C=cs(),D=dimsOf(v,C),m=new Map();
  for(let j=0;j<D.h;j++)for(let i=0;i<D.w;i++){const l=labAt(v,s,i,j);if(l)m.set(l,(m.get(l)||0)+1);}
  return m;
}
const sliceIn=(v,cur)=>v==='ax'?cur[2]:v==='cor'?cur[1]:cur[0];
function ptsNear(v,s){return A.points().filter(p=>Math.abs(toIJ(v,p.p[1],p.p[2],p.p[0])[2]-s)<=A.ptTol(v));}

/* ---------- 出題 ---------- */
function swapKey(k){const r=k.replace(/(^|_)(left|right)(?=_|$)/,(m,a,b)=>a+(b==='left'?'right':'left'));return r!==k?r:null;}
function swapEn(e){const r=e.replace(/\b(Right|Left|right|left)\b/,m=>({Right:'Left',Left:'Right',right:'left',left:'right'})[m]);return r!==e?r:null;}
function makeQ(it){
  const types=cfg.types.length?cfg.types:['name'];
  const type=pick(types);const ov=cfg.views.filter(x=>x!=='ax');let v=ov.length&&Math.random()<.5?pick(ov):'ax';
  let cur,p=null;
  if(it.t==='lab'){
    const G=geo(it.l);if(G.mx<12)return null;
    const z=pick(G.zs);cur=[G.cx,G.cy,z];
    if(v==='cor'){if(planeCount('cor',G.cy,it.l)>=15)cur=[G.cx,G.cy,G.bz];else v='ax';}
    else if(v==='sag'){if(planeCount('sag',G.cx,it.l)>=15)cur=[G.cx,G.cy,G.bz];else v='ax';}
  }else{p=pick(it.insts);cur=[p.p[1],p.p[2],p.p[0]];}
  const q={it,type,v,cur,p,w:it.w,thk:it.thk,phase:'ask',mark:null};
  if(type==='name')q.opts=makeOpts(q);
  return q;
}
function makeOpts(q){
  const it=q.it,s=sliceIn(q.v,q.cur),pl=planeLabs(q.v,s),ps=pres(),re=numRe();
  const anyNum=cfg.numbered||(it.t==='lab'&&re.test(LAB[it.l-1].key));
  const seen=new Set([it.en]),out=[];
  const push=o=>{if(out.length<3&&o&&!seen.has(o.en)){seen.add(o.en);out.push(o);}};
  const L2o=l=>({en:LAB[l-1].en,zh:LAB[l-1].zh});
  const okL=l=>l&&l!==it.l&&(anyNum||!re.test(LAB[l-1].key));
  const inPl=[...pl.keys()].filter(okL),all=[...ps].filter(okL),PG=ptGroups(),tiers=[];
  if(it.t==='lab'){
    const ck=swapKey(LAB[it.l-1].key),cl=ck&&KEY2I[ck];
    tiers.push(cl?[L2o(cl)]:[]);
    tiers.push(inPl.filter(l=>LAB[l-1].g===it.g).map(L2o));
    tiers.push(inPl.filter(l=>LAB[l-1].g!==it.g).map(L2o));
    tiers.push(all.filter(l=>LAB[l-1].g===it.g).map(L2o));
    tiers.push(all.map(L2o));
  }else{
    const sw=swapEn(it.en);
    tiers.push(sw&&PG.has(sw)?[{en:sw,zh:PG.get(sw)[0].zh}]:[]);
    tiers.push(ptsNear(q.v,s).filter(p=>p.en!==it.en).map(p=>({en:p.en,zh:p.zh})));
    tiers.push(inPl.map(L2o));
    tiers.push([...PG.entries()].map(([en,a])=>({en,zh:a[0].zh})));
    tiers.push(all.map(L2o));
  }
  for(const t of tiers){shuf(t).forEach(push);if(out.length>=3)break;}
  return shuf(out.concat([{en:it.en,zh:it.zh,ok:true}]));
}

/* ---------- 每一題的畫面狀態 ---------- */
function snap(){return {names:S.names,ov:S.ov,hl:S.hl,pts:S.pts,smp:S.smp,sel:S.sel,tri:S.tri,view:S.view,zoom:S.zoom,
  panX:S.panX,panY:S.panY,thk:S.thk,proj:S.proj,inv:S.inv,win:S.win,W:S.W,L:S.L,cur:Object.assign({},S.cur),lay:PACS.snapLay()};}
function restore(o){
  if(o.lay)PACS.restoreLay(o.lay);
  Object.assign(S,{names:o.names,ov:o.ov,hl:o.hl,pts:o.pts,smp:o.smp,sel:o.sel,tri:o.tri,view:o.view,zoom:o.zoom,panX:o.panX,panY:o.panY,
    win:o.win,W:o.W,L:o.L,cur:o.cur});
  if(o.thk!==undefined)S.thk=o.thk;
  S.inv=!!o.inv;
  if(o.proj)S.proj=o.proj;
  syncChk();setLUT();layoutPanes();showCard();renderAll();
}
function syncChk(){if(typeof syncUI==='function')syncUI();}
function lock(on){document.querySelectorAll('[data-lock]').forEach(e=>e.disabled=on);}
function goQ(q,keepWin){
  S.tri=false;S.view=q.v;S.zoom=1;S.panX=S.panY=0;S.sel=null;S.smp=null;S.names=false;
  if(saved&&saved.thk!==undefined)S.thk=q.thk||A.defThk||saved.thk;
  S.cur={x:q.cur[0],y:q.cur[1],z:q.cur[2]};
  S.hl=new Set();S.pts=new Set();S.ov=false;
  if(q.type==='name'&&q.it.t==='lab'){S.ov=true;S.hl=new Set([q.it.l]);}
  syncChk();
  if(!keepWin)setWin(q.w);
  layoutPanes();showCard();
}
function visibleNow(q){
  const v=S.tri?'ax':S.view,s=sliceOf(v);
  if(q.it.t==='lab'){const D=dimsOf(v,cs());for(let j=0;j<D.h;j+=1)for(let i=0;i<D.w;i+=1)if(labAt(v,s,i,j)===q.it.l)return true;return false;}
  return q.it.insts.some(p=>Math.abs(toIJ(v,p.p[1],p.p[2],p.p[0])[2]-s)<=A.ptTol(v));
}
function reveal(q){
  S.names=true;
  if(q.it.t==='lab'){S.ov=true;S.hl=new Set([q.it.l]);S.pts=new Set();}
  else{S.hl=new Set();S.pts=new Set(q.it.insts.map(p=>p.id));}
  if(!visibleNow(q)){S.tri=false;S.view=q.v;S.cur={x:q.cur[0],y:q.cur[1],z:q.cur[2]};layoutPanes();}
  syncChk();renderAll();
}

/* ---------- 一輪 ---------- */
function start(retry){
  const C=cs();if(!C)return;
  const pool=buildPool(retry);if(!pool.length)return;
  if(!R){if(S.tour>=0)endTour();saved=snap();lock(true);PACS.quizStart();}
  shuf(pool);
  if(retry)pool.sort((a,b)=>(ST.wrong.items[b.k]||{n:0}).n-(ST.wrong.items[a.k]||{n:0}).n);
  R={items:pool.slice(0,cfg.n),k:-1,ok:0,res:[],retry,mode:cfg.types.slice().sort().join('+'),done:false,q:null};
  const tb=$q('.tabs button[data-t="quiz"]');
  if(innerWidth>1000&&tb&&tb.getAttribute('aria-selected')!=='true')tb.click();
  place();next();
  if(innerWidth<=1000)setTimeout(()=>{const b=$q('#stage');if(b)b.scrollIntoView({behavior:'smooth',block:'start'});},30);
}
function next(){
  S.sel=null;showCard();
  R.k++;R.q=null;
  while(R.k<R.items.length){const q=makeQ(R.items[R.k]);if(q){R.q=q;break;}R.items.splice(R.k,1);}
  if(!R.q){finish();return;}
  goQ(R.q);panel();renderBox();
}
function answer(ok,o){
  const q=R.q;if(!q||q.phase!=='ask')return;
  Object.assign(q,o||{});q.ok=ok;q.phase='done';
  if(ok)R.ok++;R.res.push({it:q.it,ok});record(q.it,ok);
  reveal(q);renderBox();
}
function judgeLoc(q){
  const m=q.mark,l0=labAt(m.v,m.s,m.i,m.j);
  q.got=l0?`${LAB[l0-1].en} ${LAB[l0-1].zh}`:'沒有分區的位置';
  if(q.it.t==='lab'){
    const ri=m.ri+.5,rj=m.rj+.5,I=Math.ceil(ri),J=Math.ceil(rj);
    for(let dj=-J;dj<=J;dj++)for(let di=-I;di<=I;di++){
      if((di*di)/(ri*ri)+(dj*dj)/(rj*rj)>1)continue;
      if(labAt(m.v,m.s,m.i+di,m.j+dj)===q.it.l)return true;
    }
    return false;
  }
  const D=dimsOf(m.v,cs());let mm=1e9,px=1e9,np=null,nd=1e9;
  for(const p of q.it.insts){const [pi,pj,sl]=toIJ(m.v,p.p[1],p.p[2],p.p[0]);if(Math.abs(sl-m.s)>A.ptTol(m.v))continue;
    mm=Math.min(mm,Math.hypot((pi-m.i)*D.sw,(pj-m.j)*D.sh));px=Math.min(px,Math.hypot((pi-m.i)*m.kx,(pj-m.j)*m.ky));}
  for(const p of ptsNear(m.v,m.s)){const [pi,pj]=toIJ(m.v,p.p[1],p.p[2],p.p[0]);const dd=Math.hypot((pi-m.i)*m.kx,(pj-m.j)*m.ky);if(dd<nd){nd=dd;np=p;}}
  if(np&&nd<=24)q.got=`${np.en} ${np.zh}`;
  return mm<=15||px<=24;
}
function finish(){
  R.done=true;R.q=null;S.sel=null;showCard();
  if(R.res.length){
    ST.rounds.list.unshift({t:Date.now(),case:A.caseKey(),n:R.res.length,ok:R.ok,mode:R.mode,retry:!!R.retry});
    ST.rounds.list=ST.rounds.list.slice(0,30);save('rounds');
  }
  renderAll();panel();renderBox();
}
function stop(){
  if(!R)return;
  R=null;lock(false);
  if(saved){const o=saved;saved=null;restore(o);}
  renderBox();panel();
}
QZ.stop=stop;
QZ.busy=()=>!!(R&&R.q&&R.q.phase==='ask');
QZ.on=()=>!!R;

/* ---------- 頁面呼叫點 ---------- */
QZ.tap=(P,h,ptype)=>{
  if(!R||!R.q||R.q.phase!=='ask')return false;
  const q=R.q;if(q.type!=='loc')return true;
  const T=P.tf,d=DPR(),[i,j,s]=toIJ(P.v,h.x,h.y,h.z),r=ptype==='mouse'?6:10;
  q.mark={v:P.v,s,i,j,r,ri:r*d/T.kx,rj:r*d/T.ky,kx:T.kx/d,ky:T.ky/d};
  renderAll();renderBox();return true;
};
function anchorIn(P,l){
  const L=P.labs,w=P.tf.w,h=P.tf.h;let n=0,sx=0,sy=0;
  for(let j=0,p=0;j<h;j++)for(let i=0;i<w;i++,p++)if(L[p]===l){n++;sx+=i;sy+=j;}
  if(n<3)return null;
  const cx=sx/n,cy=sy/n;let bi=-1,bj=-1,bd=1e18;
  for(let j=0,p=0;j<h;j++)for(let i=0;i<w;i++,p++)if(L[p]===l){const dd=(i-cx)**2+(j-cy)**2;if(dd<bd){bd=dd;bi=i;bj=j;}}
  return [bi,bj];
}
function arrow(g,T,X,Y,d,gap){
  const cx=T.ox+T.w*T.kx/2,cy=T.oy+T.h*T.ky/2,W=g.canvas.width,H=g.canvas.height,L=60*d;
  let dx=X-cx,dy=Y-cy,n=Math.hypot(dx,dy);if(n<1){dx=-1;dy=-1;n=Math.SQRT2;}dx/=n;dy/=n;
  let tx=X+dx*(gap+L),ty=Y+dy*(gap+L);
  if(tx<4*d||ty<4*d||tx>W-4*d||ty>H-4*d){dx=-dx;dy=-dy;tx=X+dx*(gap+L);ty=Y+dy*(gap+L);}
  const hx=X+dx*gap,hy=Y+dy*gap,px=-dy,py=dx,hl=14*d,hw=7.5*d;
  g.save();g.lineCap='round';
  for(const [c,lw] of [['#000',6.5*d],[MAG,3*d]]){g.strokeStyle=c;g.lineWidth=lw;g.beginPath();g.moveTo(tx,ty);g.lineTo(hx+dx*hl*.8,hy+dy*hl*.8);g.stroke();}
  g.beginPath();g.moveTo(hx,hy);g.lineTo(hx+dx*hl+px*hw,hy+dy*hl+py*hw);g.lineTo(hx+dx*hl-px*hw,hy+dy*hl-py*hw);g.closePath();
  g.fillStyle=MAG;g.strokeStyle='#000';g.lineWidth=1.5*d;g.fill();g.stroke();g.restore();
}
function ring(g,X,Y,r,col,d){
  g.save();g.lineWidth=4.5*d;g.strokeStyle='#000';g.beginPath();g.arc(X,Y,r,0,7);g.stroke();
  g.lineWidth=2.2*d;g.strokeStyle=col;g.beginPath();g.arc(X,Y,r,0,7);g.stroke();g.restore();
}
QZ.draw=(P,g,T,d)=>{
  if(!R||!R.q)return;
  const q=R.q,s=sliceOf(P.v),sx=i=>T.ox+(i+.5)*T.kx,sy=j=>T.oy+(j+.5)*T.ky;
  if(q.type==='name'&&q.phase==='ask'){
    if(q.it.t==='lab'){const a=anchorIn(P,q.it.l);if(a)arrow(g,T,sx(a[0]),sy(a[1]),d,3*d);}
    else{
      const cand=[q.p].concat(q.it.insts.filter(p=>p!==q.p));
      const p=cand.find(p=>Math.abs(toIJ(P.v,p.p[1],p.p[2],p.p[0])[2]-s)<=A.ptTol(P.v));
      if(p){const [i,j]=toIJ(P.v,p.p[1],p.p[2],p.p[0]);ring(g,sx(i),sy(j),8*d,MAG,d);arrow(g,T,sx(i),sy(j),d,11*d);}
    }
  }
  const m=q.mark;
  if(m&&m.v===P.v&&m.s===s){
    const X=sx(m.i),Y=sy(m.j),col=q.phase==='ask'?MAG:(q.ok?OKC:BADC),r=Math.max(5*d,m.ri*T.kx);
    ring(g,X,Y,r,col,d);
    g.save();g.fillStyle=col;g.strokeStyle='#000';g.lineWidth=1*d;g.beginPath();g.arc(X,Y,2.5*d,0,7);g.fill();g.stroke();g.restore();
  }
};

/* ---------- 題目框 ---------- */
function renderBox(){
  const box=$q('#qz-box');if(!box)return;
  if(!R){box.hidden=true;box.innerHTML='';return;}
  box.hidden=false;
  let h='';
  if(R.done){
    const n=R.res.length,bad=R.res.filter(r=>!r.ok),wr=buildPool(true).length;
    h=`<div class="qz-top"><span>本輪結束</span></div>`;
    h+=n?`<p class="qz-score">${R.ok}／${n}<small>${Math.round(R.ok/n*100)}%</small></p>`:`<p class="hint">這一輪沒有作答。</p>`;
    if(bad.length)h+=`<p class="qz-sub">錯的題目（已進錯題本）</p><ul class="qz-list">${bad.map(r=>`<li>${esc(r.it.en)}<small>${esc(r.it.zh)}</small></li>`).join('')}</ul>`;
    else if(n)h+=`<p class="hint">全對。</p>`;
    h+=`<div class="qz-row"><button class="pri" data-a="again">再一輪</button><button data-a="retry"${wr?'':' disabled'}>錯題重練（${wr}）</button><button data-a="end">結束</button></div>`;
  }else{
    const q=R.q,it=q.it,n=R.items.length;
    h=`<div class="qz-top"><span>第 ${R.k+1}／${n} 題</span><span>答對 ${R.ok}</span><button class="qz-end" data-a="end">結束測驗</button></div>`;
    if(q.type==='name'){
      h+=`<p class="qz-ask">${it.t==='pt'?'洋紅圓圈標的是什麼？':'洋紅箭頭指的上色構造是什麼？'}</p><div class="qz-opts">`+
        q.opts.map((o,i)=>{const c=q.phase==='done'?(o.ok?' ok':i===q.pick?' bad':''):'';
          return `<button class="qz-o${c}" data-o="${i}"${q.phase==='done'?' disabled':''}><span class="qz-k">${i+1}</span><span>${esc(o.en)}<small>${esc(o.zh)}</small></span></button>`;}).join('')+`</div>`;
    }else{
      h+=`<p class="qz-ask">在影像上點出：<b>${esc(it.en)}</b><small>${esc(it.zh)}</small></p>`;
      if(q.phase==='ask')h+=`<p class="hint">可以換層、調窗、縮放；點一下放標記（可重點），再按「確定」。${it.t==='pt'?'這是閱片點，點在它附近約 1.5 cm 內算對。':'標記圈碰到這個分區就算對。'}</p>`;
    }
    if(q.phase==='ask'){
      h+=`<div class="qz-row">${q.type==='loc'?`<button class="pri" data-a="ok"${q.mark?'':' disabled'}>確定</button>`:''}<button data-a="skip">不會</button><button data-a="back">回題目層</button></div>`;
    }else{
      const why=q.skip?'不會':q.ok?'答對':'答錯';
      h+=`<p class="qz-res ${q.ok?'ok':'bad'}">${q.ok?'✓':'✗'} ${why}：${esc(it.en)} <small>${esc(it.zh)}</small>`+
        (!q.ok&&q.type==='loc'&&q.mark?`<br><small>你點到的是 ${esc(q.got)}</small>`:'')+`</p>`;
      h+=`<div class="qz-row"><button data-a="info">看說明</button><button class="pri" data-a="next">${R.k+1<n?'下一題':'看成績'}</button></div>`;
    }
  }
  box.innerHTML=h;
  box.querySelectorAll('button[data-o]').forEach(b=>b.onclick=()=>choose(+b.dataset.o));
  box.querySelectorAll('button[data-a]').forEach(b=>b.onclick=()=>act(b.dataset.a));
}
function choose(i){
  const q=R&&R.q;if(!q||q.type!=='name'||q.phase!=='ask'||!q.opts[i])return;
  answer(!!q.opts[i].ok,{pick:i});
}
function act(a){
  if(a==='end')return stop();
  if(a==='again')return start(false);
  if(a==='retry')return start(true);
  const q=R&&R.q;if(!q)return;
  if(a==='ok'&&q.mark&&q.phase==='ask')return answer(judgeLoc(q));
  if(a==='skip'&&q.phase==='ask'){if(q.type==='loc'&&q.mark)judgeLoc(q);return answer(false,{skip:true});}
  if(a==='back'){S.tri=false;S.zoom=1;S.panX=S.panY=0;const vc=S.view!==q.v;S.view=q.v;S.cur={x:q.cur[0],y:q.cur[1],z:q.cur[2]};if(vc)layoutPanes();renderAll();return;}
  if(a==='next')return next();
  if(a==='info'){
    if(q.it.t==='lab')S.sel={t:'lab',i:q.it.l};
    else{const v=S.tri?'ax':S.view,s=sliceOf(v);
      const p=q.it.insts.find(p=>Math.abs(toIJ(v,p.p[1],p.p[2],p.p[0])[2]-s)<=A.ptTol(v))||q.p;S.sel={t:'pt',id:p.id};}
    showCard();renderAll();
    const c=$q('#card');if(c&&innerWidth<=640)setTimeout(()=>c.scrollIntoView({behavior:'smooth',block:'nearest'}),30);
  }
}
function place(){
  const box=$q('#qz-box'),st=$q('#stage'),tp=$q('#tp-quiz');if(!box||!st||!tp)return;
  if(innerWidth<=1000){if(box.parentElement!==st.parentElement)st.after(box);}
  else if(box.parentElement!==tp)tp.appendChild(box);
}

/* ---------- 設定面板 ---------- */
const TYPES=[['name','說名稱（四選一）'],['loc','點位置']];
const VIEWS=[['ax','軸'],['cor','冠'],['sag','矢']];
function saveCfg(){LS.set(lk('cfg'),cfg);}
function fmtT(t){const d=new Date(t);return `${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;}
let panelTimer=0;
function panel(){
  const el=$q('#qz-set');if(!el||!A)return;
  if(R){
    el.innerHTML=innerWidth<=1000?`<p class="hint">測驗進行中，題目在影像下方。</p><div class="qz-row"><button data-a="end">結束測驗</button></div>`:'';
    el.querySelectorAll('button[data-a]').forEach(b=>b.onclick=()=>act(b.dataset.a));
    return;
  }
  const C=cs();
  if(!C){el.innerHTML='<p class="hint">影像載入中…</p>';clearTimeout(panelTimer);panelTimer=setTimeout(panel,600);return;}
  const pool=buildPool(false),wr=buildPool(true).length,ps=pres(),re=numRe();
  const gl=Object.keys(GROUPS).filter(g=>LAB.some((L,i)=>L.g===g&&ps.has(i+1)));
  const gsel=new Set(cfg.grps||gl.concat('_pt'));
  const hasNum=LAB.some((L,i)=>ps.has(i+1)&&re.test(L.key));
  const chip=(f,k,t,on,dis)=>`<button data-f="${f}" data-k="${k}" aria-pressed="${on}"${dis?' disabled':''}>${t}</button>`;
  let h=`<p class="hint qz-intro">在正常 CT 上認構造：看標記說出名稱，或給名稱在影像上點出來。題目用畫面上這一組：<b>${esc(A.caseLabel())}</b>${A.switchHint?'；'+A.switchHint:''}。</p>`;
  h+=`<div class="qz-f"><div class="qz-l">題型</div><div class="qz-chips">${TYPES.map(([k,t])=>chip('types',k,t,cfg.types.includes(k))).join('')}</div></div>`;
  h+=`<div class="qz-f"><div class="qz-l">範圍</div><div class="seg qz-seg">${[['tour','導覽裡的構造'],['grp','自選系統']].map(([k,t])=>`<button data-f="scope" data-k="${k}" aria-pressed="${cfg.scope===k}">${t}</button>`).join('')}</div>`;
  if(cfg.scope==='grp')h+=`<div class="qz-chips" style="margin-top:6px">${gl.map(g=>chip('grps',g,GROUPS[g],gsel.has(g))).join('')}${A.points().length?chip('grps','_pt','閱片點',gsel.has('_pt')):''}</div>`;
  else h+=`<p class="hint" style="margin:4px 0 0">導覽步驟標示的分區與閱片點。</p>`;
  if(hasNum)h+=`<label class="chk qz-num"><input type="checkbox" data-f="numbered"${cfg.numbered?' checked':''}>${A.numLabel||'含肋骨、椎體逐節編號'}</label>`;
  h+=`</div>`;
  h+=`<div class="qz-f"><div class="qz-l">切面</div><div class="qz-chips">${VIEWS.map(([k,t])=>chip('views',k,t,k==='ax'||cfg.views.includes(k),k==='ax')).join('')}</div><p class="hint" style="margin:4px 0 0">以軸切面為主；勾冠、矢會混著出，那一面截到太少的題目改用軸切面。</p></div>`;
  h+=`<div class="qz-f"><div class="qz-l">題數</div><div class="seg qz-seg">${[10,20,30].map(n=>`<button data-f="n" data-k="${n}" aria-pressed="${cfg.n===n}">${n}</button>`).join('')}</div></div>`;
  h+=`<p class="hint">可出題數：${pool.length}${pool.length&&pool.length<cfg.n?`（比題數少，這一輪出 ${pool.length} 題）`:''}</p>`;
  h+=`<button class="start" data-a="go"${pool.length&&cfg.types.length?'':' disabled'}>開始測驗</button>`;
  h+=`<div class="qz-row" style="margin-top:0"><button data-a="retry"${wr?'':' disabled'}>錯題重練（${wr}）</button></div>`;
  const rl=ST.rounds.list.slice(0,5);
  h+=`<h4 class="qz-h">最近成績</h4>`+(rl.length?`<ul class="qz-list qz-rounds">${rl.map(r=>`<li><span>${fmtT(r.t)}</span><span>${esc(A.caseName?A.caseName(r.case):r.case)}${r.retry?'・錯題重練':''}</span><b>${r.ok}／${r.n}</b></li>`).join('')}</ul>`:`<p class="hint">還沒有紀錄。</p>`);
  const where=ST.where==='cloud'?'雲端（你的帳號，換裝置也看得到）':ST.where==='wait'?'連線中…（先存這台裝置）':'這台裝置的瀏覽器';
  h+=`<p class="hint">紀錄存在：${where}。${ST.note?esc(ST.note):''}${ST.where==='local'&&!ST.note&&typeof claude!=='undefined'?'沒有登入、或權限只能檢視時存不了雲端。':''}</p>`;
  h+=`<p class="hint">說名稱的干擾選項優先挑對側同名、同一層、同一系統的構造。桌面可用數字鍵 1–4 作答、Enter 確定或下一題。分區來自 TotalSegmentator 模型，邊界可能和教科書略有出入。</p>`;
  el.innerHTML=h;
  el.querySelectorAll('button[data-f]').forEach(b=>b.onclick=()=>{
    const f=b.dataset.f,k=b.dataset.k;
    if(f==='types'){cfg.types=cfg.types.includes(k)?cfg.types.filter(x=>x!==k):cfg.types.concat(k);}
    else if(f==='views'){if(k!=='ax')cfg.views=cfg.views.includes(k)?cfg.views.filter(x=>x!==k):cfg.views.concat(k);}
    else if(f==='scope')cfg.scope=k;
    else if(f==='n')cfg.n=+k;
    else if(f==='grps'){const s=new Set(cfg.grps||gl.concat('_pt'));s.has(k)?s.delete(k):s.add(k);cfg.grps=[...s];}
    saveCfg();panel();
  });
  const nb=el.querySelector('input[data-f="numbered"]');if(nb)nb.onchange=()=>{cfg.numbered=nb.checked;saveCfg();panel();};
  el.querySelectorAll('button[data-a]').forEach(b=>b.onclick=()=>act(b.dataset.a==='go'?'again':b.dataset.a));
}
QZ.panel=panel;

/* ---------- 初始化 ---------- */
const CSS=`
.qz-f{margin:0 0 12px}
.qz-l{font-size:12px;color:var(--mute);margin:0 0 4px}
.qz-intro{margin:0 0 10px}
.qz-chips{display:flex;flex-wrap:wrap;gap:6px}
.qz-chips button{border:1px solid var(--line);background:var(--chip);color:var(--ink);border-radius:999px;padding:5px 11px;cursor:pointer;min-height:34px;font:inherit}
.qz-chips button[aria-pressed="true"]{background:var(--acc);color:var(--accInk);border-color:var(--acc)}
.qz-chips button:disabled{cursor:default;opacity:.8}
.qz-seg button{color:var(--ink);min-height:34px;font:inherit}
.qz-num{margin-top:8px}
.qz-h{margin:14px 0 4px;font-size:13.5px}
.qz-box{border:1px solid var(--line);border-radius:10px;background:var(--panel);padding:10px 12px 12px;color:var(--ink)}
.qz-box[hidden]{display:none}
.qz-top{display:flex;align-items:center;gap:12px;font-size:12.5px;color:var(--mute);margin-bottom:8px}
.qz-end{margin-left:auto;border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:8px;padding:4px 10px;cursor:pointer;min-height:32px;font:inherit;font-size:12.5px}
.qz-ask{margin:0 0 8px;font-size:14.5px;line-height:1.5}
.qz-ask b{font-size:16px}
.qz-ask small,.qz-o small,.qz-res small,.qz-list small{color:var(--mute);margin-left:6px;font-weight:400}
.qz-opts{display:grid;grid-template-columns:1fr;gap:6px}
.qz-o{display:flex;align-items:center;gap:8px;text-align:left;min-height:44px;border:1px solid var(--line);background:var(--chip);color:var(--ink);border-radius:9px;padding:6px 10px;cursor:pointer;font:inherit;line-height:1.3}
.qz-o:disabled{cursor:default}
.qz-o .qz-k{flex:none;width:20px;height:20px;border-radius:5px;border:1px solid var(--line);font-size:11.5px;display:inline-flex;align-items:center;justify-content:center;color:var(--mute)}
.qz-o.ok{border-color:${OKC};background:rgba(47,168,107,.2)}
.qz-o.bad{border-color:${BADC};background:rgba(224,82,77,.2)}
.qz-row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}
.qz-row button{flex:1;min-height:44px;border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:9px;padding:6px 10px;cursor:pointer;font:inherit;white-space:nowrap}
.qz-row button.pri{background:var(--acc);color:var(--accInk);border-color:var(--acc);font-weight:600}
.qz-row button:disabled{opacity:.45;cursor:default}
.qz-res{margin:10px 0 0;font-weight:600;line-height:1.5}
.qz-res.ok{color:${OKC}}.qz-res.bad{color:${BADC}}
.qz-res br+small{margin-left:0;font-weight:400}
.qz-score{font-size:28px;font-weight:700;margin:2px 0 6px}
.qz-score small{font-size:14px;color:var(--mute);margin-left:8px;font-weight:400}
.qz-sub{margin:6px 0 2px;font-size:12.5px;color:var(--mute)}
.qz-list{list-style:none;margin:0;padding:0;font-size:13px}
.qz-list li{padding:3px 0;border-bottom:1px solid var(--line)}
.qz-rounds li{display:flex;gap:8px}
.qz-rounds li span:first-child{color:var(--mute);font-variant-numeric:tabular-nums;min-width:78px}
.qz-rounds li b{margin-left:auto;font-variant-numeric:tabular-nums}
@media (hover:none){.qz-o .qz-k{display:none}}
@media (max-width:1000px){.qz-box{margin:8px 0}.qz-opts{grid-template-columns:1fr 1fr}}
`;
QZ.init=ad=>{
  A=ad;
  cfg=Object.assign({},DEF,LS.get(lk('cfg'),{}));
  if(!Array.isArray(cfg.types))cfg.types=DEF.types.slice();
  if(!Array.isArray(cfg.views))cfg.views=['ax'];
  if(![10,20,30].includes(cfg.n))cfg.n=10;
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  const tp=$q('#tp-quiz');
  if(tp)tp.innerHTML=`<div id="qz-set"></div><div class="qz-box" id="qz-box" hidden></div>`;
  const tb=$q('.tabs button[data-t="quiz"]');if(tb)tb.addEventListener('click',()=>{place();panel();});
  addEventListener('resize',()=>{place();if(R)panel();});
  document.addEventListener('keydown',e=>{
    if(!R||R.done||!R.q||e.metaKey||e.ctrlKey||e.altKey)return;
    const t=e.target;if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))return;
    if(t&&t.tagName==='BUTTON'&&(e.key==='Enter'||e.key===' '))return;
    const q=R.q;
    if(q.phase==='ask'&&q.type==='name'&&/^[1-4]$/.test(e.key)){e.preventDefault();choose(+e.key-1);}
    else if(e.key==='Enter'){
      if(q.phase==='ask'&&q.type==='loc'&&q.mark){e.preventDefault();act('ok');}
      else if(q.phase==='done'){e.preventDefault();act('next');}
    }
  });
  loadLocal();panel();initCloud();
};
})();
