// الجزء بتاع الإشعارات جوه الـ service worker
self.addEventListener('push',e=>{
 let d={}
 try{d=e.data.json()}catch{}
 e.waitUntil(self.registration.showNotification(d.title||'رفيق',{body:d.body||'',icon:'mark-192.png',tag:d.tag,renotify:!!d.tag,dir:'rtl',lang:'ar',data:{hash:d.hash||'#home'}}))
})
self.addEventListener('notificationclick',e=>{
 e.notification.close()
 const hash=e.notification.data?.hash||'#home'
 e.waitUntil((async()=>{
 const open=(await clients.matchAll({type:'window',includeUncontrolled:true}))[0]
 if(open){await open.focus().catch(()=>{});return open.postMessage({go:hash})}
 return clients.openWindow('./'+hash)
 })())
})
