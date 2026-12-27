import '@fontsource/amiri-quran/arabic-400.css'
import './reader.css'
import {ArrowRight,BookOpen,Bookmark,Check,ChevronLeft,ChevronRight,Headphones,List,SlidersHorizontal,Ellipsis,Maximize,Minimize} from 'lucide'
import {pages,chapters,verse} from './data.js'
import {ayat,rows,num,plan} from './book.js'
import {btn,small,icon,modal,popup,toast} from './ui.js'
import {directory,actions,rubLabel} from './library.js'
import {player} from './recite.js'

const heading=id=>`<h3 class="interactive-surah"><b>سورة ${chapters[id-1].name}</b></h3>`
const basmala=()=>`<div class="interactive-basmala">${verse(1,1)}</div>`
function fragment({v,text,end}){
 return `<span data-v="${v.index}" ${v.rub>0?'title="'+rubLabel(v.rub)+'"':''}>${text}${end?'<i class="verseNo">'+num(v.id)+'</i>'+(v.sajda?'<i class="sajda">سجدة</i>':''):''}</span>`
}
function sheet(p,flow){
 const first=pages[p][0]
 const body=flow?pages[p].map(v=>
  (v.id===1?heading(v.sura)+([1,9].includes(v.sura)?'':basmala()):'')+
  fragment({v,text:v.text,end:true})).join(' '):
 rows(p).map(line=>Array.isArray(line)?'<div class="line"><div>'+line.map(fragment).join(' ')+'</div></div>':line===0?basmala():heading(-line)).join('')
 return `<article data-sheet="${p}" class="sheet ${p<3?'opening':''}">
 <div class="interactive-folio"><span>سورة ${first.name}</span><em>✦</em><span>الجزء ${num(first.juz)}</span></div>
 <div class="interactive-quran">${body}</div>
 <div class="foot"><span>${num(p)}</span></div></article>`
}
const range=(k,label,min,max,value,step=1)=>`<label class="slider">${label}<input type="range" name="${k}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`
export function reader(app,s,save,finish,logical){
 app.innerHTML=`<main class="interactive-reader">
 <div class="rTop">${small('home',ArrowRight,'العودة ليومي')}<button data-action="jump" class="location"></button>
 ${document.documentElement.requestFullscreen?small('full',Maximize,'ملء الشاشة'):''}${small('preferences',SlidersHorizontal,'خيارات القراءة')}</div>
 <div class="viewport" tabindex="0" aria-label="القرآن الكريم"><div class="sheets"></div></div>
 <div class="player" hidden></div>
 <div class="rBottom"><div class="interactive-turn"></div><div class="toolbar">
 ${btn('jump',icon(List)+'الفهرس')}${btn('mark',icon(Bookmark)+'الآية')}${btn('listen',icon(Headphones)+'استماع')}<div class="commit"></div></div></div>
 ${btn('show',icon(Ellipsis),'restore','إظهار الأدوات')}</main>`
 const root=app.querySelector('.interactive-reader'), viewport=root.querySelector('.viewport'), stack=root.querySelector('.sheets')
 const signal=new AbortController()
 const listen=(el,type,fn,opts={})=>el.addEventListener(type,fn,{...opts,signal:signal.signal})
 let resumeTimer,v=ayat[s.last],hide,hold,press,swallow=0,wake,scrollTimer,ready=true,dbl=false
 const sound=player(s,save,a=>{
  if(!stack.querySelector('[data-v="'+a.index+'"]'))show(a)
  else{remember(a);focus(a,'sounding');update()}
 })
 const flow=()=>s.readerMode==='flow'
 function remember(a){
  if(v.p!==a.p)s.recent=[v.index,...s.recent.filter(i=>i!==v.index)].slice(0,20)
  v=a;s.last=a.index;save()
 }
 function update(){
  const {done,goal}=plan(s,logical())
  root.querySelector('.location').innerHTML='<b>سورة '+v.name+'</b><small>الجزء '+num(v.juz)+' · '+rubLabel(v.quarter)+'</small>'
  root.querySelector('.interactive-turn').innerHTML=(v.p>(dbl?2:1)?small('prev',ChevronRight,'السابق'):'<span></span>')+
   btn('jump',(dbl?num(+stack.firstChild.dataset.sheet)+' – '+num(+stack.lastChild.dataset.sheet):num(v.p))+' من ٦٠٤')+(v.p<(dbl?603:604)?small('next',ChevronLeft,'التالي'):'<span></span>')
  root.querySelector('.commit').innerHTML=v.p===s.page?btn('finish',icon(Check,18)+'أتممت الصفحة','primary')+ '<small>'+ (s.review?'مراجعة':'وِرد')+' '+num(done)+' / '+num(goal)+'</small>':btn('return','العودة للوِرد','primary')+btn('setpage','ابدأ الوِرد هنا','link')
 }
 function controls(visible=true){
  if(flow()&&visible===root.classList.contains('quiet')){
   const top=viewport.getBoundingClientRect().top
   root.classList.toggle('quiet',!visible)
   viewport.scrollTop+=viewport.getBoundingClientRect().top-top
  }else root.classList.toggle('quiet',!visible)
  clearTimeout(hide)
  if(visible)hide=setTimeout(()=>{if(!modal.open&&!root.querySelector('button:focus-visible'))controls(false)},5200)
 }
 function fit(){
  if(flow()||!root.isConnected)return
  const lines=[...stack.querySelectorAll('.line>div')]
  const sizes=lines.map(l=>{
   const w=l.parentElement.clientWidth
   const spread=(w-1)/l.offsetWidth
   return Math.min(l.closest('.opening')?1.08:1.26,spread)
  })
  lines.forEach((l,i)=>l.style.scale=String(sizes[i])+' 1')
 }
 function refit(){
  if(flow())return
  fit()
 }
 function focus(a,cls){
  root.querySelectorAll('.'+cls).forEach(el=>el.classList.remove(cls))
  const parts=stack.querySelectorAll('[data-v="'+a.index+'"]')
  parts.forEach(el=>el.classList.add(cls))
  if(cls==='resume'){clearTimeout(resumeTimer);resumeTimer=setTimeout(()=>parts.forEach(el=>el.classList.remove(cls)),2300)}
  if(flow()&&parts[0]){
   ready=false
   const target=parts[0].getBoundingClientRect().top-viewport.getBoundingClientRect().top
   if(a.id!==pages[a.p][0].id||cls==='sounding')viewport.scrollTop+=target-40
   requestAnimationFrame(()=>{ready=true})
  }
 }
 function wide(){return !flow()&&s.spread&&innerWidth>=900&&innerWidth>innerHeight}
 function show(a,highlight=false){
  clearTimeout(scrollTimer)
  if(modal.open)modal.close()
  remember(a)
  dbl=wide()
  const p=dbl&&a.p%2===0?a.p-1:a.p
  root.dataset.theme=s.palette
  root.classList.toggle('flow',flow())
  root.classList.toggle('double',dbl)
  root.classList.toggle('still',!s.motion)
  root.style.setProperty('--size',s.size+'px')
  root.style.setProperty('--gap',s.space)
  root.style.setProperty('--pad',s.margin+'%')
  root.style.setProperty('--face',s.face==='quran'?'"Amiri Quran"':'Amiri')
  root.style.setProperty('--light',s.light+'%')
  const previous=flow()&&p>1
  stack.innerHTML=(previous?sheet(p-1,true):'')+sheet(p,flow())+(dbl?sheet(p+1,false):flow()&&p<604?sheet(p+1,true):'')
  ready=false
  viewport.scrollTop=previous?stack.firstChild.offsetHeight:0
  requestAnimationFrame(()=>{ready=true})
  update();fit()
  if(sound.current)focus(sound.current,'sounding')
  else if(highlight)focus(a,'resume')
  if(s.motion&&!flow()&&!matchMedia('(prefers-reduced-motion:reduce)').matches)stack.animate([{opacity:.55,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:170})
 }
 function jump(i){
  sound.stop();show(ayat[i],true);controls()
 }
 function turn(step){
  const p=dbl?Number(stack.firstChild.dataset.sheet)+2*step:v.p+step
  if(p>=1&&p<=604){sound.stop();show(pages[p][0])}
  else controls()
 }
 listen(viewport,'scroll',()=>{
  if(!flow()||!ready)return
  clearTimeout(scrollTimer)
  scrollTimer=setTimeout(()=>{
   if(sound.current||!flow())return
   const area=viewport.getBoundingClientRect()
   const point=area.top+Math.min(70,area.height*.12)
   const current=[...stack.querySelectorAll('[data-v]')].find(el=>el.getBoundingClientRect().bottom>point)
   if(current&&+current.dataset.v!==v.index){remember(ayat[+current.dataset.v]);update()}
   const end=+stack.lastChild.dataset.sheet
   if(end<604&&viewport.scrollHeight-viewport.scrollTop<area.height*1.8)stack.insertAdjacentHTML('beforeend',sheet(end+1,true))
   while(stack.children.length>4&&stack.firstChild.getBoundingClientRect().bottom<area.top-area.height){
    const h=stack.firstChild.offsetHeight
    stack.firstChild.remove();viewport.scrollTop-=h
   }
   while(stack.children.length>5&&stack.lastChild.getBoundingClientRect().top>area.bottom+area.height)stack.lastChild.remove()
   const start=+stack.firstChild.dataset.sheet
   if(viewport.scrollTop<area.height*.4&&start>1){
    stack.insertAdjacentHTML('afterbegin',sheet(start-1,true))
    viewport.scrollTop+=stack.firstChild.offsetHeight
   }
  },90)
 },{passive:true})
 function menu(a){
  controls()
  actions(s,a,save,sound.open,b=>{remember(b);focus(b,'resume');update()})
 }
 listen(viewport,'pointerdown',e=>{
  clearTimeout(hold)
  if(!e.isPrimary||e.button!==0){press=null;return}
  const el=e.target.closest('[data-v]')
  press={x:e.clientX,y:e.clientY}
  if(el)hold=setTimeout(()=>{swallow=Date.now()+700;press=null;menu(ayat[+el.dataset.v])},480)
 })
 listen(viewport,'pointermove',e=>{
  if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>10)clearTimeout(hold)
 })
 listen(viewport,'pointercancel',()=>{clearTimeout(hold);press=null})
 listen(viewport,'contextmenu',e=>e.preventDefault())
 listen(viewport,'pointerup',e=>{
  clearTimeout(hold)
  if(!press)return
  const dx=e.clientX-press.x,dy=e.clientY-press.y
  press=null
  if(Math.hypot(dx,dy)>10)swallow=Date.now()+400
  if(!flow()&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.6&&(!visualViewport||visualViewport.scale===1))turn(Math.sign(dx))
 })
 listen(viewport,'click',e=>{
  if(Date.now()<swallow||modal.open)return
  const x=e.clientX/innerWidth
  if(!flow()&&(x<.11||x>.89))return turn(x<.11?1:-1)
  const part=e.target.closest('[data-v]')
  if(part&&!sound.current){remember(ayat[+part.dataset.v]);update()}
  controls(root.classList.contains('quiet'))
 })
 async function awake(){
  if(!s.awake||document.hidden){wake?.release();return}
  if(!wake||wake.released)try{wake=await navigator.wakeLock.request('screen');if(!root.isConnected||!s.awake)wake.release()}catch{toast('تعذّر إبقاء الشاشة مضاءة')}
 }
 function prefs(){
  const buttons=(k,pairs)=>'<div class="pick">'+pairs.map(([val,label])=>`<button data-pref="${k}" data-value="${val}" aria-pressed="${s[k]===val}" class="${s[k]===val?'active':''}">${label}</button>`).join('')+'</div>'
  popup('خيارات القراءة',`<div id="prefs">${buttons('readerMode',[['page','صفحات المصحف'],['flow','قراءة متصلة']])}
   ${buttons('palette',[['paper','ورقي'],['white','أبيض'],['night','ليلي'],['black','أسود']])}
   ${range('light','السطوع',50,100,s.light)}
   ${flow()?buttons('face',[['quran','أميري قرآن'],['amiri','أميري']])+range('size','حجم الخط',20,46,s.size)+range('space','تباعد السطور',1.85,2.8,s.space,.05)+range('margin','الهوامش',2,14,s.margin):'<small>اسحب يمينًا للتالي ويسارًا للسابق. كبّر بإصبعين، أو اختر القراءة المتصلة لتخصيص الخط.</small>'}
   ${[['spread','صفحتان في الوضع الأفقي الواسع'],['motion','حركة تقليب الصفحات'],['awake','إبقاء الشاشة مضاءة']].filter(([k])=>k!=='awake'||navigator.wakeLock).map(([k,label])=>`<label class="tick"><input name="${k}" type="checkbox" ${s[k]?'checked':''}>${label}</label>`).join('')}
   ${!s.review?btn('mushaf','النسخة الزرقاء وصور الطبعة الأصلية','help'):''}<small>المس وسط الصفحة لإخفاء الأدوات أو إظهارها. اضغط مطوّلًا على آية لحفظها أو سماعها أو قراءة تفسيرها.</small></div>`)
  const box=modal.querySelector('#prefs')
  const apply=()=>{show(v,true);awake();prefs()}
  box.onclick=e=>{
   const b=e.target.closest('[data-pref]')
   if(b){s[b.dataset.pref]=b.dataset.value;apply()}
  }
  box.onchange=e=>{
   const t=e.target
   s[t.name]=t.type==='checkbox'?t.checked:+t.value
   apply()
  }
 }
 listen(root,'click',e=>{
  const action=e.target.closest('button')?.dataset.action
  if(!action||action==='home')return
  e.stopPropagation()
  controls()
  switch(action){
   case 'full':{
    const full=document.fullscreenElement
    ;(full?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('ملء الشاشة غير متاح'))
    break
   }
   case 'next':turn(1);break
   case 'prev':turn(-1);break
   case 'jump':directory(s,v,jump);break
   case 'mark':menu(v);break
   case 'listen':sound.open(v);break
   case 'preferences':prefs();break
   case 'return':jump(pages[s.page][0].index);break
   case 'setpage':s.page=v.p;save();update();toast('تم تحديد بداية الوِرد');break
   case 'finish':{
    if(v.p!==s.page)return
    sound.stop()
    const notice=finish()
    show(pages[s.page][0])
    if(notice)popup(notice,'<p>تقبّل الله منك</p>'+btn('home','العودة ليومي','primary')+btn('close','متابعة','link'))
    break
   }
  }
 })
 listen(document,'keydown',e=>{
  if(modal.open)return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')turn(e.key==='ArrowLeft'?1:-1)
  if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();controls(root.classList.contains('quiet'))}
  if(e.key==='Escape'||e.key==='Tab')controls()
 })
 listen(document,'visibilitychange',awake)
 listen(document,'fullscreenchange',()=>{
  const b=root.querySelector('[data-action=full]')
  if(b)b.innerHTML=icon(document.fullscreenElement?Minimize:Maximize)
 })
 listen(modal,'close',()=>controls())
 listen(window,'resize',()=>{if(wide()!==dbl)show(v,true);else refit()})
 const observer=new ResizeObserver(refit)
 observer.observe(viewport)
 show(v,true);controls();awake()
 document.fonts.ready.then(refit)
 return {update,open(action){
  if(action==='playHere')sound.open(v)
  else directory(s,v,jump,action==='favorites'?3:0)
 },destroy(){
  clearTimeout(resumeTimer);observer.disconnect();signal.abort();clearTimeout(hide);clearTimeout(hold);clearTimeout(scrollTimer);sound.stop();wake?.release()
  if(document.fullscreenElement)document.exitFullscreen()
 }}
}
