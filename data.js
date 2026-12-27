import quran from 'quran-json/dist/quran.json' with {type:'json'}
import {findJuz} from 'quran-meta/hafs'
import {starts} from './mushaf.js'
// تقسيم الصفحات زي مصحف المدينة المطبوع (starts = رقم أول آية في كل صفحة)
export const pages = Array.from({length:605},()=>[])
let at=0,current=0
export const chapters = quran.map(({id,name,verses,total_verses,type})=>{
  if(verses.length!==total_verses) throw Error(name)
  let first
  for (const verse of verses){
    if(starts[current]===at++)current++
    first??=current
    pages[current].push({...verse,name,sura:id,juz:findJuz(id,verse.id)})
  }
  return {name,type,total:total_verses,page:first}
})
export const verse = (s,a)=>quran[s-1].verses[a-1].text
export const periods=['الصباح','المساء']
export function adhkar(period){
 const morning=period===0
 return [
  ...[112,113,114].map(s=>[3,quran[s-1].verses.map(v=>v.text).join(' ۝ '),'سورة '+quran[s-1].name+' · أبو داود 5082']),
  [1,morning?'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ.':'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ.','الأدب المفرد 1199'],
  [1,'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ لَكَ بِذَنْبِي، فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ.','سيّد الاستغفار · البخاري 6306'],
  [3,'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ.','أبو داود 5088'],
  [100,'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ.','مسلم 2692']
 ]
}
export const reflections=[
 [94,5,'الشرح','إيه حاجة خفّفت عنك وسط صعوبة بتواجهها؟'],
 [2,152,'البقرة','إيه نعمة هتفتكر تشكر ربنا عليها النهارده؟'],
 [93,10,'الضحى','لو حد طلب منك مساعدة ومقدرتش، إزاي ترد عليه برفق؟'],
 [20,14,'طه','إيه اللي ممكن تبعده عنك عشان تركّز في الصلاة الجاية؟'],
 [39,53,'الزمر','إيه أول خطوة تقدر تاخدها للرجوع لربنا دلوقتي؟'],
 [13,28,'الرعد','جرّب تقفل الإشعارات دقيقة وتذكر ربنا. حاسس بإيه بعدها؟'],
 [73,8,'المزمل','إيه أنسب وقت في يومك تقدر تخصّصه للذكر؟']
]
// كام ثانية يستاهلها الذكر الواحد في العدّ التلقائي، على حسب طوله
export const pace=phrase=>Math.max(1.5,phrase.replace(/[^ء-ي]/g,'').length/11)
export const dayKey=(date=new Date())=>[date.getFullYear(),date.getMonth()+1,date.getDate()].join('-')
export const newDay=()=>({read:0,prayers:[],counts:[[],[]],events:[]})
export const completed=(day,p)=>adhkar(p).filter(([limit],i)=>day.counts[p][i]===limit).length
// Local nearest-neighbour classifier. Each saved session contributes one vote.
export function suggest(history,day,goal,hour,p=hour>=15||hour<3?1:0){
 const available=[p,2].filter(x=>x===2?day.read<goal:completed(day,x)<adhkar(x).length)
 if(!available.length)return {action:3}
 const neighbors=Object.values(history).flatMap(d=>d.events).filter(e=>available.includes(e.action))
 .map(({action,time})=>({action,delta:Math.min(Math.abs(time-hour),24-Math.abs(time-hour))}))
 .filter(e=>e.delta<=3).sort((a,b)=>a.delta-b.delta).slice(0,7)
 const score=a=>neighbors.reduce((sum,e)=>sum+(e.action===a?1/(1+e.delta):0),0)
 const learned=neighbors.length>=3 && available.length>1
 return {learned,action:learned?available.sort((a,b)=>score(b)-score(a))[0]:available[0]}
}
