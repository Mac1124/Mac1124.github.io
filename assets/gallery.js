(function(){
var data=JSON.parse(document.getElementById('diary-data').textContent);
var cal=document.getElementById('cal'),label=document.getElementById('cal-label'),
entry=document.getElementById('cal-entry'),empty=document.getElementById('cal-empty');
var keys=Object.keys(data).sort();
var cur=keys.length?new Date(keys[keys.length-1]+'T00:00:00'):new Date();
cur.setDate(1);
function show(key){
  var d=data[key];if(!d)return;
  var html='<p class="meta">'+key.replaceAll('-',' . ')+'</p>';
  if(d.t)html+='<h3></h3>';
  entry.innerHTML=html;
  if(d.t)entry.querySelector('h3').textContent=d.t;
  d.b.split('\n').forEach(function(p){if(p.trim()){var el=document.createElement('p');el.textContent=p;entry.appendChild(el);}});
  if(d.p){var img=document.createElement('img');img.src=d.p;img.alt='';img.className='entry-photo';entry.appendChild(img);}
  entry.hidden=false;
}
function render(){
  var y=cur.getFullYear(),m=cur.getMonth();
  label.textContent=y+' . '+(m+1);
  cal.innerHTML='';
  ['日','月','火','水','木','金','土'].forEach(function(d){var e=document.createElement('div');e.className='dow';e.textContent=d;cal.appendChild(e);});
  var first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate();
  for(var i=0;i<first;i++)cal.appendChild(document.createElement('div'));
  for(var d=1;d<=days;d++){
    var key=y+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');
    var e=document.createElement('div');
    e.className='day'+(data[key]?' has':'');
    e.innerHTML=d+(data[key]?'<span class="dot"></span>':'');
    if(data[key]){(function(k,el){el.onclick=function(){
      cal.querySelectorAll('.day').forEach(function(x){x.classList.remove('sel');});
      el.classList.add('sel');show(k);};})(key,e);}
    cal.appendChild(e);
  }
  empty.hidden=keys.length>0;
}
document.getElementById('cal-prev').onclick=function(){cur.setMonth(cur.getMonth()-1);render();};
document.getElementById('cal-next').onclick=function(){cur.setMonth(cur.getMonth()+1);render();};
render();
if(keys.length)show(keys[keys.length-1]);
})();
