import {iso,plan,num} from './book.js'
import {parse} from './storage.js'
import {btn,modal,popup} from './ui.js'
export function settings(s,restore,now){
 const {goal,end}=plan(s,now)
 popup('خطة '+(s.review?'المراجعة':'الختمة'),`<form id="plans"><label>وِرد ثابت بالصفحات يوميًا<input name="goal" type="number" required min="1" max="604" value="${s.goal}"></label>
 <label>أو وزّع المتبقي حتى تاريخ محدد<input type="date" name="deadline" min="${iso(now)}" value="${s.deadline&&s.deadline>=iso(now)?s.deadline:''}"></label>
 <div class="pick"><button type="button" data-days="30">٣٠ يومًا</button><button type="button" data-days="60">٦٠ يومًا</button><button type="button" data-days="0">وِرد ثابت</button></div>
 <small>عند تحديد تاريخ، يعاد حساب الوِرد كل يوم. خطتك الحالية ${num(goal)} صفحة اليوم، والختم المتوقع ${end}.</small>
 <label class="tick"><input type="checkbox" name="divide" ${s.divide?'checked':''}>وزّع الصفحات على الصلوات الخمس</label>
 <button class="primary">حفظ الخطة</button></form>
 ${btn('track',s.review?'العودة لختمة القراءة':'فتح ختمة المراجعة المستقلة','help')}
 <hr><h2>بياناتك</h2><p>محفوظة في المتصفح على هذا الجهاز. احفظ نسخة قبل تغيير الجهاز أو مسح بيانات الموقع. النسخة تتضمن خواطرك دون تشفير.</p>
 <button id="export" class="help">تصدير نسخة احتياطية</button><label>استعادة ملف<input type="file" accept=".json" id="import"></label>
 <details><summary>مزامنة يدوية مع خادمك</summary><p>رابط HTTPS خاص لملف يدعم GET وPUT وCORS. استخدم خادمًا موثوقًا فقط. الرفع يستبدل الملف البعيد، والاستعادة تستبدل بيانات الجهاز.</p>
 <input type="url" placeholder="https://…" dir="ltr" aria-label="عنوان الملف"><button id="upload" class="help">رفع نسخة إلى خادمي</button><button id="pull" class="help">استرجاع نسخة الخادم</button></details>
 <p id="status" role="status"></p>
 <small>المصحف من موسوعة القرآن الكريم عبر <a href="https://github.com/risan/quran-json">Quran JSON</a> بترخيص CC BY-SA 4.0. التقسيم وفق Quran Meta لحفص، والسطور وفق بيانات <a href="https://github.com/zonetecde/mushaf-layout">QPC2</a> بخط أميري قرآن.</small>`)
 const find=q=>modal.querySelector(q)
 find('.pick').onclick=e=>{
  const days=e.target.dataset.days
  if(days)find('[name=deadline]').value=+days?iso(now,+days-1):''
 }
 const {loc,method,push,noInstall,...portable}=s
 const status=find('#status')
 find('#export').onclick=()=>{
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(portable)],{type:'application/json'}))
  a.download='rafiq-'+iso(now)+'.json'
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
 }
 function read(raw){
  const next=parse(raw)
  if(confirm('استبدال بيانات رفيق على الجهاز بالنسخة المختارة؟'))restore(next)
 }
 find('#import').onchange=async e=>{
  try{read(await e.target.files[0].text())}catch{status.textContent='تعذّر قراءة النسخة. لم تتغير بياناتك.'}
 }
 for(const id of ['upload','pull'])find('#'+id).onclick=async()=>{
  try{
   const url=new URL(find('[type=url]').value)
   if(url.protocol!=='https:')throw Error()
   const push=id==='upload'
   if(push&&!confirm('رفع بياناتك وخواطرك إلى '+url.host+' واستبدال الملف هناك؟'))return
   status.textContent='جارٍ الاتصال…'
   const response=await fetch(url,{redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000),...(push?{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(portable)}:{})})
   if(!response.ok)throw Error()
   status.textContent=push?'تم الرفع':''
   if(!push&&status.isConnected&&modal.open)read(await response.text())
  }catch{status.textContent='تعذّرت المزامنة. تحقق من عنوان الملف وصلاحياته وصيغة البيانات.'}
 }
}
