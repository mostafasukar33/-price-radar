// Decorative landscapes for the two daily collections.
export function landscape(night){
 const colors=night?['#958ec8','#cfc7eb','#e6dff4','#cbc2e9','#a09acb','#7875ae','#54568c','#414577']:['#ffbf75','#ffdfa1','#fff2d2','#ffdb96','#edb368','#db904d','#bf693e','#8a4534']
 const [sky,horizon,edge,far,hill,ridge,tree,near]=colors,id=night?'dusk':'dawn'
 return `<svg class="landscape" aria-hidden="true" viewBox="0 0 360 112" preserveAspectRatio="none">
 <defs>
  <linearGradient id="${id}sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset=".73" stop-color="${horizon}"/></linearGradient>
  <linearGradient id="${id}fade"><stop offset=".27" stop-color="${edge}" stop-opacity="0"/><stop offset=".57" stop-color="${edge}"/></linearGradient>
  <path id="${id}pine" d="M0 0Q-9 -1 0 -41Q8 -2 0 0"/>
 </defs>
 <path fill="url(#${id}sky)" d="M0 0h360v112H0z"/>
 ${night?`<path fill="#fffbe8" d="M75 18a18 18 0 1 0 19 23 20 20 0 0 1-19-23"/>
 ${[[28,23],[107,19],[115,43],[55,11],[94,30],[42,42],[135,26],[14,51]].map(([x,y],i)=>`<path fill="#fff" transform="translate(${x} ${y}) scale(${i%3?.55:1})" d="M0 -5Q0 0 4 0Q0 0 0 5Q0 0 -4 0Q0 0 0 -5"/>`).join('')}`:`
 <circle fill="#ffffe9" cx="78" cy="55" r="21"/><g fill="none" stroke="#fff8d7" opacity=".65"><circle cx="78" cy="55" r="27"/><circle cx="78" cy="55" r="33"/></g>
 <path d="M15 28q6 0 8 4 2-4 8-5M34 19q4 0 6 3 2-3 6-3M38 36q3 0 5 3 1-3 5-3" stroke="#8f532d" stroke-width="1.4" fill="none"/>`}
 <path fill="${far}" d="M0 42L36 53 55 64 78 59 94 61 129 45 180 58 227 36V112H0"/>
 <path fill="${hill}" d="M0 53Q39 59 51 69T112 65L152 56 234 80V112H0"/>
 <path fill="${ridge}" d="M0 62Q56 96 125 73T219 75V112H0"/>
 <path fill="${tree}" d="M0 74Q38 96 85 92T192 78V112H0"/>
 <g fill="${near}">${[9,18,28,34,46,126,136,142].map((x,i)=>`<use href="#${id}pine" transform="translate(${x} ${i<5?84+i*4:96}) scale(${[1.6,1,.85,.5,.6,.7,1.3,.8][i]})"/>`).join('')}
 <path d="M0 74Q43 104 93 102T212 90V112H0"/></g>
 <path fill="url(#${id}fade)" d="M0 0h360v112H0z"/></svg>`
}
export const rosaryIcon=[...Array.from({length:10},(_,i)=>{
 const t=(i+1)*Math.PI*2/11
 return ['circle',{cx:12+8.4*Math.sin(t),cy:10.5+8*Math.cos(t),r:1.6}]
}),['path',{d:'M12 17v3m-2 2 2-2 2 2'}]]
// One continuous strand, with a gold spacer after each group of eleven.
export function rosary(){
 const points=Array.from({length:33},(_,i)=>{
  const t=(i+1)*Math.PI*2/34
  return [95+57*Math.sin(t),79+54*Math.cos(t)]
 })
 return `<svg class="rosary" viewBox="0 0 218 196" aria-hidden="true">
 <defs>
 <radialGradient id="jade" cx=".3" cy=".21" r=".8"><stop stop-color="#bce8cf"/><stop offset=".17" stop-color="#67ac93"/><stop offset=".52" stop-color="#26786b"/><stop offset=".88" stop-color="#064a42"/><stop offset="1" stop-color="#176453"/></radialGradient>
 <linearGradient id="brass"><stop stop-color="#9e6325"/><stop offset=".38" stop-color="#ffe8a4"/><stop offset=".68" stop-color="#d29447"/><stop offset="1" stop-color="#8c4a13"/></linearGradient>
 <filter id="drop" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="2" dy="4" stdDeviation="2.8" flood-color="#083d30" flood-opacity=".23"/></filter>
 </defs>
 <g transform="rotate(-36 95 79)" filter="url(#drop)">
 <ellipse cx="95" cy="79" rx="57" ry="54" stroke="#a17844" stroke-width="2.5" fill="none"/>
 ${points.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="5.35" fill="url(#${i===10||i===22?'brass':'jade'})"/>`).join('')}
 <path d="M95 132q-2 14 14 25" stroke="#b57b2e" stroke-width="4" fill="none"/>
 <g transform="translate(95 133) rotate(-34)">
 <path d="M-5 -2q5 -6 10 0l-2 10q6 8-3 14-9-6-3-14z" fill="url(#brass)"/>
 <path d="M-4 22h8q10 29 39 46l-12 11Q-1 59-4 22" fill="#0d584a"/>
 ${Array.from({length:9},(_,i)=>`<path d="M${-4+i} 24q5 ${34-i} ${35+i*.5} 52" stroke="${i%2?'#31836c':'#144b42'}" stroke-width="1.4" fill="none"/>`).join('')}
 <path d="M-5 20h10l2 8H-4z" fill="url(#brass)"/>
 </g></g></svg>`
}
