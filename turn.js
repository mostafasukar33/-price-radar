// The three mounted sheets stay still while the moving edge exposes the next one.
// This keeps the calligraphy crisp and lets a drag be reversed or cancelled.
export function bindTurns(book, {commit,controls,end}){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const fold=book.querySelector('.fold')
 const signal=new AbortController()
 let pointer=null, active=null, finishMotion=null, frame, ignoreClick=false
 function clear(){
  if(active){
   active.top.style.clipPath=''
   active.below.classList.remove('exposed')
  }
  fold.hidden=true
  active=null
 }
 function prepare(step){
  if(active?.step===step)return true
  clear()
  const below=book.querySelector('[data-step="'+step+'"]')
  if(!below)return false
  below.classList.add('exposed')
  active={step,top:book.querySelector('[data-step="0"]'),below,progress:0}
  return true
 }
 function draw(t){
  const {step,top}=active
  active.progress=t
  const width=book.clientWidth, height=book.clientHeight
  const curl=reduced.matches?0:Math.sin(t*Math.PI)
  const x=width*(step===1?t:1-t), tilt=step*curl*width*.055
  const edge=step===1?'100%':'0%'
  top.style.clipPath='polygon('+edge+' 0,'+edge+' 100%,'+(x+tilt)+'px 100%,'+(x-tilt)+'px 0)'
  if(reduced.matches)return
  fold.hidden=false
  fold.style.transform='translateX('+x+'px) skewX('+Math.atan2(2*tilt,height)+'rad) scaleX('+(step*curl)+')'
 }
 function settle(complete){
  if(!active||finishMotion)return
  const {progress,step}=active
  const target=complete?1:0
  const duration=reduced.matches?0:Math.min(340,125+225*Math.abs(target-progress))
  const start=performance.now()
  finishMotion=()=>{
   cancelAnimationFrame(frame)
   clear()
   finishMotion=null
   if(complete)controls('arrived')
  }
  // Save on release, even if the app is backgrounded before the last frame.
  if(complete)commit(step)
  const tick=now=>{
   if(!book.isConnected)return
   const fraction=duration?Math.max(0,Math.min(1,(now-start)/duration)):1
   const eased=progress===0?fraction*fraction*(3-2*fraction):1-(1-fraction)**3
   draw(progress+(target-progress)*eased)
   if(fraction<1)frame=requestAnimationFrame(tick)
   else finishMotion()
  }
  tick(start)
 }
 function turn(step){
  if(pointer)return
  finishMotion?.()
  if(prepare(step))settle(true)
  else if(step>0)end()
 }
 function cancel(){
  pointer=null
  if(!finishMotion)settle(false)
 }
 book.addEventListener('pointerdown',e=>{
  if(!e.isPrimary){cancel();return}
  if(e.button!==0)return
  finishMotion?.()
  ignoreClick=false
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,drag:false}
 })
 book.addEventListener('pointermove',e=>{
  if(pointer?.id!==e.pointerId||finishMotion)return
  const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
  if(!pointer.drag){
   if(Math.max(Math.abs(dx),Math.abs(dy))<9)return
   if(Math.abs(dx)<Math.abs(dy)*1.3){pointer=null;return}
   pointer.drag=ignoreClick=true
   book.setPointerCapture(e.pointerId)
   controls('hide')
  }
  if(prepare(dx>0?1:-1))draw(Math.min(1,Math.abs(dx)/book.clientWidth))
 })
 book.addEventListener('pointerup',e=>{
  if(pointer?.id!==e.pointerId)return
  const {x,time,drag}=pointer
  pointer=null
  if(!drag)return
  const dx=e.clientX-x
  const complete=Math.abs(dx)>book.clientWidth*.24||(Math.abs(dx)>30&&Math.abs(dx)/Math.max(1,e.timeStamp-time)>.42)
  if(!active&&dx>0&&complete)return end()
  settle(complete&&active?.step===Math.sign(dx))
 })
 book.addEventListener('pointercancel',cancel)
 book.addEventListener('lostpointercapture',e=>{if(e.target===book&&pointer)cancel()})
 book.addEventListener('click',e=>{
  if(ignoreClick||finishMotion||e.target.closest('button')||window.getSelection()?.toString())return
  const x=(e.clientX-book.getBoundingClientRect().left)/book.clientWidth
  if(x<.2)turn(1)
  else if(x>.8)turn(-1)
  else controls('toggle')
 })
 document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||e.altKey||e.ctrlKey||e.metaKey)return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
   e.preventDefault()
   turn(e.key==='ArrowLeft'?1:-1)
  }else if(e.key==='Escape')controls('toggle')
  else if(e.key==='Tab')controls('show')
  else if(e.key===' '&&!e.target.closest('button')){
   e.preventDefault();controls('toggle')
  }
 },{signal:signal.signal})
 return {turn,dispose(){signal.abort();cancelAnimationFrame(frame)}}
}
