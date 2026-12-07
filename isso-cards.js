/* ============================================================
   МОДУЛЬ КАРТОЧЕК ИССО (isso-cards.js)
   - Загрузка большого PDF, автопоиск заголовков «Карточка №28.07 …»
   - Нарезка на отдельные PDF, хранение в IndexedDB (работает офлайн)
   - Панель управления (плавающая кнопка внизу справа)
   - API: ISSO.openCard('28.07'), ISSO.hasKnown('28.07'),
     ISSO.showPanel(), ISSO.setPattern(регулярка), ISSO.attachTo(...)
   ============================================================ */
(function(){
'use strict';
if(window.ISSO)return;

/* ---------- IndexedDB ---------- */
var DB='isso_cards_db',VER=1;
function openDB(){return new Promise(function(res,rej){var r=indexedDB.open(DB,VER);r.onupgradeneeded=function(e){var db=e.target.result;if(!db.objectStoreNames.contains('cards'))db.createObjectStore('cards',{keyPath:'key'});};r.onsuccess=function(){res(r.result);};r.onerror=function(){rej(r.error);};});}
function dbReq(mode,fn){return openDB().then(function(db){return new Promise(function(res,rej){var tx=db.transaction('cards',mode);var out=fn(tx.objectStore('cards'));tx.oncomplete=function(){res(out&&('result'in out)?out.result:undefined);};tx.onerror=function(){rej(tx.error);};});});}
function dbPut(r){return dbReq('readwrite',function(s){return s.put(r);});}
function dbAll(){return dbReq('readonly',function(s){return s.getAll();});}
function dbGet(k){return dbReq('readonly',function(s){return s.get(k);});}
function dbDel(k){return dbReq('readwrite',function(s){return s.delete(k);});}
function dbClear(){return dbReq('readwrite',function(s){return s.clear();});}

/* ---------- Утилиты ---------- */
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function toast(msg){var t=document.getElementById('toast');if(t){t.textContent=msg;t.classList.add('show');clearTimeout(toast._h);toast._h=setTimeout(function(){t.classList.remove('show');},4000);}else{alert(msg);}}
function numKey(s){return String(s==null?'':s).replace(/,/g,'.').replace(/\s+/g,'').replace(/[^0-9.]/g,'').replace(/\.+$/,'');}

var known={};
function refreshNumbers(){return dbAll().then(function(list){known={};(list||[]).forEach(function(r){known[r.key]=true;});});}
var ready=refreshNumbers().catch(function(){});

/* ---------- CDN-библиотеки ---------- */
var LIBS={pdfjs:'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',worker:'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',pdflib:'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'};
function loadScript(url){return new Promise(function(res,rej){var s=document.createElement('script');s.src=url;s.onload=res;s.onerror=function(){rej(new Error('Не удалось загрузить '+url));};document.head.appendChild(s);});}
function ensureLibs(){var p=Promise.resolve();if(!window.pdfjsLib)p=p.then(function(){return loadScript(LIBS.pdfjs);});if(!window.PDFLib)p=p.then(function(){return loadScript(LIBS.pdflib);});return p.then(function(){if(window.pdfjsLib)window.pdfjsLib.GlobalWorkerOptions.workerSrc=LIBS.worker;});}

/* ---------- Поиск заголовков ---------- */
var defaultPattern=/карточк[аиы]\s*[№n#]?\s*([0-9]{1,3}[.,][0-9]{1,3})/i;
var cardPattern=null;
function findHeader(text){
  var pat=cardPattern||defaultPattern;
  var m=pat.exec(text);
  if(!m)return null;
  var rest=text.slice(m.index+m[0].length).replace(/^[\s.:;,\-–—]+/,'').trim();
  return {number:m[1].replace(',','.'),title:rest.slice(0,120)};
}

/* ---------- Разбор большого PDF ---------- */
async function analyzePdf(buf,onProgress){
  var pdf=await window.pdfjsLib.getDocument({data:new Uint8Array(buf)}).promise;
  var total=pdf.numPages,starts=[];
  for(var p=1;p<=total;p++){
    var page=await pdf.getPage(p);
    var tc=await page.getTextContent();
    var text=tc.items.map(function(it){return it.str;}).join(' ');
    var h=findHeader(text);
    if(h)starts.push({number:h.number,title:h.title,page:p});
    if(onProgress)onProgress(p,total);
  }
  return {starts:starts,total:total};
}
async function sliceRange(srcDoc,from,to){
  var doc=await window.PDFLib.PDFDocument.create();
  var idx=[];for(var p=from;p<=to;p++)idx.push(p-1);
  var pages=await doc.copyPages(srcDoc,idx);
  for(var i=0;i<pages.length;i++)doc.addPage(pages[i]);
  return await doc.save();
}
async function importPdf(file,onProgress){
  await ensureLibs();
  var buf=await file.arrayBuffer();
  if(onProgress)onProgress(0,0,'Читаю файл…');
  var an=await analyzePdf(buf,onProgress);
  if(!an.starts.length)throw new Error('Заголовки карточек не найдены. Возможно, это скан без текста — используйте ручную нарезку.');
  var src=await window.PDFLib.PDFDocument.load(buf,{ignoreEncryption:true});
  var saved=[];
  for(var i=0;i<an.starts.length;i++){
    var st=an.starts[i];
    var to=(i+1<an.starts.length)?an.starts[i+1].page-1:an.total;
    if(to<st.page)to=st.page;
    var bytes=await sliceRange(src,st.page,to);
    var rec={key:numKey(st.number),number:st.number,title:st.title,from:st.page,to:to,data:bytes.buffer,importedAt:Date.now()};
    await dbPut(rec);
    known[rec.key]=true;
    saved.push(rec);
    if(onProgress)onProgress(-1,-1,'Сохранено: карточка №'+st.number+' ('+(i+1)+' из '+an.starts.length+')');
  }
  return saved;
}
async function sliceManual(file,from,to,number,title){
  await ensureLibs();
  from=parseInt(from,10);to=parseInt(to,10);
  if(!(from>=1&&to>=from))throw new Error('Проверьте номера страниц');
  var buf=await file.arrayBuffer();
  var src=await window.PDFLib.PDFDocument.load(buf,{ignoreEncryption:true});
  if(to>src.getPageCount())to=src.getPageCount();
  var bytes=await sliceRange(src,from,to);
  var rec={key:numKey(number),number:String(number).trim(),title:title||'',from:from,to:to,data:bytes.buffer,importedAt:Date.now()};
  await dbPut(rec);known[rec.key]=true;
  return rec;
}

/* ---------- Просмотр карточки ---------- */
function showViewer(url,label){
  var ov=document.createElement('div');ov.className='isso-ov isso-viewer';
  ov.innerHTML='<div class="isso-vtop"><span class="isso-vtitle">'+esc(label||'Карточка ИССО')+'</span>'
    +'<a class="isso-vbtn" href="'+url+'" target="_blank" rel="noopener">Открыть отдельно</a>'
    +'<button class="isso-vbtn" data-close>Закрыть</button></div>'
    +'<iframe class="isso-frame" src="'+url+'"></iframe>';
  document.body.appendChild(ov);
  ov.querySelector('[data-close]').addEventListener('click',function(){ov.remove();});
}
function openCard(number){
  var k=numKey(number);
  return dbGet(k).then(function(rec){
    if(!rec){toast('Карточка №'+number+' не найдена — загрузите файл с карточками');return;}
    var blob=new Blob([rec.data],{type:'application/pdf'});
    showViewer(URL.createObjectURL(blob),'Карточка №'+rec.number+(rec.title?' · '+rec.title:''));
  });
}

/* ---------- Панель управления ---------- */
var pdfInput=null,lastFile=null;
function getInput(){
  if(!pdfInput){pdfInput=document.createElement('input');pdfInput.type='file';pdfInput.accept='application/pdf';pdfInput.style.display='none';document.body.appendChild(pdfInput);}
  return pdfInput;
}
function renderList(box){
  dbAll().then(function(list){
    list.sort(function(a,b){return a.key.localeCompare(b.key,undefined,{numeric:true});});
    if(!list.length){box.innerHTML='<div class="isso-muted">Карточек пока нет.</div>';return;}
    box.innerHTML=list.map(function(r){
      return '<div class="isso-item"><div class="isso-n">№ '+esc(r.number)+(r.title?' — '+esc(r.title):'')+'</div>'
        +'<div class="isso-a">страницы '+r.from+'–'+r.to+'</div>'
        +'<div class="isso-act"><button class="isso-mini" data-view="'+esc(r.key)+'">Просмотреть</button>'
        +'<button class="isso-mini red" data-del="'+esc(r.key)+'">Удалить</button></div></div>';
    }).join('');
    box.querySelectorAll('[data-view]').forEach(function(b){b.addEventListener('click',function(){openCard(b.getAttribute('data-view'));});});
    box.querySelectorAll('[data-del]').forEach(function(b){b.addEventListener('click',function(){
      if(!confirm('Удалить эту карточку?'))return;
      var k=b.getAttribute('data-del');
      dbDel(k).then(function(){delete known[k];renderList(box);});
    });});
  });
}
function showPanel(){
  var old=document.getElementById('issoPanel');if(old)old.remove();
  var ov=document.createElement('div');ov.id='issoPanel';ov.className='isso-ov';
  ov.innerHTML='<div class="isso-sheet">'
    +'<div class="isso-head"><b>Карточки ИССО</b><button class="isso-x" data-close>✕</button></div>'
    +'<div class="isso-body">'
    +'<button class="btn primary" id="issoUpload">📥 Загрузить PDF с карточками</button>'
    +'<div class="isso-progress" id="issoProg" hidden></div>'
    +'<div class="isso-muted">Автопоиск ищет заголовки вида «Карточка №28.07 …». Если карточки не нашлись (например, это скан), воспользуйтесь ручной нарезкой.</div>'
    +'<details class="isso-details"><summary>Ручная нарезка</summary>'
    +'<label class="isso-lab">Номер карточки<input id="issoMNum" placeholder="например 28.07"></label>'
    +'<label class="isso-lab">Название (необязательно)<input id="issoMTitle" placeholder="труба железобетонная"></label>'
    +'<div class="isso-row"><label class="isso-lab">Стр. с<input id="issoMFrom" type="number" min="1"></label><label class="isso-lab">Стр. по<input id="issoMTo" type="number" min="1"></label></div>'
    +'<button class="btn" id="issoMSlice">✂️ Нарезать</button>'
    +'</details>'
    +'<div id="issoList"></div>'
    +'<button class="btn danger" id="issoClearAll">🗑 Удалить все карточки</button>'
    +'</div></div>';
  document.body.appendChild(ov);
  ov.querySelector('[data-close]').addEventListener('click',function(){ov.remove();});
  ov.addEventListener('click',function(e){if(e.target===ov)ov.remove();});
  var inp=getInput();
  ov.querySelector('#issoUpload').addEventListener('click',function(){inp.click();});
  inp.onchange=function(){
    lastFile=inp.files&&inp.files[0]||null;inp.value='';
    if(!lastFile)return;
    var prog=ov.querySelector('#issoProg');prog.hidden=false;
    importPdf(lastFile,function(p,total,msg){prog.textContent=msg||('Читаю страницу '+p+' из '+total+'…');})
      .then(function(saved){prog.hidden=true;toast('Готово. Найдено карточек: '+saved.length);renderList(ov.querySelector('#issoList'));})
      .catch(function(e){prog.hidden=true;toast(e.message||'Ошибка разбора PDF');});
  };
  ov.querySelector('#issoMSlice').addEventListener('click',function(){
    if(!lastFile){toast('Сначала нажмите «Загрузить PDF» и выберите файл');return;}
    var num=ov.querySelector('#issoMNum').value.trim();
    if(!num){toast('Укажите номер карточки');return;}
    var prog=ov.querySelector('#issoProg');prog.hidden=false;prog.textContent='Нарезаю…';
    sliceManual(lastFile,ov.querySelector('#issoMFrom').value,ov.querySelector('#issoMTo').value,num,ov.querySelector('#issoMTitle').value.trim())
      .then(function(){prog.hidden=true;toast('Карточка №'+num+' сохранена');renderList(ov.querySelector('#issoList'));})
      .catch(function(e){prog.hidden=true;toast(e.message||'Ошибка');});
  });
  ov.querySelector('#issoClearAll').addEventListener('click',function(){
    if(confirm('Удалить все сохранённые карточки?')){dbClear().then(function(){known={};renderList(ov.querySelector('#issoList'));toast('Карточки удалены');});}
  });
  renderList(ov.querySelector('#issoList'));
}

/* ---------- Стили и кнопка ---------- */
var CSS='.isso-fab{position:fixed;right:14px;bottom:calc(24px + env(safe-area-inset-bottom));z-index:60;background:#1d4ed8;color:#fff;border:none;border-radius:24px;padding:12px 16px;font-size:14px;font-family:inherit;box-shadow:0 4px 14px rgba(29,78,216,.4);cursor:pointer}'
+'.isso-ov{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:100;display:flex;align-items:flex-end;justify-content:center}'
+'.isso-sheet{background:#f1f5f9;width:100%;max-width:640px;max-height:88vh;border-radius:18px 18px 0 0;overflow:auto;padding-bottom:24px}'
+'.isso-head{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;background:#fff;position:sticky;top:0;z-index:2}'
+'.isso-x{background:#eef2f7;border:none;border-radius:10px;width:34px;height:34px;font-size:16px;cursor:pointer;font-family:inherit}'
+'.isso-body{padding:14px}'
+'.isso-badge{display:inline-block;background:#dbeafe;color:#1d4ed8;font-size:11px;font-weight:600;border-radius:8px;padding:2px 8px;margin-top:5px}'
+'.isso-viewer{align-items:stretch;flex-direction:column;background:#0f172a}'
+'.isso-vtop{display:flex;gap:8px;align-items:center;padding:10px 14px;background:#1e293b}'
+'.isso-vtitle{flex:1;font-size:14px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
+'.isso-vbtn{background:rgba(255,255,255,.14);color:#fff;border:none;border-radius:8px;padding:8px 12px;font-size:13px;text-decoration:none;font-family:inherit;cursor:pointer;white-space:nowrap}'
+'.isso-frame{flex:1;border:none;width:100%;background:#fff}'
+'.isso-item{background:#fff;border-radius:12px;padding:12px 14px;margin-bottom:8px;box-shadow:0 1px 3px rgba(15,23,42,.08)}'
+'.isso-n{font-weight:700;font-size:15px}'
+'.isso-a{font-size:12px;color:#94a3b8;margin-top:2px}'
+'.isso-act{display:flex;gap:8px;margin-top:8px}'
+'.isso-mini{flex:1;border:none;border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit;background:#eef2f7;color:#1d4ed8;cursor:pointer}'
+'.isso-mini.red{background:#fee2e2;color:#dc2626}'
+'.isso-muted{color:#64748b;font-size:12px;margin:10px 0;line-height:1.5}'
+'.isso-lab{display:block;font-size:12px;color:#64748b;margin:10px 0 4px}'
+'.isso-lab input{width:100%;padding:9px 10px;border-radius:8px;border:1px solid #cbd5e1;font-size:15px;font-family:inherit}'
+'.isso-row{display:flex;gap:10px}'
+'.isso-progress{background:#dbeafe;color:#1d4ed8;padding:10px 12px;border-radius:10px;font-size:13px;margin-bottom:10px}'
+'.isso-details{background:#fff;border-radius:12px;padding:10px 14px;margin-bottom:10px;box-shadow:0 1px 3px rgba(15,23,42,.08)}'
+'.isso-details summary{font-size:14px;font-weight:600;cursor:pointer}';
var st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
var fab=document.createElement('button');fab.className='isso-fab';fab.textContent='🗂 Карточки ИССО';
fab.addEventListener('click',showPanel);document.body.appendChild(fab);

/* ---------- API ---------- */
window.ISSO={
  ready:function(){return ready;},
  hasKnown:function(n){return !!known[numKey(n)];},
  openCard:openCard,
  importPdf:importPdf,
  sliceManual:sliceManual,
  showPanel:showPanel,
  setPattern:function(re){cardPattern=re;},
  attachTo:function(container,number){
    if(!container||!number||!known[numKey(number)])return false;
    if(container.querySelector('.isso-attach'))return true;
    var b=document.createElement('button');b.className='btn primary isso-attach';b.textContent='📄 Просмотреть карточку ИССО';
    b.addEventListener('click',function(){openCard(number);});
    container.appendChild(b);return true;
  }
};
})();
