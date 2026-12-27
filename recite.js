import {Pause,Play,X,Download,Settings2} from 'lucide'
import {ayat,ref,num} from './book.js'
import {chapters} from './data.js'
import {icon,small,modal,popup,toast} from './ui.js'
import {store} from './storage.js'
const voices=[['مشاري العفاسي','Alafasy_128kbps'],['محمود خليل الحصري','Husary_128kbps']]
const pad=n=>String(n).padStart(3,'0')
const url=(v,voice)=>'https://everyayah.com/data/'+voices[voice][1]+'/'+pad(v.sura)+pad(v.id)+'.mp3'
let downloading=false
async function cacheChapter(v,voice,status,remove){
 if(downloading)return
 downloading=true
 const n=chapters[v.sura-1].total
 try{
  for(let id=1;id<=n;id++){
   if(!status.isConnected||!modal.open)return
   status.textContent=(remove?'حذف ':'تحميل ')+num(id)+' / '+num(n)
   const src=url({...v,id},voice)
   if(remove)await store(src,null)
   else if(!await store(src)){
    const res=await fetch(src,{signal:AbortSignal.timeout(40000)})
    if(!res.ok||!res.headers.get('content-type')?.startsWith('audio/'))throw Error()
    await store(src,await res.blob())
   }
  }
  status.textContent=remove?'حُذفت النسخة المحلية':'السورة متاحة دون اتصال'
 }catch{status.textContent='تعذّر الإكمال. راجع الاتصال والمساحة، ثم عاود المحاولة لاستكمال التحميل.'}
 finally{downloading=false}
}
export function player(s,save,follow){
 const audio=new Audio()
 const strip=document.querySelector('.player')
 let now,first,last,remaining,timer,file,seq=0
 function paint(){
  strip.hidden=!now
  strip.closest('.interactive-reader')?.classList.toggle('playing',!!now)
  if(now)strip.innerHTML=small('toggle',audio.paused?Play:Pause,audio.paused?'تشغيل':'إيقاف مؤقت')+'<button data-action="tune">'+ref(now)+icon(Settings2,17)+'</button>'+small('stop',X,'إنهاء التلاوة')
 }
 function stop(){
  ++seq;clearTimeout(timer);audio.pause()
  now=null;paint()
  audio.removeAttribute('src');audio.load()
  if(file)URL.revokeObjectURL(file)
  document.querySelectorAll('.sounding').forEach(el=>el.classList.remove('sounding'))
 }
 function error(){
  if(now){stop();toast('تعذّر تشغيل التلاوة. تحقق من الاتصال أو حمّل السورة أولًا.')}
 }
 async function start(v){
  const id=++seq
  now=v;follow(v);paint()
  const src=url(v,s.voice)
  const cached=await store(src).catch(()=>null)
  if(seq!==id)return
  if(file)URL.revokeObjectURL(file)
  audio.src=cached?(file=URL.createObjectURL(cached)):src
  audio.play().catch(()=>{if(id===seq)error()})
 }
 audio.onended=()=>{
  if(!now)return
  if(now.index<last)start(ayat[now.index+1])
  else if(--remaining>0)start(first)
  else stop()
 }
 audio.onplay=audio.onpause=paint
 audio.onerror=error
 strip.onclick=e=>{
  const action=e.target.closest('button')?.dataset.action
  e.stopPropagation()
  if(action==='stop')stop()
  if(action==='toggle')audio.paused?audio.play().catch(error):audio.pause()
  if(action==='tune')open(now)
 }
 function open(v){
  const n=chapters[v.sura-1].total
  popup('تلاوة · '+ref(v),`<form id="sound"><label>القارئ<select name="voice">${voices.map(([name],i)=>`<option value="${i}" ${i===s.voice?'selected':''}>${name}</option>`).join('')}</select></label>
   <div class="pair"><label>من آية<input required type="number" name="from" min="1" max="${n}" value="${v.id}"></label>
   <label>إلى آية<input required type="number" name="to" min="1" max="${n}" value="${n}"></label></div>
   <div class="pair"><label>تكرار المقطع<input type="number" name="repeat" value="1" required min="1" max="99"></label>
   <label>مؤقّت النوم<select name="minutes">${[0,10,20,30,60].map(t=>'<option value="'+t+'">'+(t?num(t)+' دقيقة':'بدون')+'</option>').join('')}</select></label></div>
   <button class="primary">${icon(Play)}تشغيل</button>
   <button type="button" class="help">${icon(Download)}تحميل سورة ${v.name}</button>
   <button type="button" class="link">حذف تنزيل السورة لهذا القارئ</button>
   <small role="status">المصدر EveryAyah · اترك النافذة مفتوحة حتى يكتمل التحميل. قد تستهلك السور الطويلة مئات الميغابايت.</small></form>`)
  const f=modal.querySelector('form')
  f.querySelectorAll('[type=button]').forEach((b,i)=>b.onclick=()=>cacheChapter(v,+f.elements.voice.value,f.querySelector('small'),i))
  f.oninput=()=>f.elements.to.setCustomValidity('')
  f.onsubmit=e=>{
   e.preventDefault();e.stopPropagation()
   const d=Object.fromEntries(new FormData(f))
   if(+d.to<+d.from){f.elements.to.setCustomValidity('اختر نهاية بعد البداية');f.reportValidity();return}
   stop()
   first=ayat[v.index-v.id+Number(d.from)]
   last=v.index-v.id+Number(d.to)
   remaining=Number(d.repeat)
   s.voice=+d.voice;save();modal.close()
   if(+d.minutes)timer=setTimeout(stop,d.minutes*60000)
   start(first)
  }
 }
 return {stop,open,get current(){return now}}
}
