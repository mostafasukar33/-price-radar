import layout from './mushaf.json' with {type:'json'}
export const starts=layout.starts
const CDN='https://verses.quran.foundation/fonts/quran/hafs/'
export const styles=[
 ['madina','مصحف المدينة الأزرق','نفس النسخة وسطورها، مالية شاشة الموبايل'],
 ['scan','صور النسخة المطبوعة','صورة الصفحة الأصلية بمقاسها الحقيقي'],
 ['large','الرسم العثماني','نص متصل بحجم تختاره'],
 ['amiri','الأميري القرآني','خط مرن متاح دون اتصال']
]
export const byPage=style=>style==='madina'
export const validStyle=style=>styles.some(([id])=>id===style)?style:'madina'
const loaded=new Map()
export function pageFont(style,page){
 const fixed=byPage(style)
 const name=fixed?'qm'+page:'Uthmanic'
 if(loaded.has(name))return loaded.get(name)
 const src=CDN+(fixed?'v2/woff2/p'+page+'.woff2':'uthmanic_hafs/UthmanicHafs1Ver18.woff2')
 const font=new FontFace(name,`url(${src}) format('woff2')`)
 document.fonts.add(font)
 let timer
 const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),8000)})
 const result=Promise.race([font.load(),timeout]).then(()=>name,error=>{
  loaded.delete(name)
  document.fonts.delete(font)
  throw error
 }).finally(()=>clearTimeout(timer))
 loaded.set(name,result)
 return result
}
// Each * replaces exactly one verse-end glyph from Quran Foundation code_v2.
// The words still use the original page font and their original positions.
export const lines=page=>layout.lines[page-1].split('|').filter(Boolean)
export function fit(box){
 const rows=[...box.querySelectorAll('.ql')]
 const area=box.parentElement
 if(!rows.length||!area.clientWidth)return
 box.style.fontSize='100px'
 box.style.setProperty('--line','180px')
 for(const row of rows)row.classList.remove('full')
 const widths=rows.map(r=>r.firstElementChild.getBoundingClientRect().width)
 const widest=Math.max(...widths)
 const count=box.querySelectorAll(':scope > :not(.accessible)').length
 const pad=getComputedStyle(area)
 const height=(area.clientHeight-parseFloat(pad.paddingTop)-parseFloat(pad.paddingBottom)-1)/count
 // Measure intrinsic widths after removing justification from the previous pass.
 const size=Math.min(100*(box.clientWidth-2)/widest,Math.max(height/1.73,area.clientWidth>area.clientHeight?20:15),count<15?56:46)
 box.style.fontSize=size+'px'
 box.style.setProperty('--line',Math.max(1.73*size,Math.min(height,(count<15?2.65:3)*size))+'px')
 rows.forEach((row,i)=>row.classList.toggle('full',widths[i]*size/100>box.clientWidth*.84))
}
