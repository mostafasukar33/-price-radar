import {pages,dayKey,newDay} from './data.js'
import {SajdaList,HizbQuarterList} from 'quran-meta/hafs'
import layout from './lines.json' with {type:'json'}

export const num=n=>n.toLocaleString('ar-EG')
export const ayat=[null]
export const byKey=new Map()
export const normalize=s=>s.replace(/[\u0640\u064b-\u065f\u0670\u06d6-\u06ed\u08d3-\u08ff]/g,'').replace(/[آأإٱ]/g,'ا').replace(/ى/g,'ي').replace(/[٠-٩]/g,x=>x.charCodeAt(0)-1632).replace(/\s+/g,' ').trim()
let quarter=1
pages.forEach((page,p)=>page.forEach(v=>{
 const index=ayat.length,key=v.sura+':'+v.id
 if(HizbQuarterList[quarter+1]===index)quarter++
 Object.assign(v,{index,key,p,quarter,search:normalize(v.text),rub:HizbQuarterList.indexOf(index),sajda:SajdaList.includes(index)})
 ayat.push(v)
 byKey.set(key,v)
}))
export const ref=v=>v.name+' · '+num(v.id)
export function rows(p){
 const words=pages[p].flatMap(v=>{
  const list=v.text.split(' ')
  return list.map((word,i)=>({v,word,end:i===list.length-1}))
 })
 let cursor=0
 return layout[p].map(n=>{
  if(n<=0)return n
  const row=[]
  for(const {word,v,end} of words.slice(cursor,cursor+n)){
   if(row.at(-1)?.v===v)row.at(-1).text+=' '+word
   else row.push({v,text:word})
   row.at(-1).end=end
  }
  cursor+=n
  return row
 })
}
export function iso(d=new Date(),offset=0){
 const t=new Date(d.getFullYear(),d.getMonth(),d.getDate()+offset,12)
 return [t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-')
}
export function plan(s,d=new Date()){
 const day=s.days[dayKey(d)]??newDay()
 const done=s.review?day.review||0:day.read
 const left=605-s.page
 const days=Math.max(1,1+(Date.parse(s.deadline)-Date.parse(iso(d)))/86400000)
 const goal=s.deadline?Math.ceil((left+done)/days):s.goal
 const end=iso(d,Math.max(0,Math.ceil((left+done)/goal)-1))
 return {goal,done,end,left}
}
export function switchTrack(s){
 const current={page:s.page,last:s.last,deadline:s.deadline,goal:s.goal,divide:s.divide}
 Object.assign(s,s.other||{page:1,last:1,deadline:'',goal:4,divide:false})
 s.other=current
 s.review=!s.review
}
