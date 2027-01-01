import {validStyle,styles,lines} from './mushaf.js'
import layout from './mushaf.json' with {type:'json'}
import {times,events,message,nearest,pickMethod} from './prayer.js'
import assert from 'node:assert/strict'
import {pages,chapters,adhkar,dayKey,newDay,completed,suggest,pace} from './data.js'
assert.equal(chapters.length,114)
assert.equal(pages.flat().length,6236)
assert.ok(pages.slice(1).every(p=>p.length))
assert.equal(pages[42][0].id,253)
assert.equal(pages[604].at(-1).sura,114)
assert.equal(pages[604].at(-1).id,6)
assert.equal(dayKey(new Date(2026,11,31,23,59)),'2026-12-31')
assert.equal(dayKey(new Date(2026,11,31,24)),'2027-1-1')
const day=newDay()
assert.equal(suggest({},day,4,9).action,0)
assert.equal(suggest({},day,4,18).action,1)
const history=Object.fromEntries([1,2,3].map(i=>[i,{events:[{action:2,time:8}]}]))
assert.deepEqual(suggest(history,day,4,9),{learned:true,action:2})
day.counts[0]=adhkar(0).map(([n])=>n)
assert.equal(completed(day,0),10)
assert.equal(completed(day,1),0)
assert.equal(suggest({},day,4,9).action,2)
day.read=4
assert.equal(suggest({},day,4,9).action,3)
// ترتيب المصحف: كل الصفحات ١٥ سطر، وكل سورة ليها عنوان مرة واحدة
assert.deepEqual(styles.map(([id])=>id),['madina','scan','large','amiri'])
assert.equal(validStyle('tajweed'),'madina')
assert.equal(validStyle('lines'),'madina')
for(let i=1;i<=604;i++){
 const rows=lines(i)
 assert.equal(rows.join('').split('*').length-1,pages[i].length)
 // Word codes in each page font are sequential, including verse ends.
 let code=0xfc41
 for(const row of rows){
  if(row.startsWith('S')||row==='B')continue
  for(const glyph of row){
   if(glyph!=='*')assert.equal(glyph.codePointAt(0),code,'page '+i)
   code++
  }
 }
}
assert.equal(layout.lines.length,604)
assert.ok(layout.lines.every(l=>l.split('|').length===15))
assert.equal(layout.lines.join('|').match(/S\d+/g).join(),chapters.map((_,i)=>'S'+(i+1)).join())
assert.equal(layout.lines.join('').match(/B/g).length,112)
// مواعيد القاهرة ٢٦ ديسمبر ٢٠٢٦ (متراجعة على aladhan.com بنفس الطريقة، دقيقة فرق بالكتير)
const cairo={lat:30.04,lon:31.24,tz:'Africa/Cairo',method:'auto',name:'القاهرة',pray:true,dhikr:true}
const hm=(t,tz)=>new Date(t).toLocaleTimeString('en-GB',{timeZone:tz,hour:'2-digit',minute:'2-digit'})
assert.deepEqual(times([2026,12,26],cairo,'auto','Africa/Cairo').list.map(t=>hm(t,'Africa/Cairo')),['05:16','11:57','14:44','17:02','18:25'])
assert.equal(nearest(30.04,31.24),'القاهرة')
assert.equal(pickMethod('auto','Asia/Riyadh'),'UmmAlQura')
const from=Date.UTC(2026,11,25,22),list=events(cairo,from,from+864e5)
assert.deepEqual(list.map(e=>e.kind+e.i),['pray0','dhikr0','pray1','pray2','dhikr1','pray3','pray4'])
assert.equal(events({...cairo,dhikr:false},from,from+864e5).length,5)
assert.equal(events(cairo,list[2].at,list[3].at).length,1)
assert.match(message(list[2],cairo).title,/الظهر/)
assert.match(message(list[2],cairo).body,/11:57/)
assert.match(message(events(cairo,from-864e5,from).find(e=>e.i===1),cairo).title,/الجمعة/)
// يوم تغيير الساعة في مصر (أبريل): الخمس صلوات موجودين ومن غير تكرار
const dst=Date.UTC(2027,3,29,22);assert.equal(events({...cairo,dhikr:false},dst,dst+3*864e5-36e5).length,15)
assert.ok(pace('سُبْحَانَ اللَّهِ وَبِحَمْدِهِ.')<2)
console.log('Quran, date, dhikr and suggestions passed')
import {rows,ayat,normalize,plan,switchTrack} from './book.js'
import {parse} from './storage.js'
import original from 'quran-json/dist/quran.json' with {type:'json'}
const source=original.flatMap(s=>s.verses.map(v=>[s.id,v.id,v.text]))
const rendered=[]
const headers=[]
let bismillah=0
for(let p=1;p<=604;p++){
 const lines=rows(p)
 assert.ok(lines.length<=15)
 let parts=[]
 for(const line of lines){
  if(line===0){bismillah++;continue}
  if(line<0){headers.push(-line);continue}
  assert.ok(line.length)
  for(const {text,v,end} of line){
   assert.equal(v.p,p)
   parts.push(text)
   if(end){rendered.push([v.sura,v.id,parts.join(' ')]);parts=[]}
  }
 }
 assert.equal(parts.length,0)
}
assert.deepEqual(rendered,source)
assert.deepEqual(headers,original.map(s=>s.id))
assert.equal(bismillah,112)
assert.equal(ayat.slice(1).filter(v=>v.rub>0).length,240)
assert.equal(ayat.slice(1).filter(v=>v.sajda).length,15)
assert.equal(normalize('ٱلۡحَمۡدُ ٢:٢٥٥'),'الحمد 2:255')
const legacy=parse(JSON.stringify({days:{},page:42,goal:4,size:32,dark:true}))
assert.equal(ayat[legacy.last].key,'2:253')
switchTrack(legacy)
assert.equal(legacy.page,1)
switchTrack(legacy)
assert.equal(legacy.page,42)
assert.throws(()=>parse('{"page":0,"goal":4}'))
assert.throws(()=>parse('{"page":1,"goal":4,"last":99999}'))
legacy.deadline='2027-01-30'
assert.equal(plan(legacy,new Date(2027,0,1)).goal,19)
assert.equal(plan(legacy,new Date(2027,0,11)).goal,29)
console.log('All 604 pages match the 6236 source verses. Legacy import, independent tracks and scheduling passed.')
import {PageList} from 'quran-meta/hafs'
for(let p=1;p<=604;p++){
 const old=parse(JSON.stringify({days:{},page:p,goal:4}))
 assert.equal(old.last,PageList[p])
 const blue=parse(JSON.stringify({app:'rafiq',v:1,state:{days:{},page:p,goal:4,mushaf:'madina'}}))
 assert.equal(blue.last,pages[p][0].index)
}

import {prepareDay,beadTotal,personal,target} from './adhkar.js'
const oldSession={...newDay(),counts:[[3,3,3,1,1,3,100],[2]]}
const saved=parse(JSON.stringify({goal:4,page:1,days:{'2026-12-26':oldSession}}))
const migrated=saved.days['2026-12-26']
assert.equal(target(migrated,0),7)
prepareDay(migrated)
assert.equal(target(migrated,0),10)
assert.equal(completed(migrated,0),7)
assert.equal(migrated.counts[1][0],2)
assert.equal(beadTotal(migrated),0)
assert.deepEqual(adhkar(2).slice(4,7).map(([n])=>n),[33,33,34])
assert.deepEqual(adhkar(4).map(([n])=>n),[3,1,1,33,33,33,1])
for(let k=0;k<personal;k++){
 for(const [n,text,ref,title] of adhkar(k))assert.ok(n>0&&text.trim()&&ref.trim()&&title.trim())
}
for(const fields of [{stars:['3-40']},{custom:[{text:' ',limit:5}]},{beadGoal:-1},{beadIndex:45},{dhikrSize:120}]){
 assert.throws(()=>parse(JSON.stringify({...saved,...fields})))
}
assert.deepEqual(parse(JSON.stringify({app:'rafiq',state:saved})),saved)
migrated.bases[0]=1
assert.throws(()=>parse(JSON.stringify(saved)))
console.log('Adhkar targets, legacy counts and backup validation passed')
