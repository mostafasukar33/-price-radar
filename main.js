import {reader as mountReader} from './reader.js'
import {load,persist,parse,key} from './storage.js'
import {plan,ayat,switchTrack} from './book.js'
import {settings as plans} from './settings.js'
let active
import {showPrint} from './madina.js'
import '@fontsource-variable/alexandria'
import '@fontsource/amiri-quran/arabic-400.css'
import '@fontsource/amiri/arabic-400.css'
import '@fontsource/amiri/arabic-700.css'
import './style.css'
import {bindTurns} from './turn.js'
import {List,Headphones,House,BookOpen,Sunrise,Sun,Sunset,Moon,MoonStar,ChartNoAxesColumn,Settings,Sparkles,BookMarked,CalendarDays,ArrowLeft,Flower2,Check,CloudSun,ChevronLeft,X,Undo2,Target,Sprout,CloudMoon,NotebookPen,Heart,Bookmark,Plus,Minus,ChevronRight,HandHeart,MapPin,Bell,BellRing,Play,Pause,Download,Upload,Share,Type,Clock,Maximize,Minimize,ChevronDown,ArrowRight} from 'lucide'
import {pages,chapters,verse,periods,adhkar,reflections,dayKey,newDay,completed,suggest,pace} from './data.js'
import {prayers,times,nearest,cities,methods,distance} from './prayer.js'
import {styles,byPage,pageFont,validStyle,lines,fit} from './mushaf.js'

const app=document.querySelector('#app'), modal=document.querySelector('dialog')
const defaults={days:{},goal:4,page:1,size:30,dark:false,mushaf:'madina',loc:null,method:'auto',push:{on:false,pray:true,dhikr:true},speed:1,digits:'ar'}
const loaded=await load()
let state={...defaults,...loaded.state,push:{...defaults.push,...loaded.state.push}}
let warning=loaded.warning
if(state.mushaf!==validStyle(state.mushaf)){state.mushaf='madina';save()}
let today,day,view='home',period=0,pos=0,reader,session=null,lastFinish=null
const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone
let tz=zone()
const nav=globalThis.navigator, ios=/iPhone|iPad|iPod/.test(nav.userAgent)||nav.platform==='MacIntel'&&nav.maxTouchPoints>1
const standalone=matchMedia('(display-mode: standalone)').matches||nav.standalone===true
const web=location.protocol==='https:'||location.hostname==='127.0.0.1'||location.hostname==='localhost'
// مواعيد يوم معيّن في مكانك. من غير مكان مفيش مواعيد
const at=(d,offset=0)=>{const x=new Date(d);x.setDate(x.getDate()+offset);return state.loc?times([x.getFullYear(),x.getMonth()+1,x.getDate()],state.loc,state.method,tz).list:null}
// يوم العبادة بيبدأ من الفجر: أذكار المساء والعشا بعد نص الليل بيتحسبوا على اليوم اللي فات
function logical(now=new Date()){
 const fajr=at(now)?.[0], start=fajr>0?fajr:new Date(now).setHours(4,0,0,0), d=new Date(now)
 if(now<start)d.setDate(d.getDate()-1)
 return d
}
// أذكار الصباح من الفجر للعصر، والمساء من العصر للفجر
function currentPeriod(now=new Date()){
 const t=at(now)
 return t?(now>=t[0]&&now<t[2]?0:1):(now.getHours()>=15||now.getHours()<4?1:0)
}
function nextPrayer(now=new Date()){
 if(!state.loc)return null
 for(const o of [0,1]){const i=at(now,o).findIndex(t=>t>now);if(i>=0)return {i,t:at(now,o)[i]}}
}
function refresh(){
 today=dayKey(logical())
 day=state.days[today]??=newDay()
 reader=state.page
 session=lastFinish=null
}
refresh()
function save(){
 persist(state,()=>{warning=true;toast('تعذّر حفظ التقدم، صدّر نسخة من بياناتك')})
}
function finish(){
 rollover()
 const {goal,done}=plan(state,logical())
 if(state.review)day.review=(day.review||0)+1
 else day.read++
 record(2)
 const last=state.page===604
 state.page=state.page%604+1
 if(last)state.deadline=''
 return last?'أتممت آخر صفحة من المصحف':done+1===goal?'أتممت وِرد اليوم':''
}
const num=n=>n.toLocaleString('ar-EG-u-nu-latn')
const icon=(i,size=21)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${i.map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')}</svg>`
const btn=(action,content,cls='',label='')=>`<button data-action="${action}" class="${cls}" ${label?'aria-label="'+label+'" title="'+label+'"':''}>${content}</button>`
const small=(action,i,label)=>btn(action,icon(i,20),'small',label)
const bar=(n,t)=>`<div class="bar"><i style="width:${Math.min(100,n/t*100)}%"></i></div>`
const navs=[['home','يومي',House],['read','المصحف',BookOpen],['dhikr','الأذكار',Flower2],['history','رحلتي',ChartNoAxesColumn]]
const header=()=>`<header><div class="wrap row">
${btn('home','<img src="./mark.svg" alt="">رفيق','logo')}
<nav>${navs.map(([id,name,i])=>btn(id,icon(i)+name,view===id?'active':'')).join('')}</nav>
<div class="row controls">${small('dark',state.dark?Sun:Moon,'تبديل المظهر')}${small('settings',Settings,'الإعدادات')}</div>
</div></header>`
const date=()=>new Date().toLocaleDateString('ar-EG-u-ca-islamic-umalqura-nu-latn',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
const clock=t=>t.toLocaleTimeString('ar-EG-u-nu-latn',{hour:'numeric',minute:'2-digit'})
const left=t=>{const m=Math.max(1,Math.ceil((t-Date.now())/60000)),h=Math.floor(m/60);return 'باقي '+(h?num(h)+' س'+(m%60?' و':''):'')+(m%60||!h?num(m%60)+' د':'')}
const friday=(i,t)=>i===1&&(t??logical()).getDay()===5?'الجمعة':prayers[i]
const title=(i,s,extra='')=>`<div class="row heading"><h2>${icon(i,24)}${s}</h2>${extra}</div>`
function home(){
 const first=ayat[state.last],{done:n,goal,end,left:remaining}=plan(state,logical()),done=n>=goal
 const portion=i=>Math.floor(goal/5)+(i<goal%5?1:0)
 const t=at(logical()), next=nextPrayer(), now=currentPeriod()
 return `<div class="row welcome"><div><h1>السّلام عليكم</h1><div class="date">${icon(CalendarDays,17)}${date()}</div></div>
 ${btn('help',icon(Sparkles,19)+'محتاج دفعة','help')}</div>
 <section class="hero"><div class="heroContent">
 <div class="row"><h2>${icon(BookOpen,24)}${state.review?'وِرد المراجعة':'وِرد القرآن اليومي'}</h2>${btn('plans',icon(Target,16)+' خطتي','goal')}</div>
 <h3>سورة ${first.name}</h3>
 <div class="meta">${icon(Bookmark,17)} الآية ${num(first.id)} <span>•</span> ص ${num(first.p)} <span>•</span> الجزء ${num(first.juz)}</div>
 <div class="row progress"><span>${done?'أتممت وِرد اليوم':num(n)+' من '+num(goal)+' صفحات'}</span><b>${num(Math.min(100,Math.floor(n/goal*100)))}٪</b></div>
 ${bar(n,goal)}
 ${btn('read',(done?'اقرأ المزيد':state.last===1&&!n?'ابدأ القراءة':'واصل القراءة')+icon(ArrowLeft,20),'primary gold')}
 </div></section>
 <section class="route card"><div class="row"><div><strong>${state.review?'ختمة المراجعة':'ختمة القراءة'}</strong> · <bdi>${num(605-remaining)} / 604</bdi></div>${btn('track',state.review?'القراءة':'المراجعة', 'link')}</div>
 ${bar(605-remaining,604)}
 <div class="row"><small>الختم المتوقع · ${new Date(end+'T12:00:00').toLocaleDateString('ar-EG',{day:'numeric',month:'long'})}</small>
 ${first.p!==state.page?btn('return','وِردي · ص '+num(state.page),'link'):btn('plans','تنظيم الوِرد','link')}</div>
 ${state.divide?'<div class="distribution">'+prayers.map((name,i)=>'<small>'+name+' · '+num(portion(i))+'</small>').join('')+'</div>':''}</section>
 <section class="shortcuts" aria-label="أدوات المصحف">
 ${btn('index',icon(List)+'الفهرس')}${btn('favorites',icon(Bookmark)+'علاماتي')}${btn('playHere',icon(Headphones)+'استماع')}
 </section>
 ${install()}${next?`<button data-action="prayer" class="next">${icon(Clock,24)}<div><strong>${friday(next.i,next.t)} ${clock(next.t)}</strong><span>${left(next.t)}</span></div><em>${icon(MapPin,15)}${escapeText(state.loc.name)}</em></button>`:`<section class="card locate"><strong>${icon(MapPin,22)}مواعيد الصلاة في مكانك</strong><p>المواعيد والأذكار هتتظبط لوحدها على مكانك.</p>${btn('locate','استخدم موقعي','primary')}${btn('prayer','اختار مدينتك','link')}</section>`}
 <div class="grid"><section class="card">${title(Flower2,'أذكار اليوم',btn('dhikr','كل الأذكار'+icon(ChevronLeft,16),'link'))}
 ${[now,1-now].map(k=>{
 const p=periods[k]
 const total=adhkar(k).length,n=completed(day,k)
 return btn('start'+k,`<span class="tile ${k?'night':''}">${icon(k?MoonStar:Sunrise,27)}</span>
 <div><strong>أذكار ${p}</strong>${k===now&&n<total?'<b class="now">وقتها دلوقتي</b>':''}<div class="sub">${n===total?'اكتملت':num(n)+' من '+num(total)+' أذكار'}</div></div>
 <span class="start">${n===total?'مراجعة':day.counts[k].some(Boolean)?'تابع':'ابدأ'}${icon(ChevronLeft,16)}</span>`,'period')
 }).join('')}</section>
 <section class="card prayers">${title(HandHeart,t&&next.i===0&&+next.t!==+t[0]&&dayKey(logical())!==dayKey()?'صلوات '+logical().toLocaleDateString('ar-EG-u-nu-latn',{weekday:'long'}):'صلواتي',`<span class="badge">${num(day.prayers.length)} من 5</span>`)}
 <div class="prayerlist">${prayers.map((p,i)=>{
 const checked=day.prayers.includes(i),active=!!t&&+next.t===+t[i]
 return btn('pray'+i,icon([Sunrise,Sun,CloudSun,Sunset,CloudMoon][i],26)+friday(i)+(t?'<small>'+clock(t[i])+'</small>':'')+'<i>'+(checked?icon(Check,16):'')+'</i>',(checked?'checked':'')+(active?' soon':''),p+(checked?'، تمّت':'، تسجيل الصلاة'))
 }).join('')}</div></section></div>
 ${reflection()}`
}
function reflection(){
 const [s,a,name,prompt]=reflections[logical().getDay()]
 return `<section class="card reflection">${title(Sprout,'وقفة تدبّر',btn('note',icon(NotebookPen,18)+(day.note?'خاطرتي':'اكتب خاطرة'),'link'))}
 <div class="arabic">﴿ ${verse(s,a)} ﴾</div><small>سورة ${name} · الآية ${num(a)}</small><p>${prompt}</p></section>`
}
const heading=name=>`<h3 class="surah"><b>سورة ${name}</b></h3>`
const basmala=()=>`<div class="basmala">${verse(1,1)}</div>`
const marker=n=>`<bdi class="ayah${n>=100?' wide':''}" dir="ltr">${num(n)}</bdi>`
function flow(page){
 return pages[page].map(v=>
  (v.id===1?heading(v.name)+([1,9].includes(v.sura)?'':basmala()):'')+
  v.text+'&nbsp;'+marker(v.id)+' ').join('')
}
// أرقام النسخة الأصلية (١٢٣) جوه خط الصفحة نفسه، ورموز كل صفحة متتالية من أولها
const FIRST=0xfc41
const ordinals=['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر','الحادي عشر','الثاني عشر','الثالث عشر','الرابع عشر','الخامس عشر','السادس عشر','السابع عشر','الثامن عشر','التاسع عشر','العشرون',
 ...['الحادي','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع'].map(n=>n+' والعشرون'),'الثلاثون']
function exact(page,font){
 let index=0,code=FIRST
 return lines(page).map(line=>{
  if(line.startsWith('S'))return heading(chapters[Number(line.slice(1))-1].name)
  if(line==='B')return `<div class="basmala print1">${[0,1,2,3].map(i=>'<i>'+String.fromCodePoint(FIRST+i)+'</i>').join('')}</div>`
  const words=[...line].map(c=>{
   const glyph=String.fromCodePoint(code++)
   if(c!=='*')return '<i>'+c+'</i>'
   const {id}=pages[page][index++]
   return state.digits==='ar'?'<i class="end">'+glyph+'</i>':marker(id)
  }).join('')
  return `<div class="ql"><span style="font-family:${font}">${words}</span></div>`
 }).join('')
}
function barTop(){
 const first=pages[reader][0]
 return `<div class="row">
 ${small('home',ArrowRight,'العودة إلى يومي')}
 ${btn('jump',`<span>سورة ${first.name}</span>${icon(ChevronDown,16)}<small>الجزء ${first.juz} · صفحة ${reader}</small>`,'jump','انتقل إلى سورة أو صفحة')}
 <div class="controls">${small('dark',state.dark?Sun:Moon,'تبديل المظهر')}${small('mushaf',Type,'شكل المصحف')}${document.fullscreenEnabled?small('focus',document.fullscreenElement?Minimize:Maximize,'تبديل ملء الشاشة'):''}</div>
 </div>`
}
function barBottom(){
 return `<div class="row">
 <button class="turn" data-action="prev" aria-label="الصفحة السابقة" ${reader===1?'disabled':''}>${icon(ChevronRight,23)}</button>
 <div class="reading">
 ${btn('jump','صفحة '+reader+' من 604 '+icon(ChevronDown,15),'jumpPage')}
 <div><small>وِرد اليوم <bdi dir="ltr">${day.read} / ${state.goal}</bdi></small>
 ${lastFinish?btn('unfinish',icon(Undo2,14)+'تراجع','link','تراجع عن احتساب صفحة '+lastFinish):''}</div>
 </div>
 ${btn('next',icon(ChevronLeft,23),'turn',reader===604?'نهاية المصحف':'الصفحة التالية')}
 </div>`
}
function read(){
 return `<section class="reader" aria-label="المصحف">
 <div class="booktop">${barTop()}</div>
 <div class="book" aria-label="المس وسط الصفحة لإظهار الأدوات، أو اسحب إلى اليمين للتقدّم" tabindex="0"></div>
 <div class="bookbottom">${barBottom()}</div>
 </section>`
}
let readerObserver,turns,hideTimer
function toolsVisible(show){
 const root=document.querySelector('.reader')
 if(!root)return
 clearTimeout(hideTimer)
 root.classList.toggle('tools',show)
 if(show)hideTimer=setTimeout(()=>{
  if(modal.open||root.matches(':has(button:focus-visible)'))return
  toolsVisible(false)
 },4800)
}
function formatTools(){
 document.querySelector('.booktop').innerHTML=barTop()
 document.querySelector('.bookbottom').innerHTML=barBottom()
}
function mountSheet(sheet,page){
 const verses=pages[page], label=verses.at(-1).name
 sheet.className='paper '+state.mushaf
 sheet.dataset.page=page
 sheet.innerHTML=`<div class="folio"><span>الجزء ${ordinals[verses[0].juz-1]}</span><span>سورة ${label}</span></div>
 <div class="pagearea" aria-label="نص الصفحة"><div class="pageText quran amiri" style="font-size:${state.size}px">${flow(page)}</div></div>
 <div class="pagenum"><span>${state.mushaf==='madina'&&state.digits==='ar'?page.toLocaleString('ar-EG'):page}</span></div>`
}
async function loadSheet(sheet,page,style){
 const box=sheet.querySelector('.pageText')
 if(style==='scan')return showPrint(sheet,page)
 if(style==='amiri')return
 try{
  const [font]=await Promise.all([pageFont(style,page),byPage(style)?pageFont(style,1):null])
  if(!box.isConnected||box.parentElement.scrollTop>0)return
  if(!byPage(style)){box.className='pageText quran large';return}
  const accessible=box.innerHTML
  box.className='pageText mushaf'
  box.innerHTML=exact(page,font)
  for(const row of box.children)row.setAttribute('aria-hidden','true')
  const text=document.createElement('div')
  text.className='accessible'
  text.innerHTML=accessible
  box.append(text)
  fit(box)
  document.fonts.ready.then(()=>{if(box.isConnected)fit(box)})
 }catch{
  // The local rendering stays readable even if the page font is unavailable.
  sheet.dataset.fallback='true'
 }
}
function arrange(){
 const book=document.querySelector('.book')
 for(const sheet of book.querySelectorAll('.paper')){
  if(Math.abs(+sheet.dataset.page-reader)>1){
   readerObserver.unobserve(sheet.querySelector('.pagearea'))
   sheet.remove()
  }
 }
 for(const step of [0,1,-1]){
  const page=reader+step
  if(page<1||page>604)continue
  let sheet=book.querySelector('[data-page="'+page+'"]')
  const fresh=!sheet
  if(fresh){
   sheet=document.createElement('div')
   mountSheet(sheet,page)
   book.append(sheet)
   readerObserver.observe(sheet.querySelector('.pagearea'))
  }
  sheet.dataset.step=step
  if(fresh)loadSheet(sheet,page,state.mushaf)
  sheet.inert=step!==0
  sheet.setAttribute('aria-hidden',String(step!==0))
  const box=sheet.querySelector('.pageText')
  if(step===0)box.id='page'
  else box.removeAttribute('id')
  if(step!==0)box.parentElement.scrollTop=0
 }
}
function credit(page){
 day.counted??=[]
 if(day.counted.includes(page))return
 day.counted.push(page)
 day.read++
 lastFinish=page
 record(2)
}
function drawPage(){
 readerObserver=new ResizeObserver(entries=>{
  for(const {target} of entries){
   const box=target.querySelector('.mushaf')
   if(box?.isConnected)fit(box)
  }
 })
 arrange()
 turns=bindTurns(document.querySelector('.book'),{
  commit(step){
   if(step===1)credit(reader)
   reader+=step
   state.last=pages[reader][0].index
   state.page=reader
   save()
   toolsVisible(false)
  },
  controls(action){
   if(action==='arrived'){arrange();formatTools();return}
   toolsVisible(action==='show'||(action==='toggle'&&!document.querySelector('.reader.tools')))
  },
  end(){
   credit(604);save();formatTools()
   popup('آخر صفحة من المصحف','<p>مكانك محفوظ في صفحة 604.</p>'+btn('restart','ابدأ من الفاتحة','primary')+btn('home','العودة ليومي','link'))
  }
 })
}
document.addEventListener('fullscreenchange',()=>{
 if(view==='read'&&!active)formatTools()
})
function dhikr(){
 const list=adhkar(period),[limit,phrase,source]=list[pos], count=day.counts[period][pos]||0
 return `<div class="pagehead row"><h1>الأذكار</h1>${small('home',X,'العودة لليوم')}</div>
 <div class="tabs">${periods.map((p,k)=>btn('start'+k,icon(k?MoonStar:Sunrise)+'أذكار '+p,k===period?'active':'')).join('')}</div>
 <section class="card counter"><div class="row">${pos?small('back',ChevronRight,'الذكر السابق'):'<span></span>'}الذكر ${num(pos+1)} من ${num(list.length)}${pos<list.length-1?small('forward',ChevronLeft,'الذكر التالي'):'<span></span>'}</div>
 <div class="arabic" style="font-size:${state.size}px">${phrase}</div><small>${source}</small>
 ${btn(count===limit?'advance':'count',`<strong>${count===limit?icon(Check,32):'<bdi dir="ltr">'+num(count)+' / '+num(limit)+'</bdi>'}</strong>${count===limit?completed(day,period)===list.length?'تمّ':'التالي':'اضغط للعدّ'}`,'disk')}
 ${btn('auto',icon(running?Pause:Play,18)+(running?'وقّف العدّ':'عدّ تلقائي'),'help')}
 <div class="speeds">${['هادي','عادي','سريع'].map((n,i)=>btn('speed'+i,n,state.speed===i?'active':'')).join('')}</div>
 ${count?btn('undo',icon(Undo2,17)+'تراجع','link'):''}
 ${bar(completed(day,period),list.length)}
 <small>أتممت ${num(completed(day,period))} من ${num(list.length)} أذكار</small></section>`
}
function history(){
 const days=Array.from({length:7},(_,i)=>{const t=logical();t.setDate(t.getDate()-i);return t})
 return `<div class="pagehead"><h1>رحلتي</h1>آخر سبعة أيام</div>
 <section class="card history"><div><b>اليوم</b><b>صفحات</b><b>الصباح</b><b>المساء</b><b>الصلاة</b></div>
 ${days.map(t=>{const d=state.days[dayKey(t)]??newDay()
 return `<div><b>${t.toLocaleDateString('ar-EG-u-nu-latn',{weekday:'long'})}</b><span>${num(d.read+(d.review||0))}</span><span dir="ltr">${num(completed(d,0))}/7</span><span dir="ltr">${num(completed(d,1))}/7</span><span dir="ltr">${num(d.prayers.length)}/5</span></div>`}).join('')}</section>
 <section class="card notes">${title(NotebookPen,'خواطري',btn('note','خاطرة اليوم','link'))}
 ${Object.entries(state.days).reverse().filter(([,d])=>d.note).map(([date,d])=>'<article><small>'+date+'</small><p>'+escapeText(d.note)+'</p></article>').join('')||'هنا هتلاقي خواطر التدبّر اللي كتبتها.'}</section>`
}
function escapeText(text){const el=document.createElement('div');el.textContent=text;return el.innerHTML}
function render(){
 active?.destroy()
 active=null
 readerObserver?.disconnect()
 turns?.dispose()
 clearTimeout(hideTimer)
 if(view!=='read'&&document.fullscreenElement)document.exitFullscreen().catch(()=>{})
 state.mushaf=validStyle(state.mushaf)
 document.querySelector('meta[name=theme-color]').content=view==='read'?(state.dark?'#0e222b':'#e4f5fd'):state.dark?'#172c29':'#ffffff'
 document.documentElement.dataset.view=view
 document.documentElement.classList.toggle('dark',state.dark)
 if(view==='read'&&!state.classic){
  document.documentElement.dataset.view='interactive'
  active=mountReader(app,state,save,finish,logical)
  return
 }
 app.innerHTML=(view==='read'?'':header())+'<main class="wrap">'+(warning?'<p>التخزين غير متاح. تقدّمك مش هيتحفظ بعد الإغلاق.</p>':'')+({home,read,dhikr,history}[view]())+'</main>'
 if(view==='read')drawPage()
}
function popup(name,body){
 modal.innerHTML='<div class="row heading"><h2>'+name+'</h2>'+small('close',X,'إغلاق')+'</div>'+body
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function start(k){
 period=k
 pos=Math.max(0,adhkar(k).findIndex(([limit],i)=>day.counts[k][i]!==limit))
 view='dhikr'
}
function record(action){
 if(session!==action){
 day.events.push({action,time:new Date().getHours()})
 session=action
 }
}
function help(){
 const {action,learned}=suggest(state.days,{...day,read:plan(state,logical()).done},plan(state,logical()).goal,new Date().getHours(),currentPeriod())
 const options=['اذكر الله مع أذكار الصباح','اذكر الله مع أذكار المساء','اقرأ صفحة من وِردك','خد دقيقة للتدبّر']
 popup('محتاج دفعة؟',`<p>${learned?'بناءً على اختياراتك في الوقت ده من اليوم':'خطوة مناسبة لوقتك وتقدّمك النهارده'}</p>
 ${btn(['start0','start1','read','reflect'][action],icon(Sparkles)+options[action],'primary')}
 <hr><p>لو حاسس إنك هترجع لعادة عايز تسيبها، ابعد عن السبب وغيّر مكانك. خلّينا ناخد دقيقة سوا.</p>
 ${btn('pause',icon(Heart)+'محتاج أقاوم دلوقتي','help')}`)
}
let timer
modal.addEventListener('close',()=>clearInterval(timer))
function pause(){
 const end=Date.now()+60000
 popup('دقيقة هدوء','<p>سيب اللي في إيدك وخد نفس هادي. استغفر ربنا، واختار حاجة مفيدة تعملها بعد الدقيقة دي.</p><h1 id="clock">60</h1>'+btn('start'+currentPeriod(),'ابدأ بذكر واحد','primary'))
 clearInterval(timer)
 timer=setInterval(()=>{
 const t=Math.ceil((end-Date.now())/1000),el=document.querySelector('#clock')
 if(!el||t<=0)clearInterval(timer)
 if(el)el.textContent=t>0?num(t):'خد خطوتك دلوقتي'
 },250)
}
function rollover(){
 if(dayKey(logical())===today)return false
 stopAuto()
 // لو بيقرا في المصحف وقت دخول الفجر: اليوم يتغيّر وهو مكانه في نفس الصفحة
 const reading=view==='read',page=reader
 refresh();if(active){active.update();return false}
 modal.close()
 if(reading)reader=page
 else view='home'
 render();return true
}
setInterval(()=>{if(!rollover()&&view==='home'&&!modal.open)render()},30000)
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)return stopAuto()
 tz=zone()
 if(!rollover()&&view==='home'&&!modal.open)render()
 autoLocate()
})
window.addEventListener('storage',e=>{
 if(e.key!==key||!e.newValue)return
 try{
  const next=parse(e.newValue)
  if(active&&next.review===state.review&&!next.classic){
   next.last=state.last;Object.assign(state,next);refresh();active.update()
  }else{state={...defaults,...next};refresh();render()}
 }catch{warning=true}
})

function toast(text){
 document.querySelector('.toast')?.remove()
 const el=document.createElement('div');el.className='toast';el.role='status';el.textContent=text
 ;(modal.open?modal:document.body).append(el)
 setTimeout(()=>el.remove(),4500)
}
// ---------- المكان ----------
function setLoc(lat,lon,name,auto){
 state.loc={lat:Math.round(lat*100)/100,lon:Math.round(lon*100)/100,name:name??nearest(lat,lon),auto}
 save();today=null
 rollover()
 quietSync()
}
const position=()=>new Promise((ok,no)=>nav.geolocation?nav.geolocation.getCurrentPosition(p=>ok(p.coords),no,{timeout:15000,maximumAge:300000}):no({code:2}))
async function locate(){
 toast('بنحدّد مكانك…')
 try{
 const {latitude,longitude}=await position()
 setLoc(latitude,longitude,null,true)
 modal.close();toast('تمام. المواعيد على '+state.loc.name)
 }catch(e){
 prayerPopup(e.code===1?'المتصفح مش مسموحله يعرف مكانك. اسمحله من إعدادات الموبايل، أو اختار مدينتك هنا.':'معرفناش نحدّد مكانك دلوقتي. اختار مدينتك هنا.')
 }
}
// كل ما تفتح رفيق: لو سمحت بالمكان قبل كده بيتأكد لوحده، ولو اتنقلت المواعيد بتتغيّر معاك
async function autoLocate(){
 if(state.loc&&!state.loc.auto)return
 try{
 if((await nav.permissions.query({name:'geolocation'})).state!=='granted')return
 const {latitude:lat,longitude:lon}=await position()
 if(state.loc&&distance(state.loc,{lat,lon})<3)return
 setLoc(lat,lon,null,true);toast('المواعيد اتظبطت على '+state.loc.name)
 }catch{}
}
function prayerPopup(problem=''){
 const t=at(logical())
 popup('مواعيد الصلاة',`${problem?'<p class="problem">'+problem+'</p>':''}
 ${t?`<p>${icon(MapPin,16)} ${escapeText(state.loc.name)}</p><div class="times">${t.map((x,i)=>`<div><span>${friday(i)}</span><b>${clock(x)}</b></div>`).join('')}</div>`:''}
 ${btn('locate',icon(MapPin)+(state.loc?'حدّث موقعي':'استخدم موقعي'),'primary')}
 <hr><form id="place"><label>أو اختار مدينتك<select name="city"><option value="">—</option>${cities.map(([n],i)=>`<option value="${i}" ${state.loc?.name===n&&!state.loc.auto?'selected':''}>${n}</option>`).join('')}</select></label>
 <label>طريقة الحساب<select name="method"><option value="auto">أوتوماتيك على حسب بلدك</option>${Object.entries(methods).map(([k,n])=>`<option value="${k}" ${state.method===k?'selected':''}>${n}</option>`).join('')}</select></label><button class="help">حفظ</button></form>
 <small>المواعيد محسوبة، وممكن تفرق دقيقة أو اتنين عن أذان المسجد اللي جنبك.</small>`)
}
// ---------- شكل المصحف ----------
function mushafPopup(){
 const choices=styles.map(([id,name,about],i)=>
  btn('style'+i,`<div><strong>${name}</strong><small>${about}</small></div>${state.classic&&state.mushaf===id?icon(Check):''}`,'choice '+(state.classic&&state.mushaf===id?'chosen':''))).join('')
 const sizing=!state.classic||state.mushaf==='scan'?'':byPage(state.mushaf)?`<div class="row sizecontrol"><span>أرقام الآيات</span><div class="tabs digits">${btn('digits0','١٢٣',state.digits==='ar'?'active':'')}${btn('digits1','123',state.digits==='ar'?'':'active')}</div></div>`:`<div class="row sizecontrol">${small('minus',Minus,'تصغير الخط')}<span>حجم الخط · ${num(state.size)}</span>${small('plus',Plus,'تكبير الخط')}</div>`
 popup('شكل المصحف',btn('interactive',icon(BookOpen)+'القارئ التفاعلي · الفهرس والتلاوة','primary')+choices+sizing+'<p>المس منتصف الصفحة لإظهار الأدوات أو إخفائها، واسحب لليمين للصفحة التالية. مكانك بيتحفظ تلقائيًا.</p><p>صور النسخة المطبوعة من <a href="https://archive.org/details/UAZRAQMADINAHLARGHAFS" target="_blank" rel="noopener noreferrer">مصحف المدينة الأزرق</a> وبتتحمّل أثناء القراءة. لو الصورة أو الخط مش متاحين، النص هيفتح بالخط الأميري.</p>')
}
// ---------- الإشعارات ----------
const canPush=()=>web&&'serviceWorker' in nav&&'PushManager' in window&&'Notification' in window
const u8=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
const post=async(path,body)=>(await fetch('/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})).json()
const subscription=async()=>(await nav.serviceWorker.ready).pushManager.getSubscription()
async function sync(force){
 if(!state.push.on||!state.loc||!canPush())return null
 const sub=await subscription()
 if(!sub||Notification.permission!=='granted'){state.push.on=false;save();return null}
 const body={sub:sub.toJSON(),...state.loc,tz,method:state.method,pray:state.push.pray,dhikr:state.push.dhikr}
 const mark=JSON.stringify(body)+dayKey()
 if(!force&&state.push.sent===mark)return null
 const r=await post('register',body)
 if(r.ok){state.push.sent=mark;state.push.timer=r.timer;save()}
 return r
}
const quietSync=()=>sync().catch(()=>{})
async function pushOn(){
 if(ios&&!standalone)return installSteps()
 if(!canPush())return toast('المتصفح ده مش بيدعم الإشعارات')
 if(!state.loc)return prayerPopup('حدّد مكانك الأول علشان نعرف مواعيدك.')
 // لازم يتطلب على طول بعد اللمسة، ده شرط الآيفون
 if(await Notification.requestPermission()!=='granted')return toast('الإشعارات مقفولة. افتحها من إعدادات الموبايل، من اسم رفيق.')
 try{
 const {vapid}=await (await fetch('/api/config')).json(), reg=await nav.serviceWorker.ready
 await reg.pushManager.getSubscription()??await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:u8(vapid)})
 state.push.on=true
 const r=await sync(true)
 if(!r?.ok)throw Error(r?.error)
 pushPopup();pushTest()
 }catch(e){state.push.on=false;save();toast('محصلش تفعيل. جرّب تاني كمان شوية.')}
}
async function pushTest(){
 const sub=await subscription().catch(()=>null)
 const r=sub&&await post('test',{endpoint:sub.endpoint}).catch(()=>null)
 toast(r?.ok?'بعتنالك إشعار تجربة دلوقتي':'إشعار التجربة مخرجش. اقفل الإشعارات وافتحها تاني.')
}
async function pushOff(){
 state.push.on=false;state.push.sent=null;save()
 try{const sub=await subscription();if(sub){await post('off',{endpoint:sub.endpoint});await sub.unsubscribe()}}catch{}
 pushPopup()
}
function pushPopup(){
 const p=state.push
 popup('الإشعارات',p.on?`<p>${p.timer?'شغالة. هيوصلك تنبيه في كل ميعاد، حتى ورفيق مقفول.':'الموبايل ده اتسجّل، بس الإرسال في المواعيد لسه متفتحش من السيرفر.'}</p>
 <form id="push"><label class="check"><input type="checkbox" name="pray" ${p.pray?'checked':''}>الصلوات الخمس في وقتها</label><label class="check"><input type="checkbox" name="dhikr" ${p.dhikr?'checked':''}>أذكار الصباح والمساء</label><button class="primary">حفظ</button></form>
 ${btn('pushtest',icon(BellRing)+'ابعت إشعار تجربة','help')}${btn('pushoff','وقّف الإشعارات','link')}
 <small>المواعيد بتتبعت على آخر مكان فتحت فيه رفيق. لو سافرت افتحه مرة هناك.</small>`:
 `<p>تنبيه مع كل صلاة، وتذكير بأذكار الصباح والمساء، على مواعيد مكانك.</p>${btn('pushon',icon(Bell)+'فعّل الإشعارات','primary')}
 <small>علشان نبعتلك في الميعاد، مكانك التقريبي بس (في حدود كيلو) بيتحفظ على السيرفر. وردك وخواطرك بتفضل على موبايلك.</small>`)
}
const install=()=>!standalone&&web&&ios&&!state.noInstall?`<section class="card locate"><strong>${icon(Share,22)}ثبّت رفيق على الآيفون الأول</strong><p>الإشعارات على الآيفون بتشتغل من الأيقونة بس، وسجلك بيتحفظ جوّاها.</p>${btn('install','إزاي أثبّته؟','primary')}${btn('noinstall','مش دلوقتي','link')}</section>`:''
function installSteps(){
 popup('ثبّته على الآيفون',`<ol><li>افتح اللينك ده في Safari.</li><li>دوس زرار المشاركة ${icon(Share,18)}.</li><li>انزل واختار «إضافة إلى الشاشة الرئيسية» وبعدها «إضافة».</li><li>افتح رفيق من الأيقونة الجديدة، وفعّل الإشعارات من الإعدادات.</li></ol><small>محتاج iOS 16.4 أو أحدث.</small>`)
}
// ---------- النسخة الاحتياطية ----------
async function backup(){
 const {push,loc,method,noInstall,...rest}=state, name='rafiq-'+dayKey()+'.json'
 const file=new File([JSON.stringify({app:'rafiq',v:1,state:rest})],name,{type:'application/json'})
 try{if(nav.canShare?.({files:[file]})){await nav.share({files:[file]});return}}catch(e){if(e.name==='AbortError')return}
 const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
async function restore(file){
 try{
  const next=parse(await file.text())
  const {loc,method,push,noInstall}=state
  state={...defaults,...next,loc,method,push,noInstall,resume:false}
  refresh();save();modal.close();render();toast('رجّعنا سجلك · '+num(Object.keys(state.days).length)+' يوم')
 }catch{toast('الملف ده مش نسخة من رفيق، ومغيّرناش حاجة.')}
}
// ---------- العدّ ----------
let running=null,lock=null
function stopAuto(){
 clearTimeout(running);running=null
 lock?.then(l=>l?.release()).catch(()=>{});lock=null
}
const allDone=()=>completed(day,period)===adhkar(period).length
function schedule(){
 const [limit,phrase]=adhkar(period)[pos]
 running=setTimeout(()=>{
 if(rollover())return
 if((day.counts[period][pos]||0)<limit)count()
 if(!running)return
 if(day.counts[period][pos]===limit)start(period)
 schedule();render()
 },pace(phrase)*[1500,1000,650][state.speed])
}
function startAuto(){
 if(allDone())return toast('أتممتها النهارده، ربنا يتقبّل')
 if(day.counts[period][pos]===adhkar(period)[pos][0])start(period)
 lock=nav.wakeLock?.request('screen').catch(()=>null)??null
 schedule()
}
function count(){
 const limit=adhkar(period)[pos][0], n=day.counts[period][pos]=Math.min(limit,(day.counts[period][pos]||0)+1)
 record(period);save()
 if(n<limit)return
 if(allDone()){stopAuto();render();return finished('أتممت أذكار '+periods[period])}
 // خلّص الذكر: بينقل على اللي بعده لوحده
 if(!running){const p=pos,k=period;setTimeout(()=>{if(view==='dhikr'&&pos===p&&period===k&&!running&&day.counts[k][p]===limit){start(k);render()}},700)}
}
const finished=name=>popup(name,'<p>تقبّل الله منك</p>'+btn('home','العودة ليومي','primary')+btn('close','متابعة','link'))
// ---------- التنقل ----------
function updateResume(){
 if(!!state.resume!==(view==='read')){
  state.resume=view==='read'
  save()
 }
}
function go(v){
 if(v!==view)window.history.pushState({view:v},'')
 view=v
 updateResume()
}
const historyWasReader=state.resume&&window.history.state?.view==='read'
if(!historyWasReader)window.history.replaceState({view:'home'},'')
window.addEventListener('popstate',e=>{
 stopAuto()
 if(modal.open){modal.close();return window.history.pushState({view},'')}
 view=e.state?.view??'home'
 updateResume()
 if(view==='read')reader=state.page
 render();window.scrollTo(0,0)
})
function open(hash){
 const k=hash.match(/^#dhikr([01])$/)?.[1]
 modal.close();stopAuto()
 if(k!==undefined){go('dhikr');start(+k)}else go('home')
 render();window.scrollTo(0,0)
}
nav.serviceWorker?.addEventListener('message',e=>{if(typeof e.data?.go==='string')open(e.data.go)})
document.addEventListener('click',event=>{
 const action=event.target.closest('button')?.dataset.action
 if(!action||rollover())return
 const k=Number(action.at(-1))
 let scroll=false
 if(!['auto','count','plus','minus','dark'].includes(action)&&!action.startsWith('speed'))stopAuto()
 switch(action){
 case 'focus':
  toolsVisible(false)
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  else document.documentElement.requestFullscreen?.().catch(()=>{})
  return
 case 'close':modal.close();return
 case 'index':case 'favorites':case 'playHere':
 state.classic=false
 go('read');save();modal.close();render();active.open(action);return
 case 'plans':return plans(state,next=>{
  const {loc,method,push,noInstall}=state
  state={...defaults,...next,loc,method,push,noInstall,resume:false}
  refresh();save();modal.close();render();toast('تمت الاستعادة')
 },logical())
 case 'track':switchTrack(state);state.classic=false;break
 case 'return':state.last=pages[state.page][0].index;go('read');scroll=true;break
 case 'interactive':state.classic=false;break
 case 'settings':return popup('الإعدادات',`<form id="settings"><label>هدف الوِرد اليومي بالصفحات<input name="goal" type="number" inputmode="numeric" required min="1" max="604" value="${state.goal}"></label><button class="primary">حفظ هدف ثابت</button></form><hr>
 ${btn('plans',icon(Target)+'الختمات والمزامنة','help')}${btn('prayer',icon(MapPin)+'مواعيد الصلاة والمكان','help')}${btn('push',icon(Bell)+'الإشعارات','help')}${btn('mushaf',icon(Type)+'شكل المصحف','help')}${btn('backups',icon(Download)+'نسخة احتياطية','help')}
 <p>تقدّمك وخواطرك على المتصفح ده بس. اليوم بيتغيّر مع الفجر${state.loc?'':' (الساعة 4 لحد ما تحدّد مكانك)'}.</p><small>نص المصحف من موسوعة القرآن الكريم عبر <a href="https://github.com/risan/quran-json">Quran JSON</a> بترخيص <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. صفحات وخطوط مصحف المدينة من مجمع الملك فهد عبر <a href="https://quran.foundation">Quran Foundation</a>. الأذكار مختارات ومصدر كل ذكر تحته.</small>`)
 case 'note':return popup('خاطرة اليوم',`<p>${reflections[logical().getDay()][3]}</p><form id="note"><textarea name="note" rows="5" maxlength="3000" aria-label="خاطرتك">${escapeText(day.note||'')}</textarea><button class="primary">حفظ الخاطرة</button></form>`)
 case 'jump':return popup('انتقل إلى',`<form id="jump"><label>السورة<select>${chapters.map(({name,page},i)=>`<option value="${page}" ${pages[reader][0].sura===i+1?'selected':''}>${name}</option>`).join('')}</select></label><label>رقم الصفحة<input name="page" type="number" inputmode="numeric" required min="1" max="604" value="${reader}"></label><button class="primary">عرض الصفحة</button></form>`)
 case 'help':return help()
 case 'pause':return pause()
 case 'prayer':return prayerPopup()
 case 'locate':return void locate()
 case 'mushaf':return void mushafPopup()
 case 'push':return pushPopup()
 case 'pushon':return void pushOn()
 case 'pushoff':return void pushOff()
 case 'pushtest':return void pushTest()
 case 'install':return installSteps()
 case 'noinstall':state.noInstall=true;break
 case 'backups':return popup('نسخة احتياطية',`<p>ملف فيه وردك وأذكارك وصلواتك وخواطرك. احفظه عندك، ورجّعه لو غيّرت الموبايل.</p>${btn('backup',icon(Download)+'احفظ نسخة','primary')}<label class="help file">${icon(Upload)}رجّع نسخة قديمة<input type="file" id="restore" accept=".json,application/json"></label><small>الرجوع بيحط سجل الملف مكان السجل الموجود دلوقتي.</small>`)
 case 'backup':return void backup()
 case 'dark':state.dark=!state.dark;break
 case 'read':reader=state.page;go('read');scroll=true;break
 case 'home':case 'history':go(action);scroll=true;break
 case 'reflect':go('home');break
 case 'dhikr':go('dhikr');start(currentPeriod());scroll=true;break
 case 'start0':case 'start1':go('dhikr');start(k);scroll=true;break
 case 'back':pos--;break
 case 'forward':pos++;break
 case 'undo':day.counts[period][pos]--;break
 case 'count':count();if(modal.open)return;break
 case 'auto':running?stopAuto():startAuto();break
 case 'speed0':case 'speed1':case 'speed2':state.speed=k;if(running){clearTimeout(running);schedule()}break
 case 'advance':
 if(allDone())go('home')
 else start(period)
 scroll=true;break
 case 'plus':case 'minus':state.size=Math.min(46,Math.max(20,state.size+(action==='plus'?2:-2)));save();render();return mushafPopup()
 case 'digits0':case 'digits1':state.digits=k?'en':'ar';save();render();return mushafPopup()
 case 'prev':return turns.turn(-1)
 case 'next':return turns.turn(1)
 case 'restart':state.last=state.page=reader=1;break
 case 'unfinish':
 if(lastFinish){
  day.counted=day.counted.filter(page=>page!==lastFinish)
  day.read=Math.max(0,day.read-1)
  lastFinish=null
  save();formatTools();toolsVisible(true)
 }
 return
 default:
 if(action.startsWith('style')){
  if(state.review)switchTrack(state)
  state.classic=true
  reader=state.page
  state.last=pages[state.page][0].index
  state.mushaf=styles[k][0]
  if(['large','amiri'].includes(state.mushaf)){save();render();return mushafPopup()}
 }
 if(action.startsWith('pray'))day.prayers=day.prayers.includes(k)?day.prayers.filter(i=>i!==k):[...day.prayers,k]
 }
 modal.close();save();render()
 if(scroll)window.scrollTo(0,0)
 if(action==='reflect')document.querySelector('.reflection').scrollIntoView()

})
document.addEventListener('change',e=>{
 if(e.target.matches('#jump select'))e.target.form.elements.page.value=e.target.value
 if(e.target.id==='restore'&&e.target.files[0])restore(e.target.files[0])
})
document.addEventListener('submit',e=>{
 e.preventDefault()
 if(rollover())return
 const data=new FormData(e.target)
 if(e.target.id==='settings'){state.goal=+data.get('goal');state.deadline=''}
 if(e.target.id==='plans'){state.goal=+data.get('goal');state.deadline=data.get('deadline');state.divide=data.has('divide')}
 if(e.target.id==='note')day.note=data.get('note').trim()
 if(e.target.id==='jump'){state.page=reader=+data.get('page');state.last=pages[reader][0].index;window.scrollTo(0,0)}
 if(e.target.id==='push'){state.push.pray=data.has('pray');state.push.dhikr=data.has('dhikr');quietSync()}
 modal.close()
 if(e.target.id==='place'){
 state.method=data.get('method')
 const c=data.get('city')&&cities[data.get('city')]
 if(c)return setLoc(c[1],c[2],c[0],false)
 today=null;save();if(rollover())return void quietSync()
 }
 save();render()
})
if(/^#(home|dhikr[01])$/.test(location.hash)){
 const h=location.hash
 window.history.replaceState({view:'home'},'',location.pathname)
 open(h)
}else{
 if(state.resume){
  if(historyWasReader)view='read'
  else go('read')
 }
 render()
}
autoLocate()
quietSync()
