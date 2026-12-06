/* 共用載入（軀幹 CT V4.6／頭部 CT V3.1 起；兩份須一致，改完用 cmp 對）
   - 下載過的檔存 IndexedDB（存 gzip 壓縮檔；鍵＝檔名|該組位元組數，改版換檔名或重建就自動重抓）
   - 每個檔失敗自動重試 3 次（1.5、4、8 秒後），串流 20 秒沒進度就中止重抓
   - 同一組的檔並行下載；解壓直接寫進最後的陣列，壓縮資料用完就放掉
   - 所有 IndexedDB 讀寫都包 try/catch：私密模式或存不了就照舊下載 */
const LOADER=(()=>{
  const DBN='ct-cache',FS='files',IX='idx',STALL=20000,WAIT=[1500,4000,8000];
  let CAP=160e6; // 快取上限（位元組，壓縮後）；超過就從最久沒用的組開始清
  const stat={hit:0,net:0};
  /* ---------- IndexedDB ---------- */
  let dbp=null;
  const rq=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
  const done=tx=>new Promise((res,rej)=>{tx.oncomplete=()=>res();tx.onerror=tx.onabort=()=>rej(tx.error||new Error('tx'));});
  function db(){
    if(dbp)return dbp;
    dbp=new Promise(res=>{
      const to=setTimeout(()=>res(null),3000); // 有些私密模式 open 不回應
      try{
        const o=indexedDB.open(DBN,1);
        o.onupgradeneeded=()=>{const d=o.result;if(!d.objectStoreNames.contains(FS))d.createObjectStore(FS);if(!d.objectStoreNames.contains(IX))d.createObjectStore(IX);};
        o.onsuccess=()=>{clearTimeout(to);res(o.result);};
        o.onerror=o.onblocked=()=>{clearTimeout(to);res(null);};
      }catch(e){clearTimeout(to);res(null);}
    });
    try{navigator.storage&&navigator.storage.estimate&&navigator.storage.estimate().then(e=>{if(e&&e.quota)CAP=Math.min(CAP,e.quota*0.5);}).catch(()=>{});}catch(e){}
    return dbp;
  }
  async function cget(key){
    try{const d=await db();if(!d)return null;
      const v=await rq(d.transaction(FS).objectStore(FS).get(key));
      if(!v||!v.d||v.d.byteLength!==v.n)return null;
      const u8=v.d instanceof Uint8Array?v.d:new Uint8Array(v.d);
      return u8[0]===0x1f&&u8[1]===0x8b?u8:null;
    }catch(e){return null;}
  }
  async function cput(key,gid,u8){
    try{const d=await db();if(!d)return;
      const tx=d.transaction([FS,IX],'readwrite');
      tx.objectStore(FS).put({n:u8.byteLength,d:u8},key);
      tx.objectStore(IX).put({g:gid,t:Date.now(),n:u8.byteLength},key);
      await done(tx);await trim(gid);
    }catch(e){}
  }
  async function touch(keys,gid){
    try{const d=await db();if(!d)return;const tx=d.transaction(IX,'readwrite'),s=tx.objectStore(IX),t=Date.now();
      for(const k of keys){const v=await rq(s.get(k));if(v){v.t=t;s.put(v,k);}}
      await done(tx);
    }catch(e){}
  }
  async function entries(){
    const d=await db();if(!d)return [];const s=d.transaction(IX).objectStore(IX);
    const [ks,vs]=await Promise.all([rq(s.getAllKeys()),rq(s.getAll())]);
    return ks.map((k,i)=>Object.assign({k},vs[i]));
  }
  async function del(keys){
    if(!keys.length)return;const d=await db();if(!d)return;
    const tx=d.transaction([FS,IX],'readwrite');for(const k of keys){tx.objectStore(FS).delete(k);tx.objectStore(IX).delete(k);}await done(tx);
  }
  async function trim(keep){ // 超過上限：整組清掉，最久沒用的先清，正在看的組不清
    try{const E=await entries();let tot=E.reduce((s,e)=>s+(e.n||0),0);if(tot<=CAP)return;
      const G={};for(const e of E){const g=G[e.g]||(G[e.g]={t:0,n:0,k:[]});g.t=Math.max(g.t,e.t||0);g.n+=e.n||0;g.k.push(e.k);}
      for(const [g,v] of Object.entries(G).sort((a,b)=>a[1].t-b[1].t)){if(tot<=CAP)break;if(g===keep)continue;await del(v.k);tot-=v.n;}
    }catch(e){}
  }
  async function prune(valid){ // 啟動時清掉不在目前 meta 裡的舊檔（改版換檔名後）
    try{const V=new Set(valid);await del((await entries()).map(e=>e.k).filter(k=>!V.has(k)));}catch(e){}
  }
  /* ---------- 下載（重試＋停住逾時） ---------- */
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  async function once(url,onp,opt){
    const ac=new AbortController();let tm,stalled=false,got=0;
    const kick=()=>{clearTimeout(tm);tm=setTimeout(()=>{stalled=true;ac.abort();},STALL);};
    const add=n=>{got+=n;onp(n);kick();};
    kick();
    try{
      const r=await fetch(url,Object.assign({signal:ac.signal},opt||{}));
      if(!r.ok){const e=new Error(url.split('/').pop()+' HTTP '+r.status);e.status=r.status;throw e;}
      if(!r.body||!r.body.getReader){const b=new Uint8Array(await r.arrayBuffer());add(b.length);return b;}
      const rd=r.body.getReader();
      const len=r.headers.get('content-encoding')?0:+r.headers.get('content-length')||0;
      let out=len?new Uint8Array(len):null,parts=[],n=0;
      for(;;){const {done:dn,value}=await rd.read();if(dn)break;
        if(out&&n+value.length<=out.length)out.set(value,n);
        else{if(out){parts.push(out.subarray(0,n));out=null;}parts.push(value);}
        n+=value.length;add(value.length);}
      if(out)return n===out.length?out:out.subarray(0,n);
      const b=new Uint8Array(n);let o=0;for(const p of parts){b.set(p,o);o+=p.length;}parts=null;return b;
    }catch(e){
      onp(-got); // 進度退回
      if(stalled)throw new Error(url.split('/').pop()+' 下載停住超過 '+STALL/1000+' 秒');
      throw e;
    }finally{clearTimeout(tm);}
  }
  async function fetchRetry(url,onp,opt){
    for(let i=0;;i++){
      try{return await once(url,onp,opt);}
      catch(e){
        const s=e.status;if(i>=WAIT.length||(s>=400&&s<500&&s!==408&&s!==429))throw e;
        await sleep(WAIT[i]);
      }
    }
  }
  /* ---------- 解壓直接寫進目標陣列 ---------- */
  const isGz=u8=>u8[0]===0x1f&&u8[1]===0x8b;
  async function unzipInto(u8,dest,off){
    if(!isGz(u8)){ // 主機已自動解壓
      if(off+u8.length>dest.length)throw new Error('資料長度不符');dest.set(u8,off);return u8.length;}
    const src=new ReadableStream({start(c){c.enqueue(u8);c.close();}});
    const rd=src.pipeThrough(new DecompressionStream('gzip')).getReader();let n=0;
    for(;;){const {done:dn,value}=await rd.read();if(dn)break;
      if(off+n+value.length>dest.length)throw new Error('資料長度不符');dest.set(value,off+n);n+=value.length;}
    return n;
  }
  async function gzip(view){ // 主機自動解壓時，存進快取前自己壓回 gzip
    const src=new ReadableStream({start(c){c.enqueue(view);c.close();}});
    return new Uint8Array(await new Response(src.pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  }
  /* 讀一組：files＝CT 分段（依 z 接起來）、lab＝分區；bytes＝meta 裡這組的位元組數（放進快取鍵）
     回傳 {vol:Int16Array, lab:Uint8Array, cached:是否全部來自快取} */
  async function load({files,lab,bytes,vox,base,onp}){
    base=base||'data/';
    const gid=files.concat(lab).join('+')+'|'+bytes;
    const names=files.concat([lab]),keys=names.map(f=>f+'|'+bytes);
    const fromNet=new Array(names.length).fill(false);
    // 全部同時開始：先查快取，沒有才下載（並行）；下載完就存快取
    const jobs=names.map((f,i)=>(async()=>{
      const c=await cget(keys[i]);if(c){stat.hit++;onp(c.length);return {d:c};}
      const b=await fetchRetry(base+f,onp);stat.net++;fromNet[i]=true;
      if(isGz(b))cput(keys[i],gid,b);
      return {d:b};
    })());
    jobs.forEach(j=>j.catch(()=>{}));
    const vol=new Int16Array(vox),vb=new Uint8Array(vol.buffer),lb=new Uint8Array(vox);
    const raw=[];let off=0;
    for(let i=0;i<names.length;i++){ // 依序解壓（下載仍並行），解完就放掉壓縮資料
      const j=await jobs[i],last=i===names.length-1,dest=last?lb:vb,o=last?0:off;
      const gz=isGz(j.d),n=await unzipInto(j.d,dest,o);j.d=null;
      if(!gz&&fromNet[i])raw.push([keys[i],dest.subarray(o,o+n)]);
      if(!last)off+=n;else if(n!==lb.length)throw new Error('分區資料長度不符');
    }
    if(off!==vb.length)throw new Error('CT 資料長度不符');
    const cached=!fromNet.some(Boolean);
    if(cached)touch(keys,gid);
    // 主機自動解壓：背景壓回 gzip 再存（不擋顯示）
    if(raw.length&&typeof CompressionStream!=='undefined')
      (async()=>{for(const [k,v] of raw){try{await cput(k,gid,await gzip(v));}catch(e){}}})();
    return {vol,lab:lb,cached};
  }
  /* ---------- 載入框：失敗時顯示「重試」 ---------- */
  function busy(){const b=document.getElementById('loadBtns');if(b)b.remove();const L=document.getElementById('loading');if(L)L.hidden=false;}
  function fail(msg,retry,back){
    const L=document.getElementById('loading');if(!L)return;L.hidden=false;
    document.getElementById('loadTxt').textContent=msg;
    let b=document.getElementById('loadBtns');if(b)b.remove();
    b=document.createElement('div');b.id='loadBtns';b.style.cssText='display:flex;gap:10px;justify-content:center';
    const mk=(t,f,main)=>{const x=document.createElement('button');x.type='button';x.textContent=t;
      x.style.cssText='font:inherit;padding:8px 18px;border-radius:6px;cursor:pointer;border:1px solid '+(main?'#5aa8ff;background:#5aa8ff;color:#06121f':'#666;background:transparent;color:#e8ebee');
      x.onclick=()=>{b.remove();if(main)document.getElementById('loadTxt').textContent='重新連線中…';f();};b.appendChild(x);};
    if(retry)mk('重試',retry,true);
    if(back)mk('回到原本那組',()=>{L.hidden=true;back();},false);
    L.appendChild(b);
  }
  return {load,fetchRetry,prune,busy,fail,stat,cget,
    json:async(url,opt)=>JSON.parse(new TextDecoder().decode(await fetchRetry(url,()=>{},opt))),
    keysFor:m=>m.files.concat([m.lab]).map(f=>f+'|'+m.bytes),
    async clear(){try{const d=await db();if(!d)return;const tx=d.transaction([FS,IX],'readwrite');tx.objectStore(FS).clear();tx.objectStore(IX).clear();await done(tx);}catch(e){}},
    async usage(){try{const E=await entries();return {files:E.length,bytes:E.reduce((s,e)=>s+(e.n||0),0),cap:CAP};}catch(e){return null;}}};
})();
