/* 基礎概念分頁：軀幹 CT、頭部 CT 共用，兩份必須完全一致。
   頁面呼叫 BASICS.init({id:'trunk'|'head', demo:key=>void, has:key=>bool})；各頁專屬節在 EXTRA[id]。
   內容字串裡不可有反引號與錢號大括號；只屬於某一頁的句子用 data-only="trunk" 或 "head"。
   出處：<span class="src">…</span>；頁內跳節：<button class="jump" data-to="節號">；片上看：<button class="demo" data-d="key">。 */
(function(){
"use strict";
const CSS=`
.tabs{overflow-x:auto;scrollbar-width:none}
.tabs button[role="tab"]{white-space:nowrap;padding-left:3px;padding-right:3px}
.bnav{display:grid;grid-template-columns:repeat(auto-fill,minmax(22px,1fr));gap:3px;margin:0 0 8px}
@media (max-width:640px){.bnav{grid-template-columns:repeat(auto-fill,minmax(34px,1fr))}}
.bnav button{min-width:0;padding:0;height:28px;border:1px solid var(--line);background:var(--chip);border-radius:7px;cursor:pointer;color:var(--ink);font-variant-numeric:tabular-nums}
.bnav button[aria-current="true"]{background:var(--acc);color:var(--accInk);border-color:var(--acc);font-weight:600}
.bsec h3{margin:2px 0 8px;font-size:15px}
.bsec p{margin:0 0 8px}
.bsec ul,.bsec ol{margin:0 0 8px;padding-left:18px}
.bsec li{margin:0 0 3px}
.bsec .src{color:var(--mute);font-size:11.5px;margin-left:4px;white-space:nowrap}
.bsec .src::before{content:'〔'}.bsec .src::after{content:'〕'}
.bsec .demo,.bsec .jump{border:1px solid var(--acc);background:none;color:var(--acc);border-radius:7px;padding:3px 9px;cursor:pointer;margin:0 4px 6px 0;font-size:13px}
.bsec .demo.on{background:var(--acc);color:var(--accInk)}
.bsec .jump{border-color:var(--line);color:var(--ink)}
.bsec .demos{margin:2px 0 8px}
.bsec table{width:100%;border-collapse:collapse;font-size:12.5px;margin:0 0 8px}
.bsec th,.bsec td{border-bottom:1px solid var(--line);padding:3px 4px;text-align:left;vertical-align:top}
.bsec th{color:var(--mute);font-weight:500}
.bsec .note{color:var(--mute);font-size:12.5px}
.bfig{margin:4px 0 10px}
.bfig svg{width:100%;max-width:440px;height:auto;display:block}
.bfig figcaption{color:var(--mute);font-size:12px;margin-top:3px}
.bfig .ln{stroke:var(--ink);fill:none;stroke-width:1.2}
.bfig .ln2{stroke:var(--mute);fill:none;stroke-width:1;stroke-dasharray:3 3}
.bfig .ac{stroke:var(--acc);fill:none;stroke-width:2}
.bfig .acf{fill:var(--acc)}
.bfig .tx{fill:var(--ink);font-size:11px}
.bfig .tm{fill:var(--mute);font-size:10.5px}
.bfig .ta{fill:var(--acc);font-size:11px;font-weight:600}
.bfig .k0{fill:#000}.bfig .k1{fill:#444}.bfig .k2{fill:#888}.bfig .k3{fill:#bbb}.bfig .k4{fill:#fff}
.bfig .bd{stroke:var(--line);fill:none}
.bfig .g0{stop-color:#000}.bfig .g1{stop-color:#fff}
.tolink{border:none;background:none;color:var(--acc);padding:0;cursor:pointer;font-size:12.5px;text-decoration:underline}
.bstep{display:flex;gap:8px;margin-top:10px}
.bstep button{flex:1;border:1px solid var(--line);background:var(--panel);border-radius:8px;padding:6px;cursor:pointer;color:var(--ink)}
.bstep button.pri{background:var(--acc);color:var(--accInk);border-color:var(--acc)}
.bstep button:disabled{opacity:.45;cursor:default}
.tlics{accent-color:var(--acc);margin:0 0 8px}
.tlics fieldset{border:1px solid var(--line);border-radius:8px;margin:0 0 6px;padding:2px 8px 4px;min-width:0}
.tlics legend{font-size:12.5px;color:var(--mute);padding:0 4px}
.tlics label{display:flex;gap:8px;align-items:center;min-height:32px;font-size:13px;cursor:pointer}
.tlics label .p{margin-left:auto;color:var(--mute);font-variant-numeric:tabular-nums;white-space:nowrap}
.tlics input{margin:0;flex:none}
@media (pointer:coarse){.tlics label{min-height:44px}}
.bfig .fx{stroke:#a46fd8;fill:none;stroke-width:2.2}.bfig .fxf{fill:#a46fd8}
.tl-out{display:block;border:1px solid var(--line);border-left:4px solid var(--line);border-radius:8px;padding:6px 9px;margin:4px 0 8px;font-size:13px}
.tl-out.k-ok{border-left-color:#6ee7b7}.tl-out.k-mid{border-left-color:#ffd166}.tl-out.k-hi{border-left-color:#c792ea}
`;
let cfg=null,cur=0,secs=[],box=null;
function init(c){
  cfg=c;secs=COMMON.concat(c.extra||EXTRA[c.id]||[]);box=document.getElementById('tp-basic');
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  render();
}
function render(){
  const s=secs[cur];
  box.innerHTML='<div class="bnav" role="group" aria-label="基礎概念各節">'+secs.map((x,i)=>'<button data-i="'+i+'" title="'+x.t+'" aria-current="'+(i===cur)+'">'+(i+1)+'</button>').join('')+'</div>'+
    '<div class="bsec"><h3>'+(cur+1)+'. '+s.t+'</h3>'+s.html+'</div>'+
    '<div class="bstep"><button data-n="-1"'+(cur===0?' disabled':'')+'>上一節</button><button class="pri" data-n="1"'+(cur===secs.length-1?' disabled':'')+'>下一節</button></div>';
  box.querySelectorAll('[data-only]').forEach(e=>{if(e.dataset.only!==cfg.id)e.remove();});
  box.querySelectorAll('.demo').forEach(b=>{
    if(!cfg.has(b.dataset.d)){b.remove();return;}
    b.onclick=()=>{box.querySelectorAll('.demo.on').forEach(x=>x.classList.remove('on'));b.classList.add('on');cfg.demo(b.dataset.d);};
  });
  box.querySelectorAll('.demos').forEach(d=>{if(!d.querySelector('.demo,.jump'))d.remove();});
  box.querySelectorAll('.bnav button').forEach(b=>b.onclick=()=>go(+b.dataset.i));
  box.querySelectorAll('.bstep button').forEach(b=>b.onclick=()=>go(cur+ +b.dataset.n));
  box.querySelectorAll('.jump').forEach(b=>b.onclick=()=>{if(b.dataset.to)go(+b.dataset.to-1);else if(b.dataset.tour)cfg.tour(b.dataset.tour);});
  box.querySelectorAll('form.tlics').forEach(initTlics);
}
function go(i){if(i<0||i>=secs.length)return;cur=i;render();box.scrollTop=0;if(innerWidth<=1000){const r=box.getBoundingClientRect();if(r.top<0)box.scrollIntoView({block:'start'});}}
// 從導覽等處跳過來：切到「基礎概念」分頁並開第 n 節（1 起算）
function open(n){const t=document.querySelector('.tabs button[data-t="basic"]');if(t)t.click();go(n-1);}
const n=()=>secs.length;

/* ---------- 共用第 1–6 節 ---------- */
const S_=(t)=>'<span class="src">'+t+'</span>';
const COMMON=[
{t:'HU 值',html:[
'<p>CT 影像的每個體素都有一個 CT 值，單位是 Hounsfield unit（HU）；以水為 0、空氣為 −1000。'+S_('Grainger ch53')+'越亮代表 HU 越高；調窗只改變哪一段 HU 攤成灰階，原始數值不變。'+S_('蔡蕙怡共筆 p.21')+'</p>',
'<table><tr><th>組織</th><th>HU</th><th>出處</th></tr>',
'<tr><td>空氣</td><td>−1000</td><td>Grainger ch53</td></tr>',
'<tr><td>脂肪</td><td>約 −50～−100</td><td>Grainger ch53</td></tr>',
'<tr><td>水</td><td>0；人體液體 0～20 多半以水為主</td><td>許瑞昇共筆 p.8</td></tr>',
'<tr data-only="head"><td>CSF</td><td>0～10</td><td>蔣宜璋共筆 p.31</td></tr>',
'<tr data-only="head"><td>白質／灰質</td><td>20～30／30～40</td><td>蔣宜璋共筆 p.31</td></tr>',
'<tr data-only="trunk"><td>軟組織、肌肉</td><td>30～50</td><td>許瑞昇共筆 p.8</td></tr>',
'<tr data-only="trunk"><td>不打顯影劑的肝</td><td>55～65（比脾高約 7～8）</td><td>Body CT ch11</td></tr>',
'<tr><td>急性出血、凝血塊</td><td>50～100</td><td>蔣宜璋共筆 p.31</td></tr>',
'<tr><td>打顯影劑的血管</td><td>約 100～300</td><td>Grainger ch53</td></tr>',
'<tr><td>鈣化</td><td>&gt;100</td><td>許瑞昇共筆 p.8</td></tr>',
'<tr><td>骨</td><td>700～3000</td><td>Grainger ch53</td></tr>',
'<tr><td>金屬</td><td>&gt;1000</td><td>許瑞昇共筆 p.8</td></tr></table>',
'<p data-only="trunk">HU 直接用在判讀：腎病灶打顯影劑後增加 ≥20 HU 算有強化，&lt;10 HU 不算'+S_('Body CT ch15')+'；腎上腺結節不打顯影劑 &lt;10 HU 傾向腺瘤。'+S_('Body CT ch16')+'</p>',
'<p data-only="head">急性出血比腦實質亮；慢性硬膜下血腫可比腦實質暗，約 20～40 HU。'+S_('蔣宜璋共筆 p.43')+'</p>',
'<div class="demos"><button class="demo" data-d="hu">▶ 片上看：幾種組織的 HU</button></div>',
'<p class="note">圖上數字是取樣小圓的平均±SD。工具列「ROI」可自己圈一塊看平均 HU；游標所在點的 HU 顯示在影像左下角。</p>'
].join('')},
{t:'調窗（W/L）',html:[
'<p><b>窗寬（W）</b>是攤成灰階的 HU 範圍，高於上限全白、低於下限全黑；<b>窗位（L）</b>是灰階的中心值。'+S_('Grainger ch53')+'窗窄，細微的密度差也看得出；骨要用寬窗。'+S_('蔡蕙怡共筆 p.21–22')+'</p>',
'<figure class="bfig" data-only="trunk"><svg viewBox="0 0 440 184" role="img" aria-label="窗寬窗位與灰階對應"><defs><linearGradient id="bgtrunk"><stop offset="0" class="g0"/><stop offset="1" class="g1"/></linearGradient></defs><line class="ln" x1="40" y1="30" x2="420" y2="30"/><line class="ln" x1="40.0" y1="27" x2="40.0" y2="33"/><text class="tm" x="40.0" y="44" text-anchor="middle">−1000</text><line class="ln" x1="135.0" y1="27" x2="135.0" y2="33"/><text class="tm" x="135.0" y="44" text-anchor="middle">−500</text><line class="ln" x1="230.0" y1="27" x2="230.0" y2="33"/><text class="tm" x="230.0" y="44" text-anchor="middle">0</text><line class="ln" x1="325.0" y1="27" x2="325.0" y2="33"/><text class="tm" x="325.0" y="44" text-anchor="middle">500</text><line class="ln" x1="420.0" y1="27" x2="420.0" y2="33"/><text class="tm" x="420.0" y="44" text-anchor="middle">1000</text><text class="tx" x="40.0" y="20" text-anchor="middle">空氣</text><text class="tx" x="211.0" y="20" text-anchor="middle">脂肪</text><text class="tx" x="230.0" y="20" text-anchor="middle">水</text><text class="tx" x="363.0" y="20" text-anchor="middle">骨</text><text class="tx" x="40" y="64">肺窗　W 1500　L −600</text><rect class="k0" x="40" y="69" width="0.0" height="12"/><rect fill="url(#bgtrunk)" x="40.0" y="69" width="218.5" height="12"/><rect class="k4" x="258.5" y="69" width="161.5" height="12"/><rect class="bd" x="40" y="69" width="380" height="12"/><text class="tx" x="40" y="98">縱膈窗　W 350　L 40</text><rect class="k0" x="40" y="103" width="164.3" height="12"/><rect fill="url(#bgtrunk)" x="204.3" y="103" width="66.59999999999997" height="12"/><rect class="k4" x="270.9" y="103" width="149.10000000000002" height="12"/><rect class="bd" x="40" y="103" width="380" height="12"/><text class="tx" x="40" y="132">軟組織窗　W 400　L 40</text><rect class="k0" x="40" y="137" width="159.6" height="12"/><rect fill="url(#bgtrunk)" x="199.6" y="137" width="76.00000000000003" height="12"/><rect class="k4" x="275.6" y="137" width="144.39999999999998" height="12"/><rect class="bd" x="40" y="137" width="380" height="12"/><text class="tx" x="40" y="166">骨窗　W 1800　L 400</text><rect class="k0" x="40" y="171" width="95.0" height="12"/><rect fill="url(#bgtrunk)" x="135.0" y="171" width="285.0" height="12"/><rect class="k4" x="420.0" y="171" width="0.0" height="12"/><rect class="bd" x="40" y="171" width="380" height="12"/></svg><figcaption>上方是 HU 軸；每一列是一個視窗：窗寬內的 HU 由黑到白攤開，低於下限全黑、高於上限全白。</figcaption></figure><figure class="bfig" data-only="head"><svg viewBox="0 0 440 184" role="img" aria-label="窗寬窗位與灰階對應"><defs><linearGradient id="bghead"><stop offset="0" class="g0"/><stop offset="1" class="g1"/></linearGradient></defs><line class="ln" x1="40" y1="30" x2="420" y2="30"/><line class="ln" x1="40.0" y1="27" x2="40.0" y2="33"/><text class="tm" x="40.0" y="44" text-anchor="middle">−1000</text><line class="ln" x1="135.0" y1="27" x2="135.0" y2="33"/><text class="tm" x="135.0" y="44" text-anchor="middle">−500</text><line class="ln" x1="230.0" y1="27" x2="230.0" y2="33"/><text class="tm" x="230.0" y="44" text-anchor="middle">0</text><line class="ln" x1="325.0" y1="27" x2="325.0" y2="33"/><text class="tm" x="325.0" y="44" text-anchor="middle">500</text><line class="ln" x1="420.0" y1="27" x2="420.0" y2="33"/><text class="tm" x="420.0" y="44" text-anchor="middle">1000</text><text class="tx" x="40.0" y="20" text-anchor="middle">空氣</text><text class="tx" x="211.0" y="20" text-anchor="middle">脂肪</text><text class="tx" x="230.0" y="20" text-anchor="middle">水</text><text class="tx" x="363.0" y="20" text-anchor="middle">骨</text><text class="tx" x="40" y="64">腦窗　W 110　L 30</text><rect class="k0" x="40" y="69" width="185.2" height="12"/><rect fill="url(#bghead)" x="225.2" y="69" width="21.0" height="12"/><rect class="k4" x="246.2" y="69" width="173.8" height="12"/><rect class="bd" x="40" y="69" width="380" height="12"/><text class="tx" x="40" y="98">中風窗　W 40　L 35</text><rect class="k0" x="40" y="103" width="192.8" height="12"/><rect fill="url(#bghead)" x="232.8" y="103" width="7.599999999999994" height="12"/><rect class="k4" x="240.4" y="103" width="179.6" height="12"/><rect class="bd" x="40" y="103" width="380" height="12"/><text class="tx" x="40" y="132">硬膜下窗　W 200　L 75</text><rect class="k0" x="40" y="137" width="185.2" height="12"/><rect fill="url(#bghead)" x="225.2" y="137" width="38.0" height="12"/><rect class="k4" x="263.2" y="137" width="156.8" height="12"/><rect class="bd" x="40" y="137" width="380" height="12"/><text class="tx" x="40" y="166">骨窗　W 2800　L 600</text><rect class="k0" x="40" y="171" width="38.0" height="12"/><rect fill="url(#bghead)" x="78.0" y="171" width="342.0" height="12"/><rect class="k4" x="420.0" y="171" width="0.0" height="12"/><rect class="bd" x="40" y="171" width="380" height="12"/></svg><figcaption>上方是 HU 軸；每一列是一個視窗：窗寬內的 HU 由黑到白攤開，低於下限全黑、高於上限全白。</figcaption></figure>',
'<p data-only="trunk">胸部至少要看三種窗：肺窗（L 約 −600～−700、W 1000～1500）、縱膈窗（L 20～40、W 450～500）、骨窗（L 300～500、W 2000）。'+S_('Body CT ch1')+'腹部軟組織窗 W 約 400、L 30～50；肝窗較窄（W 100～150、L 70～80）；腹部掃描裡的肺底與游離氣體要切肺窗看。'+S_('Body CT ch8')+'</p>',
'<p data-only="head">腦窗 W 110、L 30：HU −25～+85 攤成灰階。'+S_('蔣宜璋投影片 p.2')+'頭部外傷要看腦窗、硬膜下窗、骨窗三種；較寬的窗才分得出貼著顱骨的薄層血腫和骨頭。'+S_('Requisites ch4')+'中風窗把灰白質分界拉開，較容易看出早期梗塞。'+S_('Grainger ch53')+'</p>',
'<p>骨窗要調到同時看得到外層皮質（較白）與中間骨髓（較黑），才找得到骨折線。'+S_('蔣宜璋共筆 p.48')+'</p>',
'<p class="note" data-only="trunk">本頁預設：肺 1500／−600、縱膈 350／40、軟組織 400／40、骨 1800／400。右鍵拖曳可自己調：上下改 L、左右改 W。</p>',
'<p class="note" data-only="head">本頁預設：腦 110／30、中風 40／35、硬膜下 200／75、骨 2800／600。右鍵拖曳可自己調：上下改 L、左右改 W。</p>',
'<div class="demos"><button class="demo" data-d="wl">▶ 肺窗</button><button class="demo" data-d="wm">▶ 縱膈窗</button><button class="demo" data-d="wb">▶ 骨窗</button>',
'<button class="demo" data-d="wbr">▶ 腦窗</button><button class="demo" data-d="wst">▶ 中風窗</button><button class="demo" data-d="wsd">▶ 硬膜下窗</button><button class="demo" data-d="wbo">▶ 骨窗</button></div>',
'<p class="note">同一層依序按，看同一批組織怎麼變亮變暗。</p>'
].join('')},
{t:'方向',html:[
'<p>軸切面影像的右側是病人的左側。'+S_('謝賜吉共筆 p.28；蔣宜璋共筆 p.20')+'本頁影像四邊的 A、P、R、L 是病人的前、後、右、左。</p>',
'<figure class="bfig"><svg viewBox="0 0 440 150" role="img" aria-label="軸切面方向示意"><rect class="bd" x="120" y="10" width="200" height="130"/><text class="ta" x="220" y="26" text-anchor="middle">A（前）</text><text class="ta" x="220" y="134" text-anchor="middle">P（後）</text><text class="ta" x="128" y="80">R</text><text class="ta" x="304" y="80">L</text><ellipse class="k2" cx="220" cy="76" rx="70" ry="40" data-only="trunk"/><circle class="k3" cx="190" cy="80" r="20" data-only="trunk"/><circle class="k3" cx="252" cy="70" r="14" data-only="trunk"/><text class="tx" x="190" y="84" text-anchor="middle" data-only="trunk">肝</text><text class="tx" x="252" y="74" text-anchor="middle" data-only="trunk">脾</text><ellipse class="k2" cx="220" cy="78" rx="52" ry="58" data-only="head"/><text class="tx" x="220" y="82" text-anchor="middle" data-only="head">腦</text><text class="tm" x="10" y="60">畫面左＝</text><text class="tm" x="10" y="76">病人右</text><text class="tm" x="340" y="60">畫面右＝</text><text class="tm" x="340" y="76">病人左</text></svg><figcaption>軸切面的慣例：上方是前，畫面左邊是病人右側。</figcaption></figure>',
'<p>CT 本身只切軸狀面，冠狀面、矢狀面是用軸狀資料重組出來的。'+S_('林威辰共筆 p.11')+'體素在三個方向一樣大（等向性）時，冠狀、矢狀、斜切面重組已是常規。'+S_('Body CT ch8')+'</p>',
'<p data-only="head">腦部 CT 的軸切面沿眼眶耳道線（OM line）定位。'+S_('謝賜吉共筆 p.25')+'</p>',
'<div class="demos"><button class="demo" data-d="ori">▶ 軸切面＋疊色</button><button class="demo" data-d="tri">▶ 三面觀</button></div>',
'<p class="note">三面觀裡點任一格，十字線會在另外兩格標出同一點。</p>'
].join('')},
{t:'密度描述語',html:[
'<p>CT 用 <b>hyperdense／hypodense／isodense</b>（高／低／等密度）描述；MRI 講的是訊號，用 hyperintense／hypointense，兩者不混用。'+S_('蔣宜璋投影片 p.27；蔡蕙怡共筆 p.21')+'</p>',
'<p>密度是相對的，要說清楚和什麼比。<span data-only="head">腦內病灶通常和灰質比。'+S_('蔣宜璋共筆 p.19')+'</span><span data-only="trunk">例如不打顯影劑時正常肝比脾亮。'+S_('Body CT ch11')+'</span></p>',
'<ul><li>高密度：鈣化和出血都是，要再分辨。'+S_('Requisites ch1')+'</li>',
'<li>等密度：硬膜下血腫在急性期（&lt;3 天）是高密度，亞急性期（3 天～3 週）變成等到低密度；兩側都等密度時容易漏看。'+S_('Requisites ch4')+'</li>',
'<li>嚴重貧血、DIC 或超急性出血，血也可能是等或低密度。'+S_('Requisites ch4')+'</li></ul>',
'<div class="demos"><button class="demo" data-d="dens">▶ 片上比密度</button></div>',
'<p class="note" data-only="trunk">這是不打顯影劑那組：比較肝、脾、主動脈的 HU。</p>',
'<p class="note" data-only="head">脈絡叢鈣化比視丘（灰質）亮＝高密度；側腦室 CSF 比腦實質暗＝低密度。</p>'
].join('')},
{t:'層厚與重組',html:[
'<p>層越薄細節越多，但雜訊越大。'+S_('蔡蕙怡共筆 p.22')+'薄層可以重組成較厚的層，但不能比原始掃描更薄。'+S_('Grainger ch53')+'</p>',
'<p data-only="trunk">多數胸部檢查重組成 1～1.25 mm；厚層看得快、佔的空間少，薄層用在特定需要。'+S_('Body CT ch1')+'本頁原始層厚 1.5 mm。</p>',
'<p data-only="head">頭部通常看 5 mm。'+S_('蔡蕙怡共筆 p.22')+'薄層看得到小構造，但組織對比差，分不出灰白質。'+S_('謝賜吉共筆 p.40')+'本頁有 5 mm 和 1.25 mm 兩組。</p>',
'<p>重組演算法（kernel）也不同：骨的演算法讓細微骨構造較清楚；找骨折用骨窗＋薄層＋骨 kernel。'+S_('Grainger ch53；蔣宜璋投影片 p.62')+'</p>',
'<ul><li><b>MPR</b>（多平面重組）：冠狀、矢狀、斜切面，快，多數情況夠用。'+S_('Body CT ch1')+'</li>',
'<li data-only="head">矢狀面看垂體窩與中線構造；冠狀面看眼眶、鼻竇、前中顱窩。'+S_('Grainger ch53')+'</li>',
'<li><b>MIP</b>：一段厚度內每條視線取最高 HU 投影成一張圖；MinIP 取最低。可用在肺、氣道、血管。'+S_('Grainger ch53；Body CT ch1')+'</li>',
'<li><b>VR</b>（體積成像）：耗時，日常少用，複雜骨折術前規劃有幫助。'+S_('Body CT ch1；Grainger ch53')+'</li></ul>',
'<div class="demos"><button class="demo" data-d="thk1">▶ 薄層</button><button class="demo" data-d="thk10">▶ 厚層</button><button class="demo" data-d="mip">▶ MIP</button><button class="jump" data-to="3">三面觀在第 3 節</button></div>',
'<p class="note" data-only="trunk">同一層肺窗：厚層平均後較平滑；MIP 把一段厚度內的血管連成條，小結節和血管較好分。</p>',
'<p class="note" data-only="head">同一層腦窗：1.25 mm 顆粒較粗、灰白質較不清楚；5 mm 較平滑。</p>'
].join('')},
{t:'常見假影',html:[
'<p><b>部分容積</b>：一層有厚度，同一體素裡有兩種組織時會被平均成中間的灰，邊界變模糊；層越薄越少。'+S_('Body CT ch8；蔡蕙怡共筆 p.23')+'</p>',
'<figure class="bfig"><svg viewBox="0 0 440 150" role="img" aria-label="部分容積效應示意"><text class="tx" x="10" y="16">側面看：一層有厚度</text><rect class="k0" x="10" y="26" width="200" height="110"/><path class="k3" d="M10 136 L10 92 Q110 40 210 92 L210 136 Z"/><rect x="10" y="58" width="200" height="26" fill="none" stroke-width="2" class="ac"/><text class="ta" x="70" y="54">這一層</text><text class="tm" x="16" y="40">肺（空氣）</text><text class="tm" x="80" y="124">肝頂</text><text class="tx" x="240" y="16">這一層的影像</text><rect class="k0" x="240" y="58" width="190" height="26"/><rect class="k1" x="270" y="58" width="30" height="26"/><rect class="k2" x="300" y="58" width="30" height="26"/><rect class="k3" x="330" y="58" width="40" height="26"/><rect class="k2" x="370" y="58" width="30" height="26"/><rect class="k1" x="400" y="58" width="30" height="26"/><text class="tm" x="240" y="104">層內一半空氣、一半肝 → 取平均，</text><text class="tm" x="240" y="120">出現介於兩者之間的灰，邊界變模糊</text></svg><figcaption>部分容積：同一個體素裡有兩種組織時，顯示的是平均值。</figcaption></figure>',
'<p data-only="trunk">例：十二指腸裡的口服顯影劑被平均後，可像膽囊結石。'+S_('Body CT ch8')+'</p>',
'<p data-only="head">額葉底、顳葉底、後顱窩的出血會因部分容積難判讀。'+S_('CNS 外傷共筆 p.34、36')+'中顱窩底的亞急性血腫也因射束硬化和部分容積不易看見。'+S_('Requisites ch4')+'</p>',
'<p><b>射束硬化</b>：低能量的光子先被吸收，穿過兩塊緻密骨之間的射線產生暗帶或條紋。'+S_('Body CT ch8')+'<span data-only="trunk">常見於兩側肩部、兩側髖骨之間；腎囊腫因此可出現最多約 10 HU 的假性強化。'+S_('Body CT ch8、ch15')+'</span><span data-only="head">層薄一點可減少後顱窩的假影，但雜訊會增加。'+S_('Grainger ch53')+'</span></p>',
'<figure class="bfig"><svg viewBox="0 0 440 150" role="img" aria-label="射束硬化與條紋假影示意"><ellipse class="k2" cx="220" cy="78" rx="200" ry="62"/><circle class="k4" cx="90" cy="78" r="26"/><circle class="k4" cx="350" cy="78" r="26"/><rect class="k1" x="116" y="70" width="208" height="16" opacity=".8"/><line class="ln2" x1="20" y1="78" x2="420" y2="78"/><text class="tx" x="90" y="122" text-anchor="middle" data-only="trunk">肱骨頭</text><text class="tx" x="350" y="122" text-anchor="middle" data-only="trunk">肱骨頭</text><text class="tx" x="90" y="122" text-anchor="middle" data-only="head">岩骨</text><text class="tx" x="350" y="122" text-anchor="middle" data-only="head">岩骨</text><text class="ta" x="220" y="62" text-anchor="middle">暗帶（條紋）</text><text class="tm" x="220" y="104" text-anchor="middle">穿過兩塊緻密骨的射線</text></svg><figcaption>射束硬化：X 光穿過緻密骨後低能量部分被吸收掉，兩塊骨之間沿射線方向出現暗帶或條紋。</figcaption></figure>',
'<p><b>金屬條紋</b>：夾子、子彈、骨科植入物造成明顯條紋，病人移動或肥胖會更嚴重。'+S_('Body CT ch8')+'</p>',
'<p><b>雜訊</b>：光子太少時呈胡椒鹽狀顆粒；劑量（mA）低、層薄、體型大都會加重。'+S_('Body CT ch8')+'</p>',
'<p><b>移動</b>：呼吸、腸蠕動、心跳造成模糊與亮暗帶；腹部掃描多數病人可在 20 秒內閉氣完成。'+S_('Body CT ch8')+'</p>',
'<div class="demos"><button class="demo" data-d="pv">▶ 部分容積</button><button class="demo" data-d="beam">▶ 射束硬化</button><button class="demo" data-d="noise">▶ 雜訊</button></div>',
'<p class="note" data-only="trunk">部分容積：肝頂只切到一部分，在肺窗下像肺裡的一團灰影。射束硬化：不打顯影劑那組的肩部，兩肱骨頭之間的條紋。雜訊：1×2 左格 29 歲男性、右格 43 歲男性，都是 1.5 mm 軟組織窗，右格體型較大、顆粒較明顯。</p>',
'<p class="note" data-only="head">部分容積與射束硬化：橋腦層的顳葉底、後顱窩，橋腦周圍常有條紋。雜訊：1×2 左格 5 mm、右格 1.25 mm。</p>'
].join('')}
];

/* ---------- 各頁專屬節 ---------- */
// 「斜切面與拉直血管」頭部、軀幹共用（V4.9 抽出）：vx＝本頁體素說明、dm＝片上看按鈕、src＝中心線來源
const oblSec=(vx,dm,src)=>({t:'斜切面與拉直血管',html:[
'<p>CT 是一疊軸切面，電腦可以從同一個體積重切出任何方向的平面（MPR，多平面重組）。冠狀、矢狀是固定方向；<b>斜切面</b>可以轉到沿著血管或構造的長軸，一張就看到全長。</p>',
'<ul><li>沿長軸切：看走向、狹窄的長度、和旁邊構造的關係。</li>',
'<li>垂直長軸切（短軸）：才量得到真正的直徑；在軸切面上斜著走的血管，直接量會量大。</li>',
'<li>畫質取決於體素：'+vx+'</li></ul>',
'<p><b>拉直（CPR，曲面重組）</b>：沿著血管中心線取樣，把彎曲的血管攤成一條直的，方便看整條管腔。中心線一偏離管腔中央，就會出現假的狹窄或中斷，所以要轉幾個角度看，有疑問回到軸切面確認。</p>',
'<p>操作：切面組旁的選單 →「拖曳十字線轉斜面」（三面觀裡拖十字線末端的圓點）、「兩點定長軸」（在片上點起點與終點）、預設斜面，或「沿血管拉直」（拉直後用滑桿或滾輪轉角度）；選「回正」回到標準切面。</p>',
'<div class="demos">'+dm+'</div>',
'<p class="note">本節依一般 CT 後處理原理撰寫，未對照原文書。預設斜面與拉直路徑由'+src+'自動算出，個別病人可能偏一點，可再用十字線微調。</p>'
].join('')});
// 「3D 體積成像（VR）」頭部、軀幹共用（V5.0 抽出）：fit＝適合看什麼、dm＝片上看按鈕、note＝本頁資料的限制
const vrSec=(fit,dm,note)=>({t:'3D 體積成像（VR）',html:[
'<p><b>VR（volume rendering，體積成像）</b>：依 HU 給每個體素顏色和透明度，沿視線一路疊加，得到有深度、有遮擋的立體圖。<b>MIP</b> 只取視線上的最大值：顯影血管與鈣化一次看全貌，但沒有前後關係，重疊處分不出誰在前。</p>',
'<ul><li>適合：'+fit+'</li>',
'<li>透明度門檻一變，血管看起來的粗細就跟著變；細小分支或狹窄處可能畫成中斷，靠近骨頭的血管可能被去骨一起刪掉。</li>',
'<li>所以 VR 只是展示：判讀、量直徑與狹窄，要回到軸切面、MIP 與斜切面。</li></ul>',
'<p><b>角度</b>沿用血管攝影的說法：從病人左前方看＝LAO、右前方＝RAO；從頭側往下看＝CRA（cranial）、從腳側往上＝CAU（caudal）。AP 時病人右側在畫面左邊，和軸切面一樣。</p>',
'<p>操作：切面組按「3D」。拖曳＝旋轉、滾輪或雙指＝縮放；點一下，2D 十字線就跳到那一點；2D 翻層時 3D 上的黃框跟著動。3D 格上方可切 VR／MIP、骨骼、分區色、視角與剪裁。</p>',
'<div class="demos">'+dm+'</div>',
'<p class="note">'+note+'</p>'
].join('')});
/* 脊椎外傷節的示意圖與 TLICS 計分器（軀幹） */
const denisV=y=>'<rect x="40" y="'+y+'" width="160" height="46" rx="4" class="ln"/><polygon points="242,'+(y+4)+' 262,'+(y+2)+' 398,'+(y+24)+' 392,'+(y+40)+' 262,'+(y+34)+' 242,'+(y+30)+'" class="ln"/>';
function fxP(ox,lab,ty){
  const X=v=>ox+v,P=(a,cls)=>'<polygon points="'+a.map(q=>X(q[0])+','+q[1]).join(' ')+'" class="'+cls+'"/>';
  const post=y=>P([[64,y+2],[72,y+2],[100,y+16],[97,y+22],[64,y+16]],'ln');
  const body=y=>'<rect x="'+X(12)+'" y="'+y+'" width="40" height="26" class="ln"/>';
  let m='';
  if(ty===0)m=P([[12,52],[52,42],[52,68],[12,68]],'fx')+post(42);
  else if(ty===1)m='<rect x="'+X(12)+'" y="48" width="40" height="20" class="fx"/><path d="M'+X(20)+' 48 L'+X(28)+' 68 M'+X(36)+' 48 L'+X(42)+' 68" class="fx"/>'+P([[52,53],[60,58],[52,63]],'fxf')+post(44);
  else if(ty===2)m='<rect x="'+X(12)+'" y="42" width="40" height="12" class="fx"/><rect x="'+X(12)+'" y="56" width="40" height="12" class="fx"/>'+P([[64,44],[72,44],[100,50],[64,52]],'fx')+P([[64,56],[100,62],[97,67],[64,60]],'fx');
  else m=P([[12,42],[52,42],[52,68],[22,68],[12,58]],'ln')+P([[7,61],[17,71],[7,71]],'fxf');
  return body(8)+post(8)+m+body(76)+post(76)+'<text x="'+X(55)+'" y="122" class="tx" text-anchor="middle">'+lab+'</text>';
}
function odP(ox,lab,ty){
  const X=v=>ox+v;
  const f=ty===1?'<line x1="'+X(63)+'" y1="31" x2="'+X(83)+'" y2="40" class="fx"/>':ty===2?'<line x1="'+X(57)+'" y1="68" x2="'+X(89)+'" y2="68" class="fx"/>':'<path d="M'+X(50)+' 82 Q'+X(73)+' 96 '+X(96)+' 82" class="fx"/>';
  return '<rect x="'+X(48)+'" y="70" width="50" height="40" rx="3" class="ln"/><path d="M'+X(62)+' 70 L'+X(62)+' 36 Q'+X(73)+' 18 '+X(84)+' 36 L'+X(84)+' 70" class="ln"/><rect x="'+X(20)+'" y="50" width="36" height="18" rx="3" class="ln2"/><rect x="'+X(90)+'" y="50" width="36" height="18" rx="3" class="ln2"/>'+f+'<text x="'+X(20)+'" y="46" class="tm">C1</text><text x="'+X(102)+'" y="104" class="tm">C2</text><text x="'+X(73)+'" y="126" class="tx" text-anchor="middle">'+lab+'</text>';
}
const tl=(k,v,t)=>'<label><input type="radio" name="tl'+k+'" value="'+v+'"><span>'+t+'</span><span class="p">'+v+' 分</span></label>';
function initTlics(f){
  const out=f.querySelector('.tl-out');
  const g=k=>{const r=f.querySelector('input[name="tl'+k+'"]:checked');return r?+r.value:null;};
  function upd(){
    const m=g('m'),p=g('p'),n=g('n'),got=[m,p,n].filter(x=>x!=null);
    if(got.length<3){out.className='tl-out';out.textContent='三項都選後顯示建議（已選 '+got.length+'／3'+(got.length?'，目前 '+got.reduce((a,b)=>a+b,0)+' 分':'')+'）';return;}
    const t=m+p+n,r=t<=3?['不開刀（nonsurgical）','k-ok']:t===4?['可開可不開（nonsurgical or surgical）','k-mid']:['開刀（surgical）','k-hi'];
    out.className='tl-out '+r[1];out.innerHTML='總分 <b>'+t+'</b>（型態 '+m+'＋PLC '+p+'＋神經 '+n+'）→ 建議'+r[0];
  }
  f.onsubmit=e=>e.preventDefault();
  f.addEventListener('change',upd);
  f.querySelector('.tl-ex').onclick=()=>{[['m','4'],['p','3'],['n','0']].forEach(q=>{f.querySelector('input[name="tl'+q[0]+'"][value="'+q[1]+'"]').checked=true;});upd();};
  f.querySelector('.tl-rs').onclick=()=>{f.reset();upd();};
  upd();
}
const EXTRA={
trunk:[
{t:'顯影劑與時相',html:[
'<p>靜脈顯影劑用低滲透性非離子碘劑；多時相掃描分別看動脈、器官實質、靜脈，延遲期看腎排泄與晚期強化。'+S_('Body CT ch8')+'</p>',
'<table><tr><th>時相</th><th>注射後</th><th>看什麼</th></tr>',
'<tr><td>平掃</td><td>—</td><td>基準值；較適合看脂肪浸潤</td></tr>',
'<tr><td>動脈相</td><td>30 秒</td><td>富血管病灶（HCC、FNH、類癌轉移）</td></tr>',
'<tr><td>門靜脈相</td><td>70 秒</td><td>肝病灶整體偵測最好</td></tr>',
'<tr><td>平衡相</td><td>180 秒</td><td>多數病灶看不見</td></tr>',
'<tr><td>延遲期</td><td>10～20 分</td><td>血管瘤填滿、膽管癌等纖維化腫瘤</td></tr></table>',
'<p class="note">時間'+S_('郭禹廷共筆 p.19；延遲期 Body CT ch11')+'；用途'+S_('Body CT ch11')+'。</p>',
'<p>肝血流約 25% 來自肝動脈、75% 來自門靜脈。'+S_('Body CT ch11')+'肝癌典型：動脈相早期強化（APHE），門靜脈相或晚期 washout 變低密度。'+S_('郭禹廷共筆 p.74–75')+'</p>',
'<p>腎：皮髓質期（約 30 秒）髓質還沒強化，不適合找腫塊；腎實質期 80～90 秒；排泄期 3～5 分。'+S_('Body CT ch15')+'腎上腺 washout：打前、1 分、15 分各測一次，相對 washout &gt;40% 或絕對 washout &gt;60% 高度提示腺瘤。'+S_('Body CT ch16')+'</p>',
'<p>胸部：一般 3 mL/s，掃描前 10～30 秒開始注射；找肺轉移或看肺實質通常不必打。'+S_('Body CT ch1')+'</p>',
'<p class="note">本頁有打顯影劑的兩組都是門靜脈相。</p>',
'<div class="demos"><button class="demo" data-d="ce">▶ 有打 vs 不打（1×2）</button></div>',
'<p class="note">左格女性有打、右格女性不打（不同人，用椎體對齊層位）。比較主動脈、肝、腎皮質的亮度。</p>'
].join('')},
{t:'CTA 時相',html:[
'<p>CTA（電腦斷層血管攝影）要在顯影劑剛好填滿目標血管時掃描，所以時間是對準「要看的那段血管」，不是固定秒數。'+S_('Body CT ch1')+'</p>',
'<table><tr><th>時相</th><th>注射後約</th><th>亮的是</th></tr>',
'<tr><td>肺動脈期</td><td>10～15 秒</td><td>肺動脈；找肺栓塞</td></tr>',
'<tr><td>動脈期（主動脈 CTA）</td><td>20～30 秒</td><td>主動脈與分支；靜脈、門靜脈還不亮</td></tr>',
'<tr><td>門靜脈期</td><td>約 65～70 秒</td><td>門靜脈、肝實質；主動脈仍亮但不如動脈期</td></tr></table>',
'<p class="note">肺動脈期、動脈期'+S_('Body CT ch1')+'（同章主動脈段另寫 15～30 秒）；門靜脈期'+S_('Body CT ch11')+'。</p>',
'<p>每個人循環時間不同，所以不用固定秒數，而是先打少量測時間（timing bolus），或在目標血管放取樣點、亮度到門檻就自動開始掃（bolus tracking）。'+S_('Body CT ch1')+'看血管時注射速度較快，約 5 mL/s。'+S_('Body CT ch1')+'</p>',
'<p><b>心臟門控</b>：心臟一直在跳，看冠狀動脈或升主動脈根部時，用心電圖同步，只取心臟相對靜止的那一段（通常是舒張期）重組影像，減少搏動造成的模糊。</p>',
'<div class="demos"><button class="demo" data-d="gate">▶ 片上看：冠狀動脈 CTA（心電門控）</button><button class="demo" data-d="tcoro">▶ 冠狀動脈導覽</button></div>',
'<div class="demos"><button class="demo" data-d="pulm">▶ 片上看：肺動脈期（肺動脈比主動脈亮）</button><button class="demo" data-d="tpulm">▶ 肺動脈導覽</button></div>',
'<p class="note">心臟門控一段未對照原文書。</p>',
'<p>本頁兩組實測（分區中位數，HU）：</p>',
'<table><tr><th></th><th>主動脈</th><th>門靜脈</th><th>下腔靜脈</th><th>肝</th><th>脾</th></tr>',
'<tr><td>CTA 組（動脈期）</td><td>328</td><td>142</td><td>64</td><td>78</td><td>123</td></tr>',
'<tr><td>女・有打（門靜脈期）</td><td>284</td><td>250</td><td>187</td><td>136</td><td>196</td></tr></table>',
'<p class="note">動脈期主動脈最亮，門靜脈、下腔靜脈、肝都還沒顯影完全；門靜脈期門靜脈和肝亮起來，主動脈略降。兩組是不同人，數值只供比較。</p>',
'<div class="demos"><button class="demo" data-d="cta">▶ 動脈期 vs 門靜脈期（1×2）</button><button class="demo" data-d="taorta">▶ 主動脈分支導覽</button></div>',
'<p class="note">左格 CTA 組、右格女性有打（用椎體對齊層位）；兩格都用血管窗（W600 L150）。</p>'
].join('')},
oblSec('本頁各組都重取樣成 1.5 mm 等向，三個方向間距相同，斜切和軸切面一樣清楚。','<button class="demo" data-d="toarch">▶ 主動脈弓 candy-cane</button><button class="demo" data-d="toren">▶ 腎動脈開口</button><button class="demo" data-d="tocel">▶ 腹腔幹／SMA</button><button class="demo" data-d="tocpr">▶ 拉直主動脈全段</button><button class="demo" data-d="tocpri">▶ 拉直右髂動脈</button>','血管中心線與手點的分支起點'),
vrSec('看血管走向與分支的空間關係（例如主動脈瘤和腎動脈、腹腔幹的相對位置）、骨骼整體形狀（脊椎、肋骨、骨盆）、和病人或團隊說明。','<button class="demo" data-d="vrcta">▶ 主動脈與分支</button><button class="demo" data-d="vrlat">▶ 側面看腹腔幹與 SMA</button><button class="demo" data-d="vrmip">▶ 同一組改 MIP</button><button class="demo" data-d="vrbone">▶ 加上骨骼</button><button class="demo" data-d="vrske">▶ 骨骼（男・不打）</button>','本節依一般 CT 後處理原理撰寫，未對照原文書。只有 CTA 組做去骨、血管依名稱上色與點選；其他五組只顯示骨骼與基本外觀。去骨與「其他血管」是用 HU 門檻和連通自動估算，靠近脊椎、骨盆的地方可能殘留骨頭或缺段；腹腔幹、SMA、腎動脈、IMA、內外髂動脈的上色是從分支起點沿血管自動長出來的，遠端或相鄰分支交界可能分錯。CTA 組右髖有人工關節，金屬周圍有條紋假影，附近 25 mm 內不顯示血管。'),
{t:'系統化閱片順序',html:[
'<p>「你只看得到你在找的東西」，最難發現的是少了什麼（如沒有膽囊、異位腎），所以每次用同一張檢查表。'+S_('Body CT ch8')+'</p>',
'<p><b>腹部骨盆</b>檢查表：肺底 → 肝 → 膽道與膽囊 → 脾 → 腎上腺 → 胰 → 腎 → 淋巴結 → 血管 → 胃 → 十二指腸與小腸 → 結腸與直腸 → 子宮卵巢或攝護腺精囊 → 膀胱 → 骨。'+S_('Body CT ch8')+'</p>',
'<p><b>胸部</b>：老師教胸 X 光的系統判讀順序是胸壁（骨與軟組織）→ 縱膈（心臟、大血管、淋巴結、大呼吸道）→ 肺 → 橫膈 → 腹部；順序可自己習慣，但每處都要看。'+S_('許瑞昇共筆 p.26')+'掃描範圍從肺尖到後肋膈角。'+S_('Body CT ch1')+'</p>',
'<p>看到異常時描述：解剖位置、密度、形狀、邊緣、分布。'+S_('許瑞昇共筆 p.27')+'每個構造用適合的窗看（第 2 節）。</p>',
'<div class="demos"><button class="demo" data-d="tneck">▶ 頸部導覽</button><button class="demo" data-d="tchest">▶ 胸部導覽</button><button class="demo" data-d="tabd">▶ 腹部導覽</button><button class="demo" data-d="tpelvis">▶ 骨盆導覽</button><button class="demo" data-d="tspine">▶ 脊椎導覽</button></div>',
'<p class="note">「閱片導覽」分頁照解剖順序一步步帶到各層。</p>'
].join('')},
{t:'脊椎角度（Cobb 角）',html:[
'<p><b>Cobb 角</b>：在側彎最傾斜的上、下兩端椎骨，沿終板邊緣各畫一條線，兩線的夾角就是 Cobb 角。'+S_('杜品毅共筆 p.6')+'脊柱側彎的定義是 X 光上偏離垂直線超過 10°。'+S_('杜品毅共筆 p.6')+'</p>',
'<p>矢狀面的生理彎曲也用終板線量：腰椎前凸是 L1 上終板與 S1 上終板（或 L5 下終板）的夾角；胸椎後凸是 T4 上終板與 T12 下終板的夾角。'+S_('高志銘共筆 p.28–29')+'</p>',
'<p>要判斷真正的角度與嚴重度要站著照 X 光，不要躺著照。'+S_('杜品毅共筆 p.16')+'CT 是躺著掃的，這裡只示範量法。</p>',
'<p class="note">工具列「Cobb」：畫第一條線、再畫第二條線，顯示兩線夾角（0～90°）。「角度」是三點角：拖出第一臂到頂點，再點第三點。</p>',
'<div class="demos"><button class="demo" data-d="cobb">▶ 片上看：腰椎前凸的兩條終板線</button></div>',
'<p class="note">女性有打顯影劑那組的正中矢狀面，黃線是預畫的 L1 與 S1 上終板線。</p>'
].join('')},
{t:'脊椎外傷',html:[
'<p>脊椎外傷包括骨折、半脫位或脫位、揮鞭傷、血腫。'+S_('謝賜吉投影片 p.43')+'看片時先判斷<b>穩不穩定</b>，再決定要不要開刀。</p>',
'<p><b>Denis 三柱</b>（矢狀面，左邊是前方）：</p>',
'<figure class="bfig"><svg viewBox="0 0 440 200" role="img" aria-label="Denis 三柱示意：前柱、中柱、後柱">',
'<rect x="40" y="18" width="107" height="170" fill="#ffd166" opacity=".28"/><rect x="147" y="18" width="53" height="170" fill="#6ee7b7" opacity=".3"/><rect x="200" y="18" width="200" height="170" fill="#c792ea" opacity=".24"/>',
denisV(28)+denisV(84)+denisV(140),
'<line x1="147" y1="18" x2="147" y2="188" class="ln2"/><line x1="200" y1="18" x2="200" y2="188" class="ln2"/>',
'<text x="93" y="13" class="tx" text-anchor="middle">前柱</text><text x="173" y="13" class="tx" text-anchor="middle">中柱</text><text x="300" y="13" class="tx" text-anchor="middle">後柱</text>',
'<text x="221" y="198" class="tm" text-anchor="middle">椎管</text><text x="94" y="198" class="tm" text-anchor="middle">椎體前 ⅔</text><text x="174" y="198" class="tm" text-anchor="middle">後 ⅓</text>',
'</svg><figcaption>示意。前柱＝椎體前 ⅔；中柱＝椎體後 ⅓ 到腦脊髓液前緣；腦脊髓液以後是後柱。</figcaption></figure>',
'<p>老師版：椎體前 ⅔ 是前柱，椎體後 ⅓ 到腦脊髓液是中柱，腦脊髓液以後是後柱；三柱都受傷就是不穩定。'+S_('BM113 共筆 p.32')+'</p>',
'<div class="demos"><button class="demo" data-d="denis">▶ 片上看：三柱分界疊在正常矢狀面</button></div>',
'<p class="note">女性有打顯影劑那組的正中矢狀面（骨窗）。黃線＝前柱｜中柱（椎體前後徑 ⅔ 處），薄荷線＝中柱｜後柱（椎體後緣）；線是依椎體前後緣算出來的位置，正常人沒有骨折。</p>',
'<p><b>不穩定的線索</b>'+S_('謝賜吉投影片 p.44')+'：</p>',
'<ul><li>三柱都斷</li><li>椎體前緣塌陷超過 50%</li><li>局部後凸超過 25°</li><li>神經缺損持續加重</li></ul>',
'<p><b>後方韌帶複合體（PLC）</b>四個構造：棘上韌帶、棘間韌帶、小面關節囊、黃韌帶。'+S_('謝賜吉投影片 p.45；BM113 共筆 p.33')+'韌帶在 CT 上看不到，懷疑受傷要照 MRI；CT 只能看間接線索，例如棘突間距離變寬、小面關節對不齊。</p>',
'<p class="note">CT 間接線索一句未對照原文書。</p>',
'<p><b>骨折型態</b>（矢狀面示意，左邊是前方）：</p>',
'<figure class="bfig"><svg viewBox="0 0 440 150" role="img" aria-label="壓迫、爆裂、Chance、淚滴骨折示意">',
fxP(0,'壓迫',0)+fxP(110,'爆裂',1)+fxP(220,'Chance',2)+fxP(330,'淚滴',3),
'</svg><figcaption>示意，非影像重建。紫色是骨折處；Chance 從後方往前水平裂開。</figcaption></figure>',
'<table><tr><th>型態</th><th>傷到</th><th>重點</th></tr>',
'<tr><td>壓迫</td><td>前柱</td><td>最常見，屈曲造成；椎體後緣完整。PLC 沒傷可保守治療。</td></tr>',
'<tr><td>爆裂</td><td>前柱＋中柱</td><td>椎體後緣皮質破裂，碎片往後凸進椎管。</td></tr>',
'<tr><td>Chance（安全帶）</td><td>三柱</td><td>兩點式安全帶，牽張造成水平裂開，從後方先撕開。老師：「後面開口笑，必定是 unstable injury」。</td></tr>',
'<tr><td>淚滴</td><td>前柱</td><td>椎體前下角三角形小骨片；過度屈曲或伸展，可能合併 PLC 受傷，要照 MRI。</td></tr></table>',
'<p class="note">'+S_('BM113 共筆 p.36、39–42；謝賜吉投影片 p.54–58')+'</p>',
'<p><b>齒突骨折三型</b>（冠狀面示意）：</p>',
'<figure class="bfig"><svg viewBox="0 0 440 130" role="img" aria-label="齒突骨折第一、二、三型示意">',
odP(0,'第一型',1)+odP(147,'第二型',2)+odP(294,'第三型',3),
'</svg><figcaption>示意。第一型在齒突尖端、第二型在齒突基部、第三型延伸進 C2 椎體。</figcaption></figure>',
'<p>第二型在齒突基部，最不穩定；第一、三型要看其他構造。'+S_('謝賜吉投影片 p.51；BM113 共筆 p.37')+'齒突基部的骨折常不癒合；延伸到椎體的較容易癒合。'+S_('Moore')+'</p>',
'<p class="note">第一型位置依投影片圖。</p>',
'<p><b>TLICS</b>（胸腰椎外傷分類與嚴重度分數）'+S_('謝賜吉投影片 p.47–50；BM113 共筆 p.35')+'：三項加總決定處置。點選看看：</p>',
'<form class="tlics" data-only="trunk">',
'<fieldset><legend>骨折型態（選最嚴重的一型）</legend>',
tl('m','0','沒有骨折')+tl('m','1','壓迫（compression）')+tl('m','2','爆裂（burst）')+tl('m','3','平移／旋轉（translation／rotation）')+tl('m','4','牽張（distraction）'),
'</fieldset><fieldset><legend>後方韌帶複合體（PLC）</legend>',
tl('p','0','完整（intact）')+tl('p','2','疑似／不確定（suspected／indeterminate）')+tl('p','3','受傷（injured）'),
'</fieldset><fieldset><legend>神經狀態</legend>',
tl('n','0','正常（intact）')+tl('n','2','神經根（nerve root）')+tl('n','2','脊髓或圓錐，完全（complete）')+tl('n','3','脊髓或圓錐，不完全（incomplete）')+tl('n','3','馬尾（cauda equina）'),
'</fieldset><output class="tl-out" aria-live="polite"></output>',
'<button type="button" class="jump tl-ex">老師例：牽張＋PLC 受傷</button><button type="button" class="jump tl-rs">清除</button>',
'</form>',
'<p class="note" data-only="trunk">總分 0–3 不開刀、4 可開可不開、≥5 開刀。'+S_('謝賜吉投影片 p.48；BM113 共筆 p.35')+'PLC 受傷就 3 分起跳。'+S_('BM113 共筆 p.35')+'</p>',
'<p class="note">Denis、TLICS、各骨折型態只依老師投影片與共筆，未對照原文書。</p>'
].join('')}
],
head:[
{t:'灰白質與腦脊液空間',html:[
'<p>密度由暗到亮：CSF → 白質 → 灰質 → 顱骨。'+S_('蔣宜璋共筆 p.5')+'灰質比白質亮一點，因為腦血容量（約 4～5%）多在灰質。'+S_('Requisites ch1')+'灰白質差距小，中風窗把它拉開。'+S_('Grainger ch53')+'</p>',
'<p>CSF 空間：腦室、腦溝、腦池。顱內與脊髓周圍的 CSF 共約 150 mL：腦室約 25 mL、腦溝與腦池約 50 mL、脊髓周圍約 75 mL。'+S_('Requisites ch1')+'</p>',
'<ul><li>水腫或腫塊壓迫：腦溝、腦室變小甚至消失；萎縮：變寬。'+S_('蔣宜璋共筆 p.18')+'</li>',
'<li>蛛網膜下腔出血積在腦溝、腦裂、腦池，原本暗的 CSF 被亮的血取代。'+S_('蔣宜璋共筆 p.44；投影片 p.55')+'</li></ul>',
'<div class="demos"><button class="demo" data-d="gw">▶ 中風窗看灰白質</button><button class="demo" data-d="csf">▶ 腦池</button></div>',
'<p class="note">中風窗：視丘（灰質）比內囊旁的白質亮；腦池：鞍上池、四疊體池裡是暗的 CSF。</p>'
].join('')},
{t:'正常鈣化與年齡變化',html:[
'<p>正常（生理性）鈣化很常見，和出血一樣是高密度，要能分辨。'+S_('Requisites ch1')+'</p>',
'<table><tr><th>位置</th><th>年齡</th></tr>',
'<tr><td>松果體</td><td>8 歲以下 2%、青少年 10%；30 歲時多數已鈣化</td></tr>',
'<tr><td>脈絡叢</td><td>15 歲約 5%；40 歲時多數成人鈣化</td></tr>',
'<tr><td>大腦鐮、小腦幕</td><td>成人鈣化甚至骨化不少見；兒童幾乎不會</td></tr>',
'<tr><td>基底核</td><td>30 歲以下少見；30 歲以上常見，常兩側</td></tr>',
'<tr><td>小腦齒狀核</td><td>年長者可鈣化</td></tr></table>',
'<p class="note">'+S_('Requisites ch1')+'</p>',
'<p>年紀大都會萎縮：CSF 空間、腦室、腦溝、硬膜下腔變大，額葉最早最明顯且兩側對稱；硬膜下水瘤不是出血。'+S_('蔣宜璋共筆 p.38')+'老年人顱內 CSF 由約 75 mL 增加到約 150 mL（女）、190 mL（男）。'+S_('Requisites ch1')+'</p>',
'<p>腦室變大可能是萎縮或水腦，處理不同：水腦的顳角也擴大、第三腦室外凸；萎縮的顳角大致正常、第三腦室內凹。Evans index（額角最大寬 ÷ 同層顱骨內徑）&gt;0.3 支持水腦，但測量變異大。'+S_('Requisites ch7')+'</p>',
'<div class="demos"><button class="demo" data-d="calcp">▶ 松果體</button><button class="demo" data-d="calcc">▶ 脈絡叢鈣化</button></div>'
].join('')},
{t:'系統化閱片順序',html:[
'<p>老師辨認病灶的線索，可當頭部 CT 的檢查表：密度 → 腦溝寬窄 → 腦室大小 → 對稱性（腫塊效應、腦疝）→ 軸內或軸外 → 顱骨皮質是否完整；再加上年齡與是否打顯影劑。'+S_('蔣宜璋投影片 p.27')+'</p>',
'<p>外傷：CT 是急性頭部外傷最有效的分流工具；要看定位片（scout），用骨窗找骨折。'+S_('Requisites ch4')+'</p>',
'<p>CT 的盲點：顳葉下方、額葉下方、後顱窩的軸外出血不易看見；嚴重貧血、DIC、超急性出血可能是等密度。'+S_('Requisites ch4')+'</p>',
'<div class="demos"><button class="demo" data-d="ter">▶ 急診閱片順序導覽</button></div>',
'<p class="note">「閱片導覽」分頁的「急診閱片順序」把每一項帶到對應的層與視窗。</p>'
].join('')},
oblSec('三個方向間距越接近，斜切越清楚。本頁 CQ500 是 0.48×0.48×1.25 mm，斜切會比軸切面糊；CTA 兩組（0.8×0.8×1.0、0.5×0.5×0.75）較清楚。','<button class="demo" data-d="oarch">▶ 主動脈弓 candy-cane</button><button class="demo" data-d="ocar">▶ 右頸動脈分叉</button><button class="demo" data-d="oba">▶ 基底動脈</button><button class="demo" data-d="oon">▶ 視神經眶軸</button><button class="demo" data-d="ocpr">▶ 拉直右頸動脈</button><button class="demo" data-d="ocprm">▶ 拉直右 MCA</button>','分區標註'),
vrSec('看血管走向與分支的空間關係（例如動脈瘤和分支的相對位置）、顱骨整體形狀、和病人或團隊說明。','<button class="demo" data-d="v3t1">▶ Willis 環從顱底往上</button><button class="demo" data-d="v3a1">▶ 主動脈弓到頭頸血管</button><button class="demo" data-d="v3mip">▶ 同一組改 MIP</button><button class="demo" data-d="v3h1">▶ 顱骨側面</button><button class="demo" data-d="v3base">▶ 剪掉顱頂看顱底</button>','本節依一般 CT 後處理原理撰寫，未對照原文書。去骨與「其他血管」是用 HU 門檻和連通自動估算，靠近顱底、海綿竇的地方可能殘留骨頭或缺段；分區上色只限資料集原本有標註的血管。')
]};

window.BASICS={init,open,go,n};
})();
