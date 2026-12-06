/* labkit.js：互動成品共通介面（CT 頭部、CT 軀幹共用；兩邊同一份）
   功能目錄（⌘K／Ctrl+K、/、頁首「功能」）＋最近新增＋帶我去、操作說明（?）、
   兩層重設（↺＋R；▾ 全部重設＋8 秒復原）、深淺切換（◐）、署名。
   放在 <head> 載入：深淺設定在畫面出現前就套上；LABKIT.init(opts) 在頁面程式最後呼叫。
   opts = {pre, name, groups:[[g,名稱]], feats:[{id,g,t,d,v,k,go}], fnew:[id],
           structs:q=>[{t,s,go}], reset1, snap, restore(o), reset0, help:html, rsHost:'#resetBtn',
           toast:msg=>void, keys:{'[':fn,…}} */
(()=>{
'use strict';
const THEMES=['auto','light','dark'],TN={auto:'跟系統',light:'淺色',dark:'深色'};
let PRE='lab',theme='auto';
const get=k=>{try{return localStorage.getItem(PRE+'.'+k);}catch(e){return null;}};
const put=(k,v)=>{try{localStorage.setItem(PRE+'.'+k,v);}catch(e){}};
function applyTheme(t){theme=THEMES.includes(t)?t:'auto';const r=document.documentElement;
  if(theme==='auto')r.removeAttribute('data-theme');else r.setAttribute('data-theme',theme);
  const b=document.getElementById('lkTheme');if(b){b.title=b.ariaLabel=`深淺：${TN[theme]}（按一下切換）`;b.dataset.t=theme;}}
// 頁面在 <head> 先呼叫 LABKIT.pre('ctHead')，在畫面出現前套上記住的深淺
function pre(p){PRE=p;applyTheme(get('theme')||'auto');}

const CSS=`
.lk-hd{margin-left:auto;display:flex;align-items:center;gap:8px}
.lk-b{border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:8px;min-width:34px;height:32px;padding:0 9px;cursor:pointer;font:inherit;font-size:13px;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center;gap:5px}
.lk-b:hover{border-color:var(--acc)}
.lk-b kbd{font:11px/1 system-ui;color:var(--mute);border:1px solid var(--line);border-radius:4px;padding:2px 4px}
.lk-b svg{width:16px;height:16px}
#author{display:flex;flex-direction:column;align-items:flex-end;font-size:12px;line-height:1.25;font-weight:600;letter-spacing:.02em;white-space:nowrap}
#author small{font-size:10.5px;font-weight:400;color:var(--mute)}
.lk-rs{display:inline-flex;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--panel);margin-left:auto;flex:0 0 auto}
.lk-rs button{border:0;background:none;color:inherit;cursor:pointer;font:inherit;padding:0}
.lk-rs #rsBtn{min-width:34px;height:30px;font-size:17px;line-height:1;padding:0 8px;display:inline-flex;align-items:center;gap:4px}
.lk-rs #rsBtn span{font-size:13px}
.lk-rs #rsMore{width:24px;font-size:10px;border-left:1px solid var(--line);color:var(--mute)}
.lk-rs button:hover{background:var(--chip)}
#rsMenu{position:fixed;inset:auto;margin:0;padding:4px;min-width:220px;max-width:calc(100vw - 24px);background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;box-shadow:0 10px 26px rgb(0 0 0/.28)}
#rsMenu.lk-nopop{display:none;z-index:60}#rsMenu.lk-nopop.on{display:block}
#rsMenu button{all:unset;box-sizing:border-box;display:block;width:100%;padding:8px 10px;border-radius:6px;cursor:pointer;font-size:13.5px;font-weight:600}
#rsMenu button small{display:block;font-weight:400;font-size:11.5px;color:var(--mute);margin-top:2px;white-space:normal}
#rsMenu button:hover,#rsMenu button:focus-visible{background:var(--chip)}
#lkUndo{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:70;background:var(--ink);color:var(--bg);border-radius:10px;padding:8px 8px 8px 14px;display:flex;align-items:center;gap:12px;box-shadow:0 8px 24px rgb(0 0 0/.3);font-size:13.5px;max-width:calc(100vw - 32px)}
#lkUndo[hidden]{display:none}
#lkUndo button{border:0;border-radius:7px;background:var(--acc);color:var(--accInk);font:inherit;font-weight:600;padding:6px 12px;cursor:pointer;min-height:32px}
.lk-dlg{border:1px solid var(--line);border-radius:12px;background:var(--panel);color:var(--ink);padding:0;width:min(640px,calc(100vw - 32px));max-height:min(80vh,760px);box-shadow:0 18px 50px rgb(0 0 0/.35)}
.lk-dlg::backdrop{background:rgb(0 0 0/.45)}
.lk-dlg[open]{display:flex;flex-direction:column}
.lk-dh{display:flex;align-items:center;gap:10px;padding:12px 14px 8px;border-bottom:1px solid var(--line)}
.lk-dh h2{font-size:16px;margin:0;flex:1}
.lk-x{border:0;background:none;color:var(--mute);font-size:22px;line-height:1;cursor:pointer;width:36px;height:36px;border-radius:8px}
.lk-x:hover{background:var(--chip);color:var(--ink)}
.lk-q{margin:10px 14px 4px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);font:inherit;font-size:14px}
.lk-q:focus{outline:2px solid var(--acc);outline-offset:-1px}
.lk-body{overflow:auto;padding:4px 14px 14px;overscroll-behavior:contain}
.lk-body h3{font-size:12.5px;color:var(--mute);margin:12px 0 4px;font-weight:600;letter-spacing:.04em}
.lk-body details{border-top:1px solid var(--line)}
.lk-body summary{cursor:pointer;padding:8px 2px;font-weight:600;font-size:13.5px;list-style-position:inside}
.lk-body summary small{color:var(--mute);font-weight:400;margin-left:6px}
.lk-it{display:flex;gap:10px;align-items:center;padding:6px 2px 6px 12px;border-left:2px solid var(--line);margin:0 0 4px 6px}
.lk-it>div{flex:1;min-width:0}
.lk-it b{font-weight:600;font-size:13.5px}
.lk-it p{margin:1px 0 0;color:var(--mute);font-size:12.5px;line-height:1.45}
.lk-v{display:inline-block;font-size:10.5px;color:var(--mute);border:1px solid var(--line);border-radius:4px;padding:0 4px;margin-left:6px;vertical-align:1px;font-weight:400}
.lk-go{border:1px solid var(--acc);color:var(--acc);background:none;border-radius:7px;font:inherit;font-size:12.5px;padding:4px 9px;cursor:pointer;white-space:nowrap;min-height:30px}
.lk-go:hover{background:var(--acc);color:var(--accInk)}
.lk-new .lk-it{border-left-color:var(--acc)}
.lk-none{color:var(--mute);font-size:13px;padding:8px 2px}
.lk-help .lk-body table{border-collapse:collapse;width:100%;font-size:13px}
.lk-help .lk-body td{border-top:1px solid var(--line);padding:5px 6px;vertical-align:top}
.lk-help .lk-body td:first-child{white-space:nowrap;color:var(--mute);width:1%}
.lk-help kbd{font:12px/1.2 ui-monospace,Menlo,monospace;border:1px solid var(--line);border-bottom-width:2px;border-radius:4px;padding:0 4px;background:var(--bg)}
.lk-open{display:block;width:100%;margin:12px 0 4px;text-align:left;border:1px solid var(--acc);background:none;color:var(--acc);border-radius:8px;padding:8px 10px;font:inherit;font-weight:600;cursor:pointer}
.lk-open:hover{background:var(--acc);color:var(--accInk)}
@keyframes lkf{0%,100%{outline-color:transparent}25%,60%{outline-color:#f5b400}}
.lk-flash{outline:3px solid transparent!important;outline-offset:2px;animation:lkf .6s ease-in-out 2;border-radius:6px}
@media (max-width:640px){
  .top{position:relative;padding-top:18px}
  .lk-hd{gap:6px}
  .top h1{white-space:nowrap;flex:none}
  .top .csel{min-width:0;flex:1 1 auto}
  .top .csel select{min-width:0;width:100%}
  .lk-hd #lkHelp,.lk-b kbd{display:none}
  .lk-b{height:36px;min-width:36px;padding:0 8px}
  #author{position:absolute;top:2px;right:var(--gutR);flex-direction:row;gap:4px;font-size:10.5px;align-items:baseline}
  #author small{font-size:9.5px}
  .lk-rs{position:sticky;right:calc(-1 * var(--gutR));margin-left:8px;box-shadow:-8px 0 8px var(--bg)}
  .lk-rs #rsBtn{height:34px}
  .lk-dlg{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0;border:0;margin:0}
  .lk-it{flex-wrap:wrap}
}`;

let O=null,fd,hd,menu,undo,undoT=0,undoLeft=0,undoSnap=null;
const $=s=>typeof s==='string'?document.querySelector(s):s;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const vis=el=>el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';
const toast=m=>{if(O&&O.toast)O.toast(m);};

function dialog(id,title,cls){
  const d=document.createElement('dialog');d.id=id;d.className='lk-dlg '+(cls||'');d.setAttribute('closedby','any');d.setAttribute('aria-labelledby',id+'T');
  d.innerHTML=`<div class="lk-dh"><h2 id="${id}T">${title}</h2><button type="button" class="lk-x" aria-label="關閉">×</button></div>`;
  d.querySelector('.lk-x').onclick=()=>d.close();
  // 鍵盤只給對話框用，不要漏到影像（Esc、空白鍵、上下鍵）
  d.addEventListener('keydown',e=>e.stopPropagation());
  // 不支援 closedby 的瀏覽器（Safari）：點背景關閉
  if(!('closedBy' in HTMLDialogElement.prototype))d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();});
  document.body.appendChild(d);return d;
}

/* ---------- 功能目錄 ---------- */
const byId=id=>O.feats.find(f=>f.id===id);
function row(f){return `<div class="lk-it"><div><b>${esc(f.t)}</b>${f.v?`<span class="lk-v">${esc(f.v)}</span>`:''}<p>${esc(f.d)}</p></div>${f.go?`<button type="button" class="lk-go" data-f="${esc(f.id)}">帶我去</button>`:''}</div>`;}
function featBuild(q){
  const B=fd.querySelector('.lk-body');q=(q||'').trim().toLowerCase();
  if(!q){
    const open=innerWidth>640;
    const nw=(O.fnew||[]).map(byId).filter(Boolean);
    let h=nw.length?`<div class="lk-new"><h3>最近新增</h3>${nw.map(row).join('')}</div>`:'';
    h+=`<h3>全部功能（${O.feats.length}）</h3>`;
    for(const [g,gn] of O.groups){const L=O.feats.filter(f=>f.g===g);if(!L.length)continue;
      h+=`<details${open?' open':''}><summary>${esc(gn)}<small>${L.length}</small></summary>${L.map(row).join('')}</details>`;}
    B.innerHTML=h;
  }else{
    const ws=q.split(/\s+/).filter(Boolean);
    const hit=s=>ws.every(w=>s.toLowerCase().includes(w));
    const F=O.feats.filter(f=>hit([f.t,f.d,f.k||'',f.v||'',(O.groups.find(x=>x[0]===f.g)||[])[1]||''].join(' ')));
    const S=O.structs?O.structs(q).slice(0,24):[];
    let h=`<h3>功能（${F.length}）</h3>`+(F.length?F.map(row).join(''):'<p class="lk-none">沒有符合的功能</p>');
    if(O.structs){h+=`<h3>構造（${S.length}）</h3>`+(S.length?S.map((s,i)=>`<div class="lk-it"><div><b>${esc(s.t)}</b><p>${esc(s.s||'')}</p></div><button type="button" class="lk-go" data-s="${i}">帶我去</button></div>`).join(''):'<p class="lk-none">目前這組沒有符合的構造</p>');}
    B.innerHTML=h;B._s=S;
  }
  B.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>goFeat(byId(b.dataset.f)));
  B.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{const s=B._s[+b.dataset.s];fd.close();s.go();});
}
function openFeat(q){
  if(hd.open)hd.close();
  const i=fd.querySelector('.lk-q');i.value=q||'';featBuild(i.value);
  if(!fd.open)fd.showModal();fd.querySelector('.lk-body').scrollTop=0;
  if(innerWidth>640||q!==undefined)i.focus();else fd.querySelector('.lk-x').focus();
}
// 帶我去：只切分頁、展開面板，捲到控制項閃兩下金框；不替使用者啟動功能
function goFeat(f){if(!f)return;fd.close();let r=f.go();
  if(r&&r.then){r.then(x=>flash(x));return;}setTimeout(()=>flash(r),90);}
function flash(r){
  if(!r)return;let msg=null,sel=r;if(typeof r==='object'&&!Array.isArray(r)&&!(r instanceof Element)){sel=r.el;msg=r.msg;}
  const L=(Array.isArray(sel)?sel:[sel]).map($).filter(Boolean),el=L.find(vis);
  if(!el){toast(msg||'這個控制在目前畫面看不到');return;}
  el.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
  const r0=el.getBoundingClientRect();if(r0.top<0||r0.bottom>innerHeight)el.scrollIntoView({block:'center',inline:'center',behavior:'smooth'});
  el.classList.remove('lk-flash');void el.offsetWidth;el.classList.add('lk-flash');
  setTimeout(()=>el.classList.remove('lk-flash'),1400);
  if(msg)toast(msg);
}

/* ---------- 兩層重設 ---------- */
function reset1(){O.reset1();}
function resetAll(){
  hideMenu();undoSnap=O.snap();O.reset0();
  undo.querySelector('span').textContent='已全部重設';undo.hidden=false;undoLeft=8000;arm();
}
let undoT0=0;
function arm(){clearTimeout(undoT);undoT0=Date.now();undoT=setTimeout(hideUndo,undoLeft);}
function pause(){clearTimeout(undoT);undoLeft=Math.max(1500,undoLeft-(Date.now()-undoT0));undoT0=Date.now();}
function hideUndo(){clearTimeout(undoT);undo.hidden=true;undoSnap=null;}
function doUndo(){const s=undoSnap;hideUndo();if(s)O.restore(s);}
const POP=Object.prototype.hasOwnProperty.call(HTMLElement.prototype,'popover');
let wasOpen=false;
function menuOpen(){return POP?menu.matches(':popover-open'):menu.classList.contains('on');}
function hideMenu(){if(!menuOpen())return;if(POP)menu.hidePopover();else menu.classList.remove('on');$('#rsMore').setAttribute('aria-expanded','false');}
function showMenu(){const b=$('#rsMore').getBoundingClientRect();
  if(POP)menu.showPopover();else menu.classList.add('on');
  const w=menu.offsetWidth,h=menu.offsetHeight;
  menu.style.left=Math.max(8,Math.min(innerWidth-w-8,b.right-w))+'px';
  menu.style.top=(b.bottom+4+h>innerHeight?Math.max(8,b.top-4-h):b.bottom+4)+'px';
  $('#rsMore').setAttribute('aria-expanded','true');menu.querySelector('button').focus();}
function rsBox(host){
  const box=document.createElement('span');box.className='lk-rs';box.id='lkRs';
  box.innerHTML=`<button type="button" id="rsBtn" aria-label="回到預設（目前畫面）" title="回到預設（R）：${esc(O.rs1Tip||'目前畫面的縮放、平移、窗值回到預設')}">↺<span>重設</span></button>`+
    `<button type="button" id="rsMore" aria-label="更多重設選項" title="全部重設" aria-haspopup="menu" aria-expanded="false">▾</button>`;
  host.replaceWith(box);
  menu=document.createElement('div');menu.id='rsMenu';menu.setAttribute('role','menu');menu.setAttribute('aria-labelledby','rsMore');
  if(POP)menu.setAttribute('popover','auto');else menu.className='lk-nopop';
  menu.innerHTML=`<button type="button" role="menuitem" id="rsAll">全部重設<small>${esc(O.rs0Tip||'回到開頁時的狀態（可復原）')}</small></button>`;
  document.body.appendChild(menu);
  $('#rsBtn').onclick=reset1;
  const more=$('#rsMore');
  more.addEventListener('pointerdown',()=>{wasOpen=menuOpen();});
  more.onclick=()=>{if(wasOpen||menuOpen()){wasOpen=false;hideMenu();return;}showMenu();};
  if(POP)menu.addEventListener('toggle',e=>{if(e.newState==='closed')more.setAttribute('aria-expanded','false');});
  else document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&e.target!==more)hideMenu();});
  menu.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();hideMenu();more.focus();}});
  $('#rsAll').onclick=resetAll;
  undo=document.createElement('div');undo.id='lkUndo';undo.setAttribute('role','status');undo.setAttribute('aria-live','polite');undo.hidden=true;
  undo.innerHTML='<span></span><button type="button">復原</button>';document.body.appendChild(undo);
  undo.querySelector('button').onclick=doUndo;
  undo.addEventListener('pointerenter',pause);undo.addEventListener('pointerleave',()=>{if(!undo.hidden)arm();});
  undo.addEventListener('focusin',pause);undo.addEventListener('focusout',()=>{if(!undo.hidden)arm();});
}

/* ---------- 啟動 ---------- */
function init(o){
  O=o;PRE=o.pre||PRE;
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  // 頁首：功能、?、◐、署名
  const hdr=$('header.top'),g=document.createElement('div');g.className='lk-hd';
  g.innerHTML=`<button type="button" class="lk-b" id="lkFeat" title="功能目錄（⌘K／Ctrl+K）" aria-label="功能目錄">功能<kbd>${/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent)?'⌘K':'Ctrl K'}</kbd></button>`+
    `<button type="button" class="lk-b" id="lkHelp" title="操作說明（?）" aria-label="操作說明">?</button>`+
    `<button type="button" class="lk-b" id="lkTheme"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 1.8a6.2 6.2 0 0 1 0 12.4z" fill="currentColor"/></svg></button>`+
    `<div id="author"><small>作者</small>INMU_KING_2026</div>`;
  hdr.appendChild(g);
  fd=dialog('lkFeatDlg','功能目錄');
  fd.insertAdjacentHTML('beforeend',`<input class="lk-q" type="search" placeholder="搜尋功能或構造（例：${esc(O.ph||'MIP、Cobb')}）" aria-label="搜尋功能或構造"><div class="lk-body"></div>`);
  const q=fd.querySelector('.lk-q');
  q.oninput=()=>featBuild(q.value);
  q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){const b=fd.querySelector('.lk-go');if(b){e.preventDefault();b.click();}}});
  hd=dialog('lkHelpDlg','操作說明','lk-help');
  hd.insertAdjacentHTML('beforeend',`<div class="lk-body"><button type="button" class="lk-open">開功能目錄：所有功能一行說明＋帶我去（⌘K／Ctrl+K）</button>${o.help||''}</div>`);
  hd.querySelector('.lk-open').onclick=()=>openFeat();
  // 手機沒有 ? 鈕：功能目錄頂端放「操作說明」
  fd.querySelector('.lk-dh h2').insertAdjacentHTML('afterend','<button type="button" class="lk-go" id="lkToHelp">操作說明</button>');
  $('#lkToHelp').onclick=()=>{fd.close();hd.showModal();};
  $('#lkFeat').onclick=()=>openFeat();
  $('#lkHelp').onclick=()=>{if(fd.open)fd.close();hd.showModal();};
  $('#lkTheme').onclick=()=>{const t=THEMES[(THEMES.indexOf(theme)+1)%3];applyTheme(t);put('theme',t);toast('深淺：'+TN[t]);};
  applyTheme(theme);
  if(o.rsHost&&$(o.rsHost))rsBox($(o.rsHost));
  document.addEventListener('keydown',e=>{
    if((e.metaKey||e.ctrlKey)&&!e.altKey&&(e.key==='k'||e.key==='K')){e.preventDefault();fd.open?fd.close():openFeat();return;}
    const t=e.target;if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
    if(t&&(/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)||t.isContentEditable))return;
    if(fd.open||hd.open)return;
    if(e.key==='?'){e.preventDefault();hd.showModal();}
    else if(e.key==='/'){e.preventDefault();openFeat('');}
    else if(e.key==='r'||e.key==='R'){e.preventDefault();reset1();}
    else if(o.keys&&o.keys[e.key]){e.preventDefault();o.keys[e.key]();}
  });
}
window.LABKIT={pre,init,open:openFeat,flash,reset1,resetAll,theme:()=>theme};
})();
