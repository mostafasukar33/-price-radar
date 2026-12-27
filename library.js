import {BookOpen,Bookmark,NotebookPen,Copy,Share2,Headphones,Check,Trash2} from 'lucide'
import {ayat,normalize,byKey,ref,num} from './book.js'
import {chapters,pages} from './data.js'
import {popup,modal,icon,escapeText,toast} from './ui.js'
export const rubLabel=r=>'الحزب '+num(Math.ceil(r/4))+' · '+['البداية','الربع','النصف','ثلاثة أرباع'][(r-1)%4]
const list=ayat.slice(1)
const suras=list.filter(v=>v.id===1)
const quarters=list.filter(v=>v.rub>0)
const juz=quarters.filter(v=>v.rub%8===1)
const item=(v,label,sub='')=>`<button class="entry" data-go="${v.index}"><span>${label}${sub?'<small>'+escapeText(sub)+'</small>':''}</span><small>ص ${num(v.p)}</small></button>`
export function directory(s,v,go,initial=0){
 popup('فهرس المصحف',`<div class="directory">
 <input id="query" type="search" placeholder="اسم السورة، كلمات من آية، أو ٢:٢٥٥" aria-label="بحث في المصحف">
 <div class="segments">${['السور','الأجزاء','الأحزاب','علاماتي','الأخيرة'].map((name,i)=>`<button data-tab="${i}">${name}</button>`).join('')}</div>
 <div class="results"></div>
 <form id="jump"><label>صفحة<input name="page" type="number" required min="1" max="604" value="${v.p}"></label><button class="primary">انتقل</button></form></div>`)
 const box=modal.querySelector('.directory'), q=box.querySelector('#query'), results=box.querySelector('.results')
 let tab=initial
 function update(){
  const term=normalize(q.value)
  box.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',!term&&+b.dataset.tab===tab))
  const entries=term?byKey.has(term)?[byKey.get(term)]:[
   ...suras.filter(a=>normalize(a.name).includes(term)),
   ...list.filter(a=>a.search.includes(term))
  ]:[suras,juz,quarters,[...new Set([...s.marks,...Object.keys(s.notes).map(Number)])].map(i=>ayat[i]),s.recent.map(i=>ayat[i])][tab]
  let count=0
  results.innerHTML=''
  function more(){
   results.querySelector('.more')?.remove()
   results.insertAdjacentHTML('beforeend',entries.slice(count,count+120).map(a=>{
    if(!term&&tab===0)return item(a,num(a.sura)+'　'+a.name,(chapters[a.sura-1].type==='meccan'?'مكّيّة':'مدنيّة')+' · '+num(chapters[a.sura-1].total)+' آية')
    if(!term&&tab===1)return item(a,'الجزء '+num(a.juz),ref(a))
    if(!term&&tab===2)return item(a,rubLabel(a.rub),ref(a))
    return item(a,ref(a),!term&&s.notes[a.index]||a.text)
   }).join('')||'<p>لا توجد نتائج هنا</p>')
   count+=120
   if(count<entries.length)results.insertAdjacentHTML('beforeend','<button class="more link">عرض المزيد</button>')
  }
  more()
  results.scrollTop=0
  results.onclick=e=>{if(e.target.closest('.more'))more()}
 }
 box.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.go)go(+b.dataset.go)
  if(b.dataset.tab){tab=+b.dataset.tab;q.value='';update()}
 }
 q.oninput=update
 box.querySelector('form').onsubmit=e=>{
  e.preventDefault();e.stopPropagation()
  go(pages[+new FormData(e.target).get('page')][0].index)
 }
 update()
}
async function tafsir(v){
 popup('التفسير الميسّر · '+ref(v),'<article class="explanation">جارٍ تحميل التفسير من Quran.com…</article>')
 const el=modal.querySelector('article')
 try{
  const res=await fetch('https://api.quran.com/api/v4/tafsirs/16/by_ayah/'+v.key,{signal:AbortSignal.timeout(12000)})
  const {tafsir:t}=await res.json()
  if(!res.ok||t.resource_id!==16||!t.verses?.[v.key]||!t.text)throw Error()
  el.textContent=t.text.replace(/<[^>]*>/g,' ')
 }catch{el.textContent='تعذّر تحميل التفسير. تأكّد من اتصالك ثم حاول مرة أخرى.'}
}
export function actions(s,v,save,play,mark){
 const marked=s.marks.includes(v.index)
 const items=[[Bookmark,'وقفت هنا'],[marked?Trash2:Bookmark,marked?'إزالة من المفضلة':'إضافة للمفضلة'],[Headphones,'استماع وتكرار'],[BookOpen,'التفسير الميسّر'],[NotebookPen,'خاطرة'],[Copy,'نسخ'],[Share2,'مشاركة']]
 popup('سورة '+ref(v),`<p class="excerpt">${v.text}</p><div class="options">${items.map(([i,label],k)=>`<button data-option="${k}">${icon(i)}${label}</button>`).join('')}</div>`)
 modal.querySelector('.options').onclick=async e=>{
  const b=e.target.closest('button')
  if(!b)return
  const text='﴿ '+v.text+' ﴾ ['+v.name+': '+num(v.id)+']'
  switch(+b.dataset.option){
   case 0:mark(v);modal.close();toast('حُفظ موضع القراءة');break
   case 1:
    s.marks=marked?s.marks.filter(i=>i!==v.index):[v.index,...s.marks]
    save();modal.close();toast(marked?'أُزيلت العلامة':'أُضيفت للمفضلة');break
   case 2:play(v);break
   case 3:tafsir(v);break
   case 4:
    popup('خاطرة · '+ref(v),`<form><textarea maxlength="3000" aria-label="خاطرتي" rows="5">${escapeText(s.notes[v.index]||'')}</textarea><button class="primary">${icon(Check)}حفظ</button></form>`)
    modal.querySelector('form').onsubmit=ev=>{
     ev.preventDefault();ev.stopPropagation()
     const value=ev.target.querySelector('textarea').value.trim()
     if(value)s.notes[v.index]=value
     else delete s.notes[v.index]
     save();modal.close()
    }
    break
   default:
    try{
     if(+b.dataset.option===6&&navigator.share)await navigator.share({text})
     else{await navigator.clipboard.writeText(text);toast('نُسخت الآية')}
     modal.close()
    }catch(error){if(error.name!=='AbortError')popup('انسخ النص لمشاركته','<textarea readonly rows="6">'+escapeText(text)+'</textarea>')}
  }
 }
}
