// 試作エンハンスメント（スライダーなし・動きが変わる版）
// ヒーロー: 指/マウスの横位置で温度が変わり、スピンの動き自体が変わる。タップで急冷（クエンチ）。
const hero=document.querySelector('.hero');
if(hero){
  let dragging=false;
  const setTemp=e=>{const r=hero.getBoundingClientRect();const t=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));
    window.__heroTempTarget=0.65+t*1.1; window.__heroAngleTarget=(t-0.5)*0.14;}; // 温度は0.65〜1.75倍、ねじれは±4°の摂動
  hero.addEventListener('pointerdown',e=>{dragging=true;setTemp(e);});
  hero.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'||dragging)setTemp(e);});
  addEventListener('pointerup',()=>{dragging=false;window.__heroTempTarget=1;window.__heroAngleTarget=0;});
  (function ease(){window.__heroTemp=(window.__heroTemp||1)+((window.__heroTempTarget||1)-(window.__heroTemp||1))*0.06;window.__heroAngleOff=(window.__heroAngleOff||0)+((window.__heroAngleTarget||0)-(window.__heroAngleOff||0))*0.06;requestAnimationFrame(ease);})();
  hero.addEventListener('dblclick',()=>{window.__heroQuench=true;});
}
// スクロール出現
document.querySelectorAll('section.wrap, .cards article, .pubs li, .news-row').forEach((el,i)=>{el.classList.add('reveal');el.style.transitionDelay=(i%3)*90+'ms'});
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.12});
document.querySelectorAll('.reveal').forEach(el=>io.observe(el));
// バッジとBibTeXコピー
document.querySelectorAll('.pubs li').forEach(li=>{
  const meta=li.querySelector('.meta');const title=li.querySelector('.title');
  if(meta&&/Editors/.test(meta.textContent)){const b=document.createElement('span');b.className='badge';b.textContent="Editors' Suggestion";title.appendChild(b);}
  const links=li.querySelector('.links');if(!links)return;
  const btn=document.createElement('button');btn.className='bib';btn.type='button';btn.textContent='BibTeX';
  btn.onclick=()=>{const y=li.querySelector('.year').textContent.trim();const a=meta.textContent.split('.')[0].trim();
    const bib='@article{hitomi'+y+',\n  author = {'+a.replace(/, /g,' and ')+'},\n  title = {'+title.textContent.replace("Editors' Suggestion",'').trim()+'},\n  year = {'+y+'}\n}';
    navigator.clipboard&&navigator.clipboard.writeText(bib);btn.textContent='コピーしました';setTimeout(()=>btn.textContent='BibTeX',1600);};
  links.appendChild(btn);
});
