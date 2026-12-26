// السيرفر كامل على الجهاز: بيسجّل موبايل وهمي، ويستنى أول ميعاد صلاة حقيقي، ويفك تشفير الإشعار اللي وصل
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createECDH,randomBytes,hkdfSync,createDecipheriv,webcrypto} from 'node:crypto'
import {spawn} from 'node:child_process'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {events} from './prayer.js'
const got=[],ua=createECDH('prime256v1');ua.generateKeys();const auth=randomBytes(16)
const inbox=createServer((q,r)=>{const c=[];q.on('data',x=>c.push(x)).on('end',()=>{got.push({url:q.url,body:Buffer.concat(c),h:q.headers});r.writeHead(q.url==='/gone'?410:201).end()})}).listen(4390,'127.0.0.1')
const open=b=>{const salt=b.subarray(0,16),pub=b.subarray(21,86),h=(s,k,i,l)=>Buffer.from(hkdfSync('sha256',k,s,i,l))
 const ikm=h(auth,ua.computeSecret(pub),Buffer.concat([Buffer.from('WebPush: info\0'),ua.getPublicKey(),pub]),32)
 const d=createDecipheriv('aes-128-gcm',h(salt,ikm,'Content-Encoding: aes128gcm\0',16),h(salt,ikm,'Content-Encoding: nonce\0',12)),x=b.subarray(86)
 d.setAuthTag(x.subarray(-16));const t=Buffer.concat([d.update(x.subarray(0,-16)),d.final()]);return JSON.parse(t.subarray(0,t.lastIndexOf(2)))}
const k=await webcrypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign'])
const dir=mkdtempSync(tmpdir()+'/rafiq-'),env=dir+'/env'
writeFileSync(env,'PUSH_TEST=1\nTIMER=on\nVAPID_JWK=\''+JSON.stringify(await webcrypto.subtle.exportKey('jwk',k.privateKey))+'\'\n')
const srv=spawn('node_modules/.bin/wrangler',['dev','--port','4391','--ip','127.0.0.1','--persist-to',dir,'--env-file',env],{stdio:['ignore','pipe','pipe'],detached:true,env:{...process.env,CI:'1',WRANGLER_SEND_METRICS:'false'}})
let log='';for(const s of [srv.stdout,srv.stderr])s.on('data',x=>log+=x)
const base='http://127.0.0.1:4391',wait=ms=>new Promise(r=>setTimeout(r,ms))
const post=async(p,b)=>{const r=await fetch(base+'/api/'+p,{method:'POST',body:JSON.stringify(b)});return {status:r.status,...await r.json()}}
try{
 for(let i=0;;i++){if(await fetch(base+'/api/config').then(r=>r.ok,()=>false))break;assert.ok(i<60,log);await wait(500)}
 assert.match(await (await fetch(base+'/')).text(),/رفيق/)
 const sub=path=>({endpoint:'http://127.0.0.1:4390'+path,keys:{p256dh:ua.getPublicKey('base64url'),auth:auth.toString('base64url')}})
 // بندوّر على مكان في الدنيا فيه صلاة في الدقيقة الجاية
 const now=Date.now();let dev
 for(let lon=-179;lon<180&&!dev;lon+=.25){const d={lat:30,lon,tz:'UTC',method:'Egyptian',name:'تجربة',pray:true,dhikr:false};const e=events(d,now+8000,now+66000)[0];if(e&&!events(d,now-9e5,now+8000).length)dev={...d,at:e.at}}
 assert.ok(dev)
 assert.equal((await post('register',{...dev,sub:{...sub('/x'),endpoint:'https://example.com/x'}})).status,400)
 assert.equal((await post('register',{...dev,lat:'x',sub:sub('/a')})).status,400)
 assert.deepEqual(await post('register',{...dev,sub:sub('/a')}),{status:200,ok:true,timer:true})
 await post('register',{...dev,sub:sub('/gone')})
 assert.equal((await (await fetch(base+'/api/status')).json()).next,dev.at)
 assert.equal((await post('test',{endpoint:sub('/a').endpoint})).ok,true)
 assert.match(open(got[0].body).title,/شغالة/)
 while(got.length<3&&Date.now()<dev.at+15000)await wait(200)
 await wait(1500)
 const mine=got.filter(x=>x.url==='/a').slice(1);assert.equal(mine.length,1)
 const m=open(mine[0].body);assert.match(m.title,/حان الآن وقت صلاة/);assert.match(m.body,/تجربة/)
 const s=await (await fetch(base+'/api/status')).json();assert.equal(s.devices,1);assert.ok(s.next>dev.at)
 await post('off',{endpoint:sub('/a').endpoint});assert.equal((await (await fetch(base+'/api/status')).json()).next,null)
 console.log('Push server passed: «'+m.title+'» delivered once')
}finally{try{process.kill(-srv.pid)}catch{};inbox.close();rmSync(dir,{recursive:true,force:true})}
process.exit(0)
