(function(){
"use strict";
var data=JSON.parse(document.getElementById('diary-data').textContent);
var cal=document.getElementById('cal'),label=document.getElementById('cal-label'),
empty=document.getElementById('cal-empty');
var book=document.getElementById('diary-book'),base=document.getElementById('diary-base'),
cast=document.getElementById('diary-cast'),pager=document.getElementById('diary-pager'),
prevBtn=document.getElementById('diary-prev'),nextBtn=document.getElementById('diary-next'),
pos=document.getElementById('diary-pos');
var keys=Object.keys(data).sort();           // 古い順
var DOW=['日','月','火','水','木','金','土'];
var reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
var current=keys.length?keys[keys.length-1]:null;   // 初期表示は最新
var cur=current?new Date(current+'T00:00:00'):new Date();
cur.setDate(1);
var animating=false,pending=null;

function pad(n){return String(n).padStart(2,'0');}

/* ---- 1ページ分の描画（textContent で正確に） ----
   watchPhoto は下地（base）だけ true にする。計測用プローブや葉の
   テンプレートの写真にも load で fitHeight を呼ぶリスナーを付けると、
   fitHeight→measure→プローブ写真の load→fitHeight… と自己増殖し、
   写真付きの日が前後に2つあると指数的に増えて固まる（2027-01-02 修正）。 */
function fillSheet(sheet,key,watchPhoto){
  var d=data[key];
  sheet.innerHTML='';
  var meta=document.createElement('p');
  meta.className='meta';
  meta.textContent=key.replaceAll('-',' . ')+
    '（'+DOW[new Date(key+'T00:00:00').getDay()]+'）';
  sheet.appendChild(meta);
  if(d.t){
    var h=document.createElement('h3');
    h.textContent=d.t;
    sheet.appendChild(h);
  }
  d.b.split('\n').forEach(function(p){
    if(!p.trim())return;
    var el=document.createElement('p');
    el.className='body';
    el.textContent=p;
    sheet.appendChild(el);
  });
  if(d.p){
    var fig=document.createElement('figure');
    fig.className='diary-photo';
    var img=document.createElement('img');
    img.decoding='async';
    img.src=d.p;
    img.alt='';
    img.draggable=false;
    if(watchPhoto){
      img.addEventListener('load',function(){
        /* すでに別のページに差し替わった写真の load では測り直さない */
        if(sheet.contains(img))fitHeight(false);
      });
    }
    fig.appendChild(img);
    sheet.appendChild(fig);
  }
}

/* ---- 高さ: 現在のページと前後のページが収まる高さに揃える
        （めくり中に高さが跳ねない。遠い日へ跳ぶときはめくりと一緒に伸縮） ---- */
/* 高さはページ幅だけで決まるので幅ごとにキャッシュし、めくるたびに
   プローブ（写真の複製＋強制レイアウト）を作り直さない。
   写真が未読込で高さが確定していない計測はキャッシュしない。 */
var measureCache={};
function measure(key){
  var cacheKey=key+'@'+book.clientWidth;
  if(measureCache[cacheKey])return measureCache[cacheKey];
  var probe=document.createElement('div');
  probe.className='diary-measure';
  var sheet=document.createElement('div');
  sheet.className='diary-sheet';
  probe.appendChild(sheet);
  book.appendChild(probe);
  fillSheet(sheet,key);
  var h=sheet.scrollHeight+4;   /* 枠線分+余白 */
  var img=sheet.querySelector('img');
  book.removeChild(probe);
  if(!img||(img.complete&&img.naturalHeight>0))measureCache[cacheKey]=h;
  return h;
}
function neighborKeys(key){
  var i=keys.indexOf(key),out=[key];
  if(i>0)out.push(keys[i-1]);
  if(i<keys.length-1)out.push(keys[i+1]);
  return out;
}
function fitHeight(animate,extraKeys){
  if(!current||animating)return;
  var list=neighborKeys(current);
  (extraKeys||[]).forEach(function(k){
    if(list.indexOf(k)<0)list.push(k);
  });
  var max=0;
  list.forEach(function(k){max=Math.max(max,measure(k));});
  if(animate&&!reduced.matches)book.classList.add('height-anim');
  else book.classList.remove('height-anim');
  book.style.height=max+'px';
}

/* ---- カレンダー（現行のまま。選択中の日だけ同期する） ---- */
function render(){
  var y=cur.getFullYear(),m=cur.getMonth();
  label.textContent=y+' . '+(m+1);
  cal.innerHTML='';
  DOW.forEach(function(d){var e=document.createElement('div');e.className='dow';e.textContent=d;cal.appendChild(e);});
  var first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate();
  for(var i=0;i<first;i++)cal.appendChild(document.createElement('div'));
  for(var d=1;d<=days;d++){
    var key=y+'-'+pad(m+1)+'-'+pad(d);
    var e=document.createElement('div');
    e.className='day'+(data[key]?' has':'')+(key===current?' sel':'');
    e.innerHTML=d+(data[key]?'<span class="dot"></span>':'');
    if(data[key]){(function(k){e.onclick=function(){go(k);};})(key);}
    cal.appendChild(e);
  }
  empty.hidden=keys.length>0;
}
function syncUI(){
  var i=keys.indexOf(current);
  prevBtn.disabled=i<=0;
  nextBtn.disabled=i>=keys.length-1;
  pos.textContent=(i+1)+' / '+keys.length;
  /* めくり先が表示中の月と違う月なら、カレンダーもその月へ */
  var y=+current.slice(0,4),m=+current.slice(5,7)-1;
  if(cur.getFullYear()!==y||cur.getMonth()!==m){
    cur=new Date(y,m,1);
  }
  render();
}

/* ---- ページめくり ----
   紙面を横18ストリップに分け、各ストリップを弧長に沿って配置して
   紙のしなり（曲率）を出す。綴じ目（左端、u=0）が軸で、小口（右端、u=1）が
   先に持ち上がって弧を描き、左へ倒れ込む。
     進行度 p: 0=右に平ら / 1=左に平ら
     角度 α(u,p) = π·smootherstep(p·(1+LAG) − LAG·(1−u))
                   + BEND·sin(πp)^1.15·(u−0.5)
   第1項は小口側が先行し綴じ目側が遅れる位相差、第2項は途中だけ
   曲率を強める（小口が少し巻き込む）ための項。
   ストリップ左端の位置は ∫(cosα, sinα)ds の離散積分で求めるので、
   継ぎ目なく円筒面に沿って巻く形になる。
   新しい日へは p:0→1、古い日へは p:1→0（同じ軌道の時間反転）。
   葉の表=古い日のページ、裏=白紙、下地=新しい日のページ（両方向共通）。 */
var LAG=0.42,BEND=0.5;

function clamp01(x){return x<0?0:x>1?1:x;}
function smoother(x){
  x=clamp01(x);
  return x*x*x*(x*(x*6-15)+10);
}
function angleAt(u,p){
  var a=Math.PI*smoother(p*(1+LAG)-LAG*(1-u))
        +BEND*Math.pow(Math.sin(Math.PI*p),1.15)*(u-0.5);
  return Math.max(0,a);
}
/* 法線と光（手前やや右）の内積から陰影の濃さへ。平らな面では0 */
function shadeFor(dot){
  return Math.min(0.6,Math.max(0,0.62*(0.95-dot)/1.27));
}

function go(key){
  if(!data[key]||key===current)return;
  if(animating){pending=key;return;}

  var from=current;
  var forward=keys.indexOf(key)>keys.indexOf(from);
  current=key;
  syncUI();

  if(reduced.matches){
    fillSheet(base,key,true);
    fitHeight(false);
    return;
  }

  /* めくり先が今の高さに収まらなければ、めくりと一緒に紙を伸ばす */
  fitHeight(true,[key,from]);
  animating=true;
  var olderKey=forward?from:key;
  var newerKey=forward?key:from;
  fillSheet(base,newerKey,true);                 // 下地は新しい日のページ

  var W=book.clientWidth;
  /* 狭い画面（スマホ）ではストリップを減らし、全面シート＋写真の
     複製枚数と毎フレームの描画量を抑える */
  var STRIPS=W<560?14:18;
  var w=W/STRIPS;
  var overlap=0.75;                          // 継ぎ目の隙間防止（px）

  var frontTpl=document.createElement('div');
  frontTpl.className='diary-sheet';
  fillSheet(frontTpl,olderKey);
  var backTpl=document.createElement('div');
  backTpl.className='diary-sheet back-sheet';

  var leaf=document.createElement('div');
  leaf.className='diary-leaf';
  leaf.setAttribute('aria-hidden','true');

  /* 全面シートを複製し、ストリップの切り取り位置に合わせてずらす。
     表: left = -i·w ／ 裏: 180度回転した座標系なので left = i·w + (w+overlap) - W */
  function makeLayer(tpl,left,i,isBack){
    var face=document.createElement('div');
    var sheet=tpl.cloneNode(true);
    sheet.style.width=W+'px';
    sheet.style.left=left+'px';
    face.appendChild(sheet);
    /* 陰影は単色なので全面幅にせずストリップ幅だけにする
       （全面幅だと表裏×2種×ストリップ数の全面レイヤーが毎フレーム
       不透明度更新され、スマホで描画が詰まる）。角丸は端の
       ストリップだけ、紙の角に合う側に付ける */
    var radius='0';
    if(!isBack){
      if(i===0)radius='5px 0 0 5px';
      else if(i===STRIPS-1)radius='0 15px 15px 0';
    }else{
      if(i===STRIPS-1)radius='15px 0 0 15px';
      else if(i===0)radius='0 5px 5px 0';
    }
    function overlay(cls){
      var el=document.createElement('div');
      el.className=cls;
      el.style.width=(w+overlap)+'px';
      el.style.left='0';
      el.style.borderRadius=radius;
      face.appendChild(el);
      return el;
    }
    var shade=overlay('diary-shade');
    var sheen=overlay('diary-sheen');
    return {face:face,sheet:sheet,shade:shade,sheen:sheen};
  }

  var strips=[];
  for(var i=0;i<STRIPS;i++){
    var strip=document.createElement('div');
    strip.className='diary-strip';
    strip.style.width=(w+overlap)+'px';
    var front=makeLayer(frontTpl,-i*w,i,false);
    front.face.className='diary-sface front';
    var back=makeLayer(backTpl,i*w+(w+overlap)-W,i,true);
    back.face.className='diary-sface back';
    strip.appendChild(front.face);
    strip.appendChild(back.face);
    leaf.appendChild(strip);
    strips.push({el:strip,front:front,back:back,faded:false});
  }

  function renderFlip(p){
    var alphas=[],i,a;
    for(i=0;i<STRIPS;i++)alphas.push(angleAt((i+0.5)/STRIPS,p));

    /* 左に倒れ切る直前（p>0.86）は葉を消し込み、逆方向では現れさせる。
       コンテナの opacity は preserve-3d を潰すので、シート側に掛ける */
    var fade=smoother((1-p)/0.14);

    var x=0,z=0,maxZ=0;
    var wSum=0,cxSum=0,cxxSum=0;
    for(i=0;i<STRIPS;i++){
      a=alphas[i];
      var cos=Math.cos(a),sin=Math.sin(a);
      var s=strips[i];
      s.el.style.transform=
        'translate3d('+x.toFixed(2)+'px,0,'+z.toFixed(2)+'px)'+
        ' rotateY('+(-a*180/Math.PI).toFixed(3)+'deg)';

      var dotF=-0.32*sin+0.95*cos;     // 表の法線・光の内積
      var curv=clamp01(Math.abs(
        alphas[Math.min(i+1,STRIPS-1)]-alphas[Math.max(i-1,0)])/0.55);
      var sheen=(0.12*Math.max(0,sin)*curv*fade).toFixed(3);
      s.front.shade.style.opacity=(shadeFor(dotF)*fade).toFixed(3);
      s.back.shade.style.opacity=(shadeFor(-dotF)*fade).toFixed(3);
      s.front.sheen.style.opacity=sheen;
      s.back.sheen.style.opacity=sheen;
      if(fade<1||s.faded){
        s.front.sheet.style.opacity=fade.toFixed(3);
        s.back.sheet.style.opacity=fade.toFixed(3);
        s.faded=fade<1;
      }

      /* 影の位置決め用: 持ち上がった部分の高さで重み付けした重心 */
      var mx=x+0.5*w*cos,mz=z+0.5*w*sin;
      if(mz>0){wSum+=mz;cxSum+=mz*mx;cxxSum+=mz*mx*mx;}
      maxZ=Math.max(maxZ,z,z+w*sin);
      x+=w*cos;
      z+=w*sin;
    }

    /* 下のページの影: 重心へ移動し、広がりに合わせて伸縮、高さで濃さが決まる */
    if(wSum>0&&maxZ>1){
      var cx=cxSum/wSum;
      var spread=Math.sqrt(Math.max(0,cxxSum/wSum-cx*cx));
      var desired=Math.min(0.95*W,Math.max(0.30*W,2.4*spread+0.20*W));
      var edge=clamp01((cx+0.12*W)/(0.25*W))*
               clamp01((1.08*W-cx)/(0.25*W));
      cast.style.opacity=(0.85*clamp01(maxZ/(0.42*W))*edge).toFixed(3);
      cast.style.transform=
        'translate3d('+(cx-0.29*W).toFixed(1)+'px,'+
        (maxZ*0.04).toFixed(1)+'px,0) scaleX('+(desired/(0.58*W)).toFixed(3)+')';
    }else{
      cast.style.opacity='0';
    }
  }

  var dist=Math.abs(keys.indexOf(key)-keys.indexOf(from));
  var duration=800+Math.min(dist-1,2)*40;   // 隣=800ms、離れるほど少し長く

  renderFlip(forward?0:1);                   // 初期姿勢を決めてから載せる
  book.appendChild(leaf);
  cast.style.willChange='transform,opacity'; /* めくり中だけ（常時付けない） */

  var finished=false,watchdog=null;
  function finish(){
    if(finished)return;
    finished=true;
    clearTimeout(watchdog);
    leaf.remove();
    cast.style.opacity='0';
    cast.style.transform='';
    cast.style.willChange='';
    fillSheet(base,key,true);
    animating=false;
    fitHeight(true);
    if(pending&&pending!==current){
      var p=pending;pending=null;go(p);
    }else{
      pending=null;
    }
  }
  var start=null;
  function frame(ts){
    if(finished)return;
    if(start===null)start=ts;
    var t=clamp01((ts-start)/duration);
    renderFlip(forward?t:1-t);
    if(t<1){
      requestAnimationFrame(frame);
      return;
    }
    finish();
  }
  requestAnimationFrame(frame);
  /* rAF が何らかの理由で止まっても葉と animating が残って
     以後のタップを受け付けなくならないよう、保険で必ず締める */
  watchdog=setTimeout(finish,duration+800);
}

document.getElementById('cal-prev').onclick=function(){cur.setMonth(cur.getMonth()-1);render();};
document.getElementById('cal-next').onclick=function(){cur.setMonth(cur.getMonth()+1);render();};
prevBtn.addEventListener('click',function(){
  var i=keys.indexOf(current);
  if(i>0)go(keys[i-1]);
});
nextBtn.addEventListener('click',function(){
  var i=keys.indexOf(current);
  if(i<keys.length-1)go(keys[i+1]);
});
document.addEventListener('keydown',function(e){
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
  if(e.target.closest&&e.target.closest('input,textarea,select,[contenteditable]'))return;
  if(e.key==='ArrowLeft'&&!prevBtn.disabled){e.preventDefault();prevBtn.click();}
  if(e.key==='ArrowRight'&&!nextBtn.disabled){e.preventDefault();nextBtn.click();}
});

/* スワイプ: 左へ払う=次の日、右へ払う=前の日 */
var tx=null,ty=null;
book.addEventListener('touchstart',function(e){
  tx=e.changedTouches[0].clientX;
  ty=e.changedTouches[0].clientY;
},{passive:true});
book.addEventListener('touchend',function(e){
  if(tx===null)return;
  var dx=e.changedTouches[0].clientX-tx;
  var dy=e.changedTouches[0].clientY-ty;
  tx=ty=null;
  if(Math.abs(dx)<48||Math.abs(dx)<Math.abs(dy)*1.4)return;
  if(dx<0)nextBtn.click();else prevBtn.click();
},{passive:true});

var resizeTimer=null;
window.addEventListener('resize',function(){
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(function(){fitHeight(false);},150);
});

/* 前後の写真を先読みして、めくり中に空白にならないようにする */
function preloadNeighbors(){
  neighborKeys(current).forEach(function(k){
    if(data[k].p){var im=new Image();im.src=data[k].p;}
  });
}

if(current){
  fillSheet(base,current,true);
  syncUI();
  fitHeight(false);
  preloadNeighbors();
  /* フォント読み込み後に高さを再計測 */
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){
    measureCache={};
    fitHeight(false);
  });
}else{
  book.hidden=true;
  pager.hidden=true;
  render();
}
})();

/* Gallery本棚: 書影タップで詳細（タイトル・著者・登録日・一言）を切り替える。
   本棚セクションがないページでは何もしない。 */
(function(){
"use strict";
var section=document.querySelector('.bookshelf');
if(!section)return;
var books=Array.prototype.slice.call(section.querySelectorAll('.book'));
var detail=document.getElementById('book-detail');
if(!books.length||!detail)return;
var title=document.getElementById('bs-d-title'),
author=document.getElementById('bs-d-author'),
meta=document.getElementById('bs-d-meta'),
date=document.getElementById('bs-d-date'),
memo=document.getElementById('bs-d-memo');

/* 書影が読み込めなかったらCSS表紙に戻す */
books.forEach(function(book){
  var img=book.querySelector('.cover-photo');
  if(!img)return;
  img.addEventListener('error',function(){
    var cover=book.querySelector('.cover');
    if(cover)cover.classList.remove('has-photo');
    img.remove();
  });
});

function select(book){
  books.forEach(function(b){
    b.setAttribute('aria-pressed',b===book?'true':'false');
  });
  title.textContent=book.dataset.title||'';
  author.textContent=book.dataset.author||'';
  date.textContent=book.dataset.date||'';
  meta.hidden=!book.dataset.date;
  memo.textContent=book.dataset.memo||'';
  memo.hidden=!book.dataset.memo;
  detail.classList.remove('swap');
  void detail.offsetWidth; /* アニメーションを再始動 */
  detail.classList.add('swap');
}
books.forEach(function(book){
  book.addEventListener('click',function(){select(book);});
});
})();
