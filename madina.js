// These scans include marginal signs outside the main frame. All coordinates
// are in the original 750 × 1075 image. Only empty paper is outside the viewport.
const wide=new Set([
 5,7,9,11,14,17,19,22,24,27,29,32,34,37,39,42,44,46,49,51,
 54,56,59,62,64,67,69,72,74,77,79,82,84,87,89,92,94,97,100,102,
 104,106,109,112,114,117,119,121,124,126,129,132,134,137,140,142,144,146,148,151,
 154,156,158,162,164,167,170,173,175,176,177,179,182,184,187,189,192,194,196,199,
 201,204,206,209,212,214,217,219,222,224,226,228,231,233,236,238,242,244,247,249,
 251,252,254,256,259,262,264,267,270,272,275,277,280,282,284,287,289,292,293,295,
 297,299,302,304,306,309,312,315,317,319,322,324,326,329,332,334,336,339,341,342,
 344,347,350,352,354,356,359,362,364,365,367,369,371,374,377,379,382,384,386,389,
 392,394,396,399,402,404,407,410,413,415,416,418,420,422,425,426,429,431,433,436,
 439,442,443,444,446,449,451,454,456,459,462,464,467,469,472,474,477,479,480,482,
 484,486,488,491,493,496,499,502,505,507,510,513,515,517,519,522,524,526,528,529,
 531,534,536,539,542,544,547,550,553,554,558,560,562,564,566,567,569,572,575,577,
 578,579,582,585,587,588,589,591,594,596,598,600,
])
export async function showPrint(sheet,page){
 const img=new Image()
 img.alt=''
 img.draggable=false
 img.referrerPolicy='no-referrer'
 img.fetchPriority=sheet.dataset.step==='0'?'high':'low'
 const local=__LOCAL_MADINA__&&location.protocol!=='file:'
 img.src=local?'./madina/'+page+'.jpg':
  'https://archive.org/download/UAZRAQMADINAHLARGHAFS/page/n'+(page+2)+'_w1300.jpg'
 const area=sheet.querySelector('.pagearea')
 // Keep the local text available to assistive technology and on slow connections.
 sheet.classList.add('scan','loadingPrint')
 const message=document.createElement('small')
 message.className='printStatus'
 message.textContent='تحميل صفحة '+page+'…'
 sheet.append(message)
 const slow=setTimeout(()=>{
  message.remove()
  sheet.classList.remove('loadingPrint')
 },1000)
 try{
  await img.decode()
  if(!area.isConnected||area.scrollTop>0)return
  const x=page<=2?37:wide.has(page)?45:76
  const y=wide.has(page)?45:68
  const w=750-2*x,h=1075-2*y
  const frame=document.createElement('div')
  frame.className='print'
  frame.style.setProperty('--ratio',w/h)
  img.style.width=75000/w+'%'
  img.style.left=-100*x/w+'%'
  img.style.top=-100*y/h+'%'
  frame.append(img)
  sheet.append(frame)
  sheet.classList.add('printed')
 }catch{
  sheet.dataset.fallback='true'
 }finally{
  clearTimeout(slow)
  message.remove()
  sheet.classList.remove('loadingPrint')
 }
}
