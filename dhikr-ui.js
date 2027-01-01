import {adhkar,completed,periods,label,personal,tasbihat,beadTotal} from './adhkar.js'
import {icon,btn,small,escapeText as esc,popup,modal} from './ui.js'
import {normalize} from './book.js'
import {prayers} from './prayer.js'
import {Sunrise,MoonStar,Bed,Sun,HandHeart,Leaf,BookHeart,UserRound,Search,List,Heart,Copy,Expand,Shrink,RotateCcw,Plus,Trash2,ChevronRight,ChevronLeft,Play,Pause,Check,Undo2,Minus,BookOpen,LayoutGrid,Settings2,ArrowLeft} from 'lucide'

const names=[Sunrise,MoonStar,Bed,Sun,HandHeart,Leaf,BookHeart,UserRound]
const isPrayer=k=>k>=4&&k<=8
const groups=(k,d)=>[0,1,2,3,isPrayer(k)?k:4+(d.prayers.at(-1)??0),9,10,personal]
export function collections(s,d,k){
 return `<div class="collections">
 ${groups(k,d).map((p,i)=>{
 const n=adhkar(p,s.custom).length,done=completed(d,p,s.custom)
 return btn('start'+p,icon(names[i],20)+(isPrayer(p)?'بعد الصلاة':label(p))+`<small dir="ltr">${n?done+' / '+n:icon(Plus,16)}</small>`,p===k?'active':'')
 }).join('')}
 ${btn('savedDhikr',icon(Heart,19)+'المفضلة<small>'+s.stars.length+'</small>')}
 </div>`
}
export function library(s,d,k){
 popup('مكتبة الأذكار',`<div class="row toolsRow">${btn('findDhikr',icon(Search,17)+'بحث','help')}${btn('addDhikr',icon(Plus,17)+'أضف ذكرًا','help')}</div>${collections(s,d,k)}`)
}
export function finder(s,d,k,mode){
 const all=mode!=='index',saved=mode==='saved'
 const entries=[]
 periods.forEach((_,p)=>{
  if(!all&&k!==p)return
  adhkar(p,s.custom).forEach(([limit,text,ref,title],i)=>{
   if(saved&&!s.stars.includes(p+'-'+i))return
   const count=d.counts[p][i]||0
   entries.push({search:normalize([label(p),title,text,ref].join(' ')),html:btn('pick:'+p+':'+i,
    `<span>${esc(title)}<small>${all?label(p)+' · ':''}${esc(text.slice(0,65))}</small></span><bdi dir="ltr">${count===limit?icon(Check,19):count+' / '+limit}</bdi>`,'result')})
  })
 })
 popup(saved?'المفضلة':all?'بحث في الأذكار':label(k),`<input id="dhikrSearch" type="search" placeholder="ابحث بالاسم أو بكلمات من الذكر" aria-label="البحث في الأذكار"><div id="results"></div>`)
 const field=modal.querySelector('input')
 field.oninput=()=>{
  const words=normalize(field.value).split(' ')
  modal.querySelector('#results').innerHTML=entries.filter(e=>words.every(w=>e.search.includes(w))).map(e=>e.html).join('')||
   '<p>'+(saved&&!entries.length?'اضغط على القلب بجوار الذكر لحفظه هنا.':'لا توجد نتائج. جرّب كلمات أخرى.')+'</p>'
 }
 field.oninput()
 if(mode==='search')field.focus()
}
export const addPersonal=()=>popup('أضف ذكرًا',`<form id="addPersonal"><label>نص الذكر<textarea name="text" required maxlength="1500" rows="4"></textarea></label><label>عدد المرّات<input required type="number" min="1" max="9999" name="limit" value="1" inputmode="numeric"></label><small>هيظهر في «أذكاري» بعلامة ذكر شخصي.</small><button class="primary">حفظ في أذكاري</button></form>`)
const sizeButton=(up,size)=>`<button data-action="${up?'bigger':'smaller'}" aria-label="${up?'تكبير':'تصغير'} خط الذكر" ${size===(up?46:22)?'disabled':''}>${icon(up?Plus:Minus,16)}</button>`
function passage(k,i,text){
 const quran=k===10||k<2&&i<3||k===2&&i>=1&&i<=3
 if(!quran)return esc(text)
 return text.split('\n\n').map((surah,section)=>surah.split(' ۝ ').map((ayah,j,verses)=>{
  const mark=verses.length>1?'&nbsp;<span class="ayahNumber">'+(j+(k===2&&i===2?285:1))+'</span>':''
  if(!mark)return esc(ayah)
  const end=ayah.lastIndexOf(' ')+1
  return esc(ayah.slice(0,end))+'<span class="verseEnd">'+esc(ayah.slice(end))+mark+'</span>'
 }).join(((k<2&&i===0)||(k===2&&i===3&&section===0))?'<br>':' ')).join('<br><br>')
}
export function readerPanel(s,d,k,i,running,focus){
 const list=adhkar(k,s.custom),done=completed(d,k,s.custom)
 const [limit,text,ref,title]=list[i],count=d.counts[k][i]||0,star=s.stars.includes(k+'-'+i),ready=count===limit
 return `<div class="zikr ${focus?'focused':''}">
 <div class="pagehead row"><h1>الأذكار</h1><div class="row">${small('findDhikr',Search,'بحث في الأذكار')}${small('savedDhikr',Heart,'الأذكار المفضلة')}${btn('addDhikr',icon(Plus,18)+'أضف ذكرًا','help')}</div></div>
 <div class="zikr-layout">
 <aside class="card"><h2>${icon(LayoutGrid,20)}مكتبة الأذكار</h2>${collections(s,d,k)}</aside>
 <div class="zikr-main">
 <div class="tabs">${[0,1].map((p,j)=>btn('start'+p,icon(names[j],17)+periods[p],k===p?'active':'')).join('')}
 ${btn('library',icon(LayoutGrid,17)+'المكتبة',k>1?'active':'')}</div>
 <section class="card counter">
 <div class="row counter-head">
 ${btn('dhikrIndex',icon(List,18)+label(k),'indexBtn','فهرس '+label(k))}
 <div class="row toolsRow"><div class="fontSizer">${sizeButton(false,s.dhikrSize)}<span>ع</span>${sizeButton(true,s.dhikrSize)}</div>
 ${small('concentrate',focus?Shrink:Expand,focus?'إنهاء التركيز':'قراءة مركّزة')}</div>
 </div>
 ${isPrayer(k)?'<div class="choosePrayer">'+prayers.map((p,j)=>btn('start'+(j+4),p,k===j+4?'active':'')).join('')+'</div>':''}
 <div class="steps">${list.map(([n],j)=>btn('pick:'+k+':'+j,'<i style="width:'+100*(d.counts[k][j]||0)/n+'%"></i>',j===i?'here':'','الذكر '+(j+1))).join('')}</div>
 <div class="row position">
 <button data-action="back" aria-label="الذكر السابق" ${i?'':'disabled'}>${icon(ChevronRight)}</button>
 <div>الذكر ${i+1} من ${list.length} ${k===personal?'':' · <strong>'+esc(title)+'</strong>'}</div>
 <button data-action="forward" aria-label="الذكر التالي" ${i+1<list.length?'':'disabled'}>${icon(ChevronLeft)}</button></div>
 <div class="passage"><div class="arabic" style="font-size:${s.dhikrSize}px">${passage(k,i,text)}</div></div>
 <div class="attribution">
 <button data-action="star" aria-label="حفظ في المفضلة" aria-pressed="${star}">${icon(Heart,19)}</button><small>${esc(ref)}</small>${small('copyDhikr',Copy,'نسخ الذكر')}${k===personal?small('deleteDhikr',Trash2,'حذف الذكر'):''}</div>
 <div class="countDock">
 <div class="row countActions">
 <button data-action="undo" ${count?'':'disabled'}>${icon(Undo2,20)}تراجع</button>
 ${btn(ready?'advance':'count',`<span>${ready?icon(Check):icon(Plus)}${ready?done===list.length?'تمّ':'التالي':'اضغط للعدّ'}</span><strong aria-live="polite" dir="ltr">${count} / ${limit}</strong>`,'disk')}
 ${btn('auto',icon(running?Pause:Play,19)+(running?'إيقاف':'تلقائي'),running?'active':'','عدّ تلقائي')}
 </div>
 ${running?`<div class="speeds" aria-label="سرعة العدّ التلقائي">${['هادي','عادي','سريع'].map((n,i)=>btn('speed'+i,n,s.speed===i?'active':'')).join('')}</div>`:''}
 </div>
 </section></div></div></div>`
}
export function tasbihPanel(s,d){
 const i=s.beadIndex,goal=s.beadGoal,n=d.beads[i]-d.bases[i],done=goal&&n>=goal
 return `<div class="beadPage">
 <div class="row pagehead"><h1>السبحة الإلكترونية</h1>${small('beadSettings',Settings2,'تخصيص السبحة')}</div>
 <section class="card beadPanel">
 <button data-action="beadSettings" class="arabic">${tasbihat[i]}${icon(Settings2)}</button>
 <div class="beadGoals">${[33,100,0].map(t=>btn('goal:'+t,t||'مفتوح',goal===t?'active':'')).join('')}${btn('beadSettings',![33,100,0].includes(goal)?goal:'تخصيص',![33,100,0].includes(goal)?'active':'')}</div>
 <div class="dial" style="--progress:${goal?Math.min(100,100*n/goal):n%100}%">
 ${btn(done?'newRound':'bead',`<strong aria-live="polite">${n}</strong><span>${goal?'من '+goal:'عدّ مفتوح'}</span><b>${done?icon(Check)+'جولة جديدة':icon(Plus)+'اضغط للتسبيح'}</b>`)}
 </div>
 <div class="row beadTools"><button data-action="beadUndo" ${n?'':'disabled'}>${icon(Undo2,18)}تراجع</button>
 <button data-action="resetBead" ${n?'':'disabled'}>${icon(RotateCcw,17)}تصفير الجولة</button></div>
 <div class="beadFoot">إجمالي اليوم <strong>${beadTotal(d)}</strong></div></section>
 ${btn('library',icon(BookOpen,18)+'مكتبة الأذكار'+icon(ArrowLeft,17),'link')}
 </div>`
}
export const beadSettings=(s,d)=>popup('تخصيص السبحة',`<form id="beadForm"><label>الذكر<select name="beadIndex">${tasbihat.map((t,i)=>`<option value="${i}" ${i===s.beadIndex?'selected':''}>${t} · ${d.beads[i]}</option>`).join('')}</select></label>
 <label>هدف الجولة<input type="number" name="beadGoal" inputmode="numeric" min="0" max="9999" required value="${s.beadGoal}"></label>
 <small>اختر صفرًا للعدّ المفتوح. لكل ذكر عدّاد مستقل، والهدف اختيار شخصي.</small>
 <button class="primary">حفظ</button></form>`)
