import {adhkar,tasbihat,periods} from './adhkar.js'
import {PageList} from 'quran-meta/hafs'
import {ayat} from './book.js'
import {pages} from './data.js'
export const key='rafiq.v1'
const initial={custom:[],stars:[],dhikrSize:32,beadGoal:33,beadIndex:0,classic:false,last:null,days:{},goal:4,page:1,size:28,dark:false,readerMode:'page',face:'quran',space:2.15,margin:6,light:100,palette:'paper',marks:[],notes:{},recent:[],voice:0,motion:true,awake:false,spread:true,deadline:'',divide:false,review:false}
const db=new Promise((resolve,reject)=>{
 const r=indexedDB.open('rafiq',1)
 r.onupgradeneeded=()=>r.result.createObjectStore('library')
 r.onsuccess=()=>resolve(r.result)
 r.onerror=()=>reject(r.error)
 r.onblocked=()=>reject(Error())
}).catch(()=>null)
export async function store(id,value){
 const connection=await db
 if(!connection)throw Error('IndexedDB')
 return new Promise((resolve,reject)=>{
  const tx=connection.transaction('library',value===undefined?'readonly':'readwrite')
  const table=tx.objectStore('library')
  const r=value===undefined?table.get(id):value===null?table.delete(id):table.put(value,id)
  tx.oncomplete=()=>resolve(r.result)
  tx.onabort=()=>reject(tx.error)
 })
}
const valid=n=>Number.isInteger(n)&&n>=1&&n<=604
const verse=n=>Number.isInteger(n)&&!!ayat[n]
const date=x=>typeof x==='string'&&(!x||(/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))))
function checkTrack(s){
 if(!valid(s.page)||!valid(s.goal)||!date(s.deadline??'')||s.last!=null&&!verse(s.last))throw Error()
}
export function parse(raw){
 const decoded=JSON.parse(raw)
 const data=decoded.app==='rafiq'?decoded.state:decoded
 checkTrack(data)
 if(data.other)checkTrack(data.other)
 if(data.speed!==undefined&&![0,1,2].includes(data.speed))throw Error()
 const s={...structuredClone(initial),...data}
 const integer=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
 if(!integer(s.beadIndex,tasbihat.length-1)||!integer(s.beadGoal,9999)||!integer(s.dhikrSize,46)||s.dhikrSize<22||
  !Array.isArray(s.custom)||s.custom.some(x=>!x||typeof x.text!=='string'||!x.text.trim()||x.text.length>1500||!integer(x.limit,9999)||!x.limit)||
  !Array.isArray(s.stars))throw Error()
 const lists=periods.map((_,k)=>adhkar(k,s.custom))
 for(const id of s.stars){
  if(typeof id!=='string'||!/^\d+-\d+$/.test(id))throw Error()
  const [k,i]=id.split('-').map(Number)
  if(!lists[k]?.[i])throw Error()
 }
 if(s.other){
  const {page,goal,deadline='',divide=false,last=pages[page][0].index}=s.other
  s.other={page,goal,deadline,divide:!!divide,last}
 }
 for(const [d,item] of Object.entries(s.days)){
  if(!/^\d{4}-\d{1,2}-\d{1,2}$/.test(d)||!Number.isInteger(item.read)||item.read<0||
   !Array.isArray(item.events)||item.events.some(e=>!e||!Number.isInteger(e.action)||!Number.isInteger(e.time))||
   !Array.isArray(item.prayers)||!Array.isArray(item.counts)||item.counts.length<2||item.counts.length>periods.length||
   !item.counts.every((row,k)=>Array.isArray(row)&&row.every((c,i)=>c===null||integer(c,lists[k][i]?.[0]??0)))||
   (item.positions!=null&&(!Array.isArray(item.positions)||item.positions.some(n=>n!==null&&!integer(n))))||
   (item.lengths!=null&&(!Array.isArray(item.lengths)||item.lengths.length!==2||!item.lengths.every(n=>integer(n))))||
   ((item.beads!==undefined||item.bases!==undefined)&&
    (![item.beads,item.bases].every(a=>Array.isArray(a)&&a.length===tasbihat.length&&a.every(n=>integer(n)))||
    item.bases.some((base,i)=>base>item.beads[i])))||
   (item.counted!=null&&(!Array.isArray(item.counted)||!item.counted.every(valid)))||
   (item.review!=null&&!Number.isInteger(item.review)))throw Error()
 }
 if(!s.days||Array.isArray(s.days)||typeof s.days!=='object'||!s.notes||typeof s.notes!=='object'||Array.isArray(s.notes)||
  Object.keys(s.notes).some(k=>!verse(+k)||String(+k)!==k||typeof s.notes[k]!=='string')||
  ![s.marks,s.recent].every(a=>Array.isArray(a)&&a.every(verse)))throw Error()
 for(const [k,min,max] of [['size',20,46],['space',1.85,2.8],['margin',2,14],['light',50,100],['voice',0,1]]){
  if(!Number.isFinite(s[k])||s[k]<min||s[k]>max)throw Error()
 }
 if(!['page','flow'].includes(s.readerMode)||!['paper','white','night','black'].includes(s.palette)||!['quran','amiri'].includes(s.face)||!Number.isInteger(s.voice))throw Error()
 // The original main branch used Quran Meta page boundaries. Migrate by ayah.
 if(s.last==null&&!data.mushaf){
  s.last=PageList[s.page]
  s.page=ayat[s.last].p
 }
 s.last??=pages[s.page][0].index
 return s
}
export async function load(){
 let raw,warning=false
 try{raw=localStorage.getItem(key)}catch{warning=true}
 let backup
 try{backup=await store(key)}catch{}
 for(const candidate of [raw,backup].filter(Boolean).sort((a,b)=>stamp(b)-stamp(a))){
  try{return {state:parse(candidate),warning}}catch{warning=true}
 }
 return {state:parse('{"page":1,"goal":4,"days":{}}'),warning}
}
function stamp(raw){try{return Number(JSON.parse(raw).updated)||0}catch{return 0}}
export function persist(s,onError){
 s.updated=Date.now()
 const raw=JSON.stringify(s)
 let local=false
 try{localStorage.setItem(key,raw);local=true}catch{}
 store(key,raw).catch(()=>{if(!local)onError()})
}
