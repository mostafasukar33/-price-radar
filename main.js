import '@fontsource-variable/noto-sans-arabic'
import '@fontsource/amiri/arabic-400.css'
import '@fontsource/amiri/arabic-700.css'
import './style.css'
import {House,BookOpen,Sunrise,Sun,Sunset,Moon,MoonStar,ChartNoAxesColumn,Settings,Sparkles,BookMarked,CalendarDays,ArrowLeft,Flower2,Check,CloudSun,ChevronLeft,X,Undo2,Target,Sprout,CloudMoon,NotebookPen,Heart,Bookmark,Plus,Minus,ChevronRight,HandHeart} from 'lucide'
import {pages,chapters,verse,prayers,periods,adhkar,reflections,dayKey,newDay,completed,suggest} from './data.js'

const app=document.querySelector('#app'), modal=document.querySelector('dialog')
const key='rafiq.v1'
let state={days:{},goal:4,page:1,size:28,dark:false}
let warning=false
try{Object.assign(state, JSON.parse(localStorage.getItem(key)))}catch{warning=true}
let today,day,view='home',period=0,pos=0,reader,session=null
function refresh(){
 today=dayKey()
 day=state.days[today]??=newDay()
 reader=state.page
 session=null
}
refresh()
function save(){
 try{localStorage.setItem(key,JSON.stringify(state))}catch{warning=true}
}
const num=n=>n.toLocaleString('ar-EG')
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
const date=()=>new Date().toLocaleDateString('ar-EG-u-ca-islamic-umalqura',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
const title=(i,s,extra='')=>`<div class="row heading"><h2>${icon(i,24)}${s}</h2>${extra}</div>`
function home(){
 const first=pages[state.page][0], done=day.read>=state.goal
 return `<div class="row welcome"><div><h1>السّلام عليكم</h1><div class="date">${icon(CalendarDays,17)}${date()}</div></div>
 ${btn('help',icon(Sparkles,19)+'محتاج دفعة','help')}</div>
 <section class="hero"><div class="heroContent">
 <div class="row"><h2>${icon(BookOpen,24)}وِرد القرآن اليومي</h2>${btn('settings',icon(Target,16)+' تعديل الهدف','goal')}</div>
 <h3>سورة ${first.name}</h3>
 <div class="meta">${icon(Bookmark,17)} الصفحة ${num(state.page)} <span>•</span> الجزء ${num(first.juz)}</div>
 <div class="row progress"><span>${done?'أتممت وِرد اليوم':num(day.read)+' من '+num(state.goal)+' صفحات'}</span><b>${num(Math.min(100,Math.floor(day.read/state.goal*100)))}٪</b></div>
 ${bar(day.read,state.goal)}
 ${btn('read',(done?'اقرأ المزيد':state.page===1&&!day.read?'ابدأ القراءة':'واصل القراءة')+icon(ArrowLeft,20),'primary gold')}
 </div></section>
 <div class="grid"><section class="card">${title(Flower2,'أذكار اليوم',btn('dhikr','كل الأذكار'+icon(ChevronLeft,16),'link'))}
 ${periods.map((p,k)=>{
 const total=adhkar(k).length,n=completed(day,k)
 return btn('start'+k,`<span class="tile ${k?'night':''}">${icon(k?MoonStar:Sunrise,27)}</span>
 <div><strong>أذكار ${p}</strong><div class="sub">${n===total?'اكتملت':num(n)+' من '+num(total)+' أذكار'}</div></div>
 <span class="start">${n===total?'مراجعة':day.counts[k].some(Boolean)?'تابع':'ابدأ'}${icon(ChevronLeft,16)}</span>`,'period')
 }).join('')}</section>
 <section class="card prayers">${title(HandHeart,'صلواتي',`<span class="badge">${num(day.prayers.length)} من ٥</span>`)}
 <div class="prayerlist">${prayers.map((p,i)=>{
 const checked=day.prayers.includes(i)
 return btn('pray'+i,icon([Sunrise,Sun,CloudSun,Sunset,CloudMoon][i],26)+p+'<i>'+(checked?icon(Check,16):'')+'</i>',checked?'checked':'',p+(checked?'، تمّت':'، تسجيل الصلاة'))
 }).join('')}</div></section></div>
 ${reflection()}`
}
function reflection(){
 const [s,a,name,prompt]=reflections[new Date().getDay()]
 return `<section class="card reflection">${title(Sprout,'وقفة تدبّر',btn('note',icon(NotebookPen,18)+(day.note?'خاطرتي':'اكتب خاطرة'),'link'))}
 <div class="arabic">﴿ ${verse(s,a)} ﴾</div><small>سورة ${name} · الآية ${num(a)}</small><p>${prompt}</p></section>`
}
function read(){
 const lines=pages[reader], first=lines[0]
 return `<div class="row pagehead"><h1>المصحف</h1>${btn('jump',icon(BookMarked)+'انتقل إلى','help')}</div>
 <section class="card reader">
 <div class="row"><strong>سورة ${first.name} · الجزء ${num(first.juz)}</strong><div class="row controls">${small('minus',Minus,'تصغير الخط')}${small('plus',Plus,'تكبير الخط')}</div></div>
 <div class="quran arabic" style="font-size:${state.size}px">${lines.map(v=>
 (v.id===1?`<h3>سورة ${v.name}</h3>`+([1,9].includes(v.sura)?'':'<div>'+verse(1,1)+'</div>'):'')+v.text+' <span>﴿'+num(v.id)+'﴾</span> ').join('')}</div>
 <div class="row">${reader>1?small('prev',ChevronRight,'الصفحة السابقة'):'<span></span>'}صفحة ${num(reader)} من ٦٠٤${reader<604?small('next',ChevronLeft,'الصفحة التالية'):'<span></span>'}</div>
 <div class="finish">${reader===state.page?btn('finish',icon(Check)+'أتممت الصفحة'+(reader===604?'':'، تابع'),'primary'):btn('setpage',icon(Bookmark)+'اجعلها بداية وِردي','primary')}${reader!==state.page?btn('read','العودة إلى وِردي','link'):''}
 <small>وِرد اليوم · ${num(day.read)} / ${num(state.goal)}</small></div>
 </section>`
}
function dhikr(){
 const list=adhkar(period),[limit,phrase,source]=list[pos], count=day.counts[period][pos]||0
 return `<div class="pagehead row"><h1>الأذكار</h1>${small('home',X,'العودة لليوم')}</div>
 <div class="tabs">${periods.map((p,k)=>btn('start'+k,icon(k?MoonStar:Sunrise)+'أذكار '+p,k===period?'active':'')).join('')}</div>
 <section class="card counter"><div class="row">${pos?small('back',ChevronRight,'الذكر السابق'):'<span></span>'}الذكر ${num(pos+1)} من ${num(list.length)}${pos<list.length-1?small('forward',ChevronLeft,'الذكر التالي'):'<span></span>'}</div>
 <div class="arabic" style="font-size:${state.size}px">${phrase}</div><small>${source}</small>
 ${btn(count===limit?'advance':'count',`<strong>${count===limit?icon(Check,32):num(count)+' / '+num(limit)}</strong>${count===limit?completed(day,period)===list.length?'تمّ':'التالي':'اضغط للعدّ'}`,'disk')}
 ${count?btn('undo',icon(Undo2,17)+'تراجع','link'):''}
 ${bar(completed(day,period),list.length)}
 <small>أتممت ${num(completed(day,period))} من ${num(list.length)} أذكار</small></section>`
}
function history(){
 const days=Array.from({length:7},(_,i)=>{const t=new Date();t.setDate(t.getDate()-i);return t})
 return `<div class="pagehead"><h1>رحلتي</h1>آخر سبعة أيام</div>
 <section class="card history"><div><b>اليوم</b><b>صفحات</b><b>الصباح</b><b>المساء</b><b>الصلاة</b></div>
 ${days.map(t=>{const d=state.days[dayKey(t)]??newDay()
 return `<div><b>${t.toLocaleDateString('ar-EG',{weekday:'long'})}</b><span>${num(d.read)}</span><span>${num(completed(d,0))}/٧</span><span>${num(completed(d,1))}/٧</span><span>${num(d.prayers.length)}/٥</span></div>`}).join('')}</section>
 <section class="card notes">${title(NotebookPen,'خواطري',btn('note','خاطرة اليوم','link'))}
 ${Object.entries(state.days).reverse().filter(([,d])=>d.note).map(([date,d])=>'<article><small>'+date+'</small><p>'+escapeText(d.note)+'</p></article>').join('')||'هنا هتلاقي خواطر التدبّر اللي كتبتها.'}</section>`
}
function escapeText(text){const el=document.createElement('div');el.textContent=text;return el.innerHTML}
function render(){
 document.documentElement.classList.toggle('dark',state.dark)
 app.innerHTML=header()+'<main class="wrap">'+(warning?'<p>التخزين غير متاح. تقدّمك مش هيتحفظ بعد الإغلاق.</p>':'')+({home,read,dhikr,history}[view]())+'</main>'
}
function popup(name,body){
 modal.innerHTML='<div class="row heading"><h2>'+name+'</h2>'+small('close',X,'إغلاق')+'</div>'+body
 if(!modal.open)modal.showModal()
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
 const {action,learned}=suggest(state.days,day,state.goal,new Date().getHours())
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
 popup('دقيقة هدوء','<p>سيب اللي في إيدك وخد نفس هادي. استغفر ربنا، واختار حاجة مفيدة تعملها بعد الدقيقة دي.</p><h1 id="clock">٦٠</h1>'+btn('start'+currentPeriod(),'ابدأ بذكر واحد','primary'))
 clearInterval(timer)
 timer=setInterval(()=>{
 const t=Math.ceil((end-Date.now())/1000),el=document.querySelector('#clock')
 if(!el||t<=0)clearInterval(timer)
 if(el)el.textContent=t>0?num(t):'خد خطوتك دلوقتي'
 },250)
}
const currentPeriod=()=>new Date().getHours()>=15||new Date().getHours()<3?1:0
function rollover(){
 if(dayKey()===today)return false
 refresh();modal.close();view='home';render();return true
}
setInterval(rollover,15000)
document.addEventListener('visibilitychange',rollover)
window.addEventListener('storage',e=>{if(e.key===key&&e.newValue){state=JSON.parse(e.newValue);refresh();render()}})
document.addEventListener('click',event=>{
 const action=event.target.closest('button')?.dataset.action
 if(!action||rollover())return
 const k=Number(action.at(-1))
 let scroll=false,notice=''
 switch(action){
 case 'close':modal.close();return
 case 'settings':return popup('الإعدادات',`<form id="settings"><label>هدف الوِرد اليومي بالصفحات<input name="goal" type="number" required min="1" max="604" value="${state.goal}"></label><button class="primary">حفظ الهدف</button></form><p>تقدّمك وخواطرك على المتصفح ده بس. اليوم بيتغيّر عند منتصف الليل حسب جهازك.</p><small>نص المصحف من موسوعة القرآن الكريم عبر <a href="https://github.com/risan/quran-json">Quran JSON</a> بترخيص <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. تقسيم الصفحات وفق مصحف حفص باستخدام Quran Meta. الأذكار مختارات ومصدر كل ذكر تحته.</small>`)
 case 'note':return popup('خاطرة اليوم',`<p>${reflections[new Date().getDay()][3]}</p><form id="note"><textarea name="note" rows="5" maxlength="3000" aria-label="خاطرتك">${escapeText(day.note||'')}</textarea><button class="primary">حفظ الخاطرة</button></form>`)
 case 'jump':return popup('انتقل إلى',`<form id="jump"><label>السورة<select>${chapters.map(({name,page},i)=>`<option value="${page}" ${pages[reader][0].sura===i+1?'selected':''}>${name}</option>`).join('')}</select></label><label>رقم الصفحة<input name="page" type="number" required min="1" max="604" value="${reader}"></label><button class="primary">عرض الصفحة</button></form>`)
 case 'help':return help()
 case 'pause':return pause()
 case 'dark':state.dark=!state.dark;break
 case 'read':reader=state.page;view='read';scroll=true;break
 case 'home':case 'history':view=action;scroll=true;break
 case 'reflect':view='home';break
 case 'dhikr':start(currentPeriod());scroll=true;break
 case 'start0':case 'start1':start(k);scroll=true;break
 case 'back':pos--;break
 case 'forward':pos++;break
 case 'undo':day.counts[period][pos]--;break
 case 'count':
 day.counts[period][pos]=(day.counts[period][pos]||0)+1;record(period)
 if(completed(day,period)===adhkar(period).length)notice='أتممت أذكار '+periods[period]
 break
 case 'advance':
 if(completed(day,period)===adhkar(period).length)view='home'
 else start(period)
 scroll=true;break
 case 'plus':case 'minus':state.size=Math.min(46,Math.max(20,state.size+(action==='plus'?2:-2)));break
 case 'prev':reader--;scroll=true;break
 case 'next':reader++;scroll=true;break
 case 'setpage':state.page=reader;scroll=true;break
 case 'finish':
 day.read++;record(2)
 if(reader===604)notice='أتممت آخر صفحة من المصحف'
 else if(day.read===state.goal)notice='أتممت وِرد اليوم'
 reader=state.page=reader%604+1;scroll=true;break
 default:if(action.startsWith('pray'))day.prayers=day.prayers.includes(k)?day.prayers.filter(i=>i!==k):[...day.prayers,k]
 }
 modal.close();save();render()
 if(scroll)window.scrollTo(0,0)
 if(action==='reflect')document.querySelector('.reflection').scrollIntoView()
 if(notice)popup(notice,'<p>تقبّل الله منك</p>'+btn('home','العودة ليومي','primary')+btn('close','متابعة','link'))
})
document.addEventListener('change',e=>{if(e.target.matches('#jump select'))e.target.form.elements.page.value=e.target.value})
document.addEventListener('submit',e=>{
 e.preventDefault()
 if(rollover())return
 const data=new FormData(e.target)
 if(e.target.id==='settings')state.goal=+data.get('goal')
 if(e.target.id==='note')day.note=data.get('note').trim()
 if(e.target.id==='jump'){reader=+data.get('page');window.scrollTo(0,0)}
 save();modal.close();render()
})
render()
