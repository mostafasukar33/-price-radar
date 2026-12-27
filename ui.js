import {X} from 'lucide'
export const modal=document.querySelector('dialog')
export const icon=(i,size=21)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${i.map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')}</svg>`
export const btn=(action,content,cls='',label='')=>`<button data-action="${action}" class="${cls}" ${label?'aria-label="'+label+'" title="'+label+'"':''}>${content}</button>`
export const small=(action,i,label)=>btn(action,icon(i,20),'small',label)
export const bar=(n,t)=>`<div class="bar"><i style="width:${Math.min(100,n/t*100)}%"></i></div>`
export function escapeText(text){const el=document.createElement('div');el.textContent=text;return el.innerHTML}
export function popup(name,body){
 modal.innerHTML='<div class="row heading"><h2>'+name+'</h2>'+small('close',X,'إغلاق')+'</div>'+body
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
let timer
export function toast(text){
 let msg=document.querySelector('.toast')
 if(!msg){
  msg=document.createElement('div')
  msg.className='toast'
  msg.role='status'
  document.body.append(msg)
 }
 msg.textContent=text
 clearTimeout(timer)
 timer=setTimeout(()=>msg.remove(),3000)
}
