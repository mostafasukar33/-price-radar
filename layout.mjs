// node layout.mjs path/to/mushaf-layout/mushaf (zonetecde, d826d1b)
// Only numerical line breaks, no fonts or replacement Quran text.
import {pages} from './data.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const out=[null]
// QPC2 separates two tokens written together in quran-json.
const joins={'15:7':0,'27:20':3,'36:22':0,'37:164':0,'41:47':-4}
for(let p=1;p<=604;p++){
 const {lines}=JSON.parse(fs.readFileSync(process.argv[2]+'/QPC2/page-'+String(p).padStart(3,'0')+'.json'))
 const counts=lines.map(l=>l.type==='surah-header'?-Number(l.surah):0)
 const words=Object.groupBy(lines.flatMap((l,i)=>(l.words||[]).flatMap(w=>
  w.word.split(' ').filter(t=>/[ء-غف-يٱ]/.test(t)).map(()=>({i,key:w.location.split(':').slice(0,2).map(Number).join(':')}))
 )),w=>w.key)
 for(const v of pages[p]){
  const key=v.sura+':'+v.id, w=words[key]
  if(key in joins)w.splice(w.indexOf(w.at(joins[key]))+1,1)
  assert.equal(w.length,v.text.split(' ').length,key)
  w.forEach(({i})=>counts[i]++)
 }
 lines.forEach((l,i)=>assert.ok(counts[i]||l.type==='basmala'))
 out.push(counts)
}
fs.writeFileSync('lines.json',JSON.stringify(out)+'\n')
