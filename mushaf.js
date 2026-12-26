// أشكال المصحف. الخطوط الرسمية بتيجي من Quran Foundation وبتتحفظ على الجهاز بعد أول فتح
import layout from './mushaf.json' with {type:'json'}
export const starts=layout.starts
const CDN='https://verses.quran.foundation/fonts/quran/hafs/'
export const styles=[
 ['madina','مصحف المدينة','نفس شكل المصحف المطبوع: ١٥ سطر في الصفحة'],
 ['tajweed','المصحف الملوّن','مصحف المدينة وأحكام التجويد بالألوان'],
 ['large','خط المصحف الكبير','نفس الرسم العثماني، والحجم على مزاجك بـ + و −'],
 ['amiri','الخط الأميري','الشكل القديم، وبيفتح من غير نت على طول']
]
export const byPage=style=>style==='madina'||style==='tajweed'
const color=()=>CSS.supports('font-tech(color-COLRv1)')
const url=(style,page,dark)=>CDN+(style==='madina'?'v2/woff2/':color()?'v4/colrv1/woff2/':'v4/ot-svg/'+(dark?'dark':'light')+'/woff2/')+'p'+page+'.woff2'
const loaded=new Map()
function face(name,src){
 if(!loaded.has(name)){
 const f=new FontFace(name,`url(${src}) format('woff2')`,{display:'block'})
 document.fonts.add(f)
 loaded.set(name,Promise.race([f.load(),new Promise((_,no)=>setTimeout(no,15000,Error('timeout')))]).then(()=>name,e=>{loaded.delete(name);document.fonts.delete(f);throw e}))
 }
 return loaded.get(name)
}
let palettes
export function pageFont(style,page,dark){
 if(!byPage(style))return face('Uthmanic',CDN+'uthmanic_hafs/UthmanicHafs1Ver18.woff2')
 const svg=style==='tajweed'&&!color()
 const name=(style==='madina'?'qm':'qt')+page+(svg&&dark?'d':'')
 if(style==='tajweed'&&!svg&&!loaded.has(name))(palettes??=document.head.appendChild(document.createElement('style'))).append(`@font-palette-values --t${page}{font-family:${name};base-palette:1}`)
 return face(name,url(style,page,dark))
}
export const palette=(style,page,dark)=>style==='tajweed'&&dark&&color()?`font-palette:--t${page};`:''
export const lines=page=>layout.lines[page-1].split('|')
// بيظبط حجم الخط علشان أطول سطر يملا عرض الشاشة بالظبط
export function fit(box){
 const rows=[...box.querySelectorAll('.ql')]
 if(!rows.length||!box.clientWidth)return
 box.style.fontSize='100px'
 const w=rows.map(r=>r.firstElementChild.getBoundingClientRect().width),max=Math.max(...w)
 // كام سطر بيبقى أطول بشعرة: بناخد المقاس على السطر العادي ونضغط الزيادة
 box.style.fontSize=Math.min(box.clientWidth/max*100,box.dataset.max||46)+'px'
 rows.forEach((r,i)=>r.classList.toggle('full',w[i]>max*.86))
}
