// سيرفر رفيق: بيقدّم الأداة نفسها، وبيفتكر الموبايلات اللي مفعّلة الإشعارات وبيبعتلها في مواعيدها
import {DurableObject} from 'cloudflare:workers'
import {events,message,methods} from './prayer.js'
import {pushOk,pushSend} from './push.js'
const MAX_DEVICES=30,LATE=15*60000
const json=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}})
const id=async s=>'dev:'+[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].slice(0,16).map(x=>x.toString(16).padStart(2,'0')).join('')
function clean(b,env){
 const s=b?.sub
 if(typeof s?.endpoint!=='string'||s.endpoint.length>1000||!pushOk(s.endpoint,env))return null
 if(!/^[\w-]{80,100}$/.test(s.keys?.p256dh)||!/^[\w-]{16,32}$/.test(s.keys?.auth))return null
 const lat=Math.round(b.lat*100)/100,lon=Math.round(b.lon*100)/100
 if(!(Math.abs(lat)<=70)||!(Math.abs(lon)<=180))return null
 try{new Intl.DateTimeFormat('en',{timeZone:b.tz})}catch{return null}
 if(typeof b.tz!=='string')return null
 return {sub:{endpoint:s.endpoint,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}},lat,lon,tz:b.tz,method:methods[b.method]?b.method:'auto',name:String(b.name||'').slice(0,40),pray:!!b.pray,dhikr:!!b.dhikr}
}
export class Rafiq extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.kv=ctx.storage}
 get timer(){return this.env.TIMER==='on'}
 async devices(){return await this.kv.list({prefix:'dev:'})}
 // المنبّه بيتظبط على أقرب ميعاد بس. مفيش أي شغل بين المواعيد
 async schedule(from=Date.now(),devs){
 if(!this.timer)return this.kv.deleteAlarm()
 let next=Infinity
 for(const d of (devs??await this.devices()).values())next=Math.min(next,events(d,from,from+2*864e5)[0]?.at??Infinity)
 if(next===Infinity)return this.kv.deleteAlarm()
 if(await this.kv.getAlarm()!==next)await this.kv.setAlarm(next)
 }
 async alarm(){
 const now=Date.now(),last=await this.kv.get('last')??now-60000,devs=await this.devices()
 // الأول نسجّل إن المواعيد دي اتبعتت، علشان لو حصلت إعادة ميوصلش إشعارين
 await this.kv.put('last',now)
 await Promise.all([...devs].map(async([k,d])=>{
 const e=events(d,Math.max(last,now-LATE),now).at(-1)
 if(e&&await pushSend(this.env,d.sub,message(e,d))==='gone'){devs.delete(k);await this.kv.delete(k)}
 }))
 await this.schedule(now,devs)
 }
 async register(d,key){
 const old=await this.kv.get(key)
 if(!old&&(await this.devices()).size>=MAX_DEVICES)return {ok:false,error:'العدد كمل'}
 if(JSON.stringify(old)!==JSON.stringify(d))await this.kv.put(key,d)
 await this.schedule()
 return {ok:true,timer:this.timer}
 }
 async off(key){if(await this.kv.delete(key))await this.schedule();return {ok:true}}
 async test(key){
 const d=await this.kv.get(key)
 if(!d)return {ok:false}
 const next=events(d,Date.now(),Date.now()+2*864e5).find(e=>e.kind==='pray')
 const r=await pushSend(this.env,d.sub,{title:'رفيق: الإشعارات شغالة',body:next?'الصلاة الجاية: '+message(next,d).title.replace('حان الآن وقت ','')+' · '+message(next,d).body:'تمام',hash:'#home',tag:'test'})
 if(r==='gone')await this.off(key)
 return {ok:r==='ok'}
 }
 async status(){await this.schedule();return {ok:true,timer:this.timer,devices:(await this.devices()).size,next:await this.kv.getAlarm()}}
}
export default {
 async fetch(req,env){
 const {pathname}=new URL(req.url)
 if(!pathname.startsWith('/api/'))return env.ASSETS.fetch(req)
 const db=env.DB.get(env.DB.idFromName('rafiq'))
 if(pathname==='/api/config'&&req.method==='GET')return json({vapid:env.VAPID_PUB,timer:env.TIMER==='on'})
 if(pathname==='/api/status'&&req.method==='GET')return json(await db.status())
 if(req.method!=='POST'||(req.headers.get('origin')??new URL(req.url).origin)!==new URL(req.url).origin)return json({ok:false},405)
 let b
 try{const t=await req.text();if(t.length>4000)throw 0;b=JSON.parse(t)}catch{return json({ok:false},400)}
 if(pathname==='/api/register'){const d=clean(b,env);return d?json(await db.register(d,await id(d.sub.endpoint))):json({ok:false,error:'بيانات ناقصة'},400)}
 if(typeof b?.endpoint!=='string')return json({ok:false},400)
 if(pathname==='/api/off')return json(await db.off(await id(b.endpoint)))
 if(pathname==='/api/test')return json(await db.test(await id(b.endpoint)))
 return json({ok:false},404)
 }
}
