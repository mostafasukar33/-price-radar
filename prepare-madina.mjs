// Only the verified large blue Hafs edition has these object numbers and page offsets.
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
const source='https://archive.org/download/UAZRAQMADINAHLARGHAFS/AZRAQ__MADINAH_LARG__HAFS.pdf'
const digest='50ce8cba7223e45058210e01c4d9cb5e6d5d31de9e2b79e4df0170426bbcf79f'
const cache='node_modules/.cache/blue-large.pdf'
const file=process.env.MADINA_PDF||cache

async function prepare(){
 let pdf
 if(process.env.MADINA_PDF||existsSync(file))pdf=readFileSync(file)
 else{
  try{
   const response=await fetch(source,{signal:AbortSignal.timeout(300000)})
   if(!response.ok)throw Error('HTTP '+response.status)
   pdf=Buffer.from(await response.arrayBuffer())
  }catch(error){
   console.warn('Madina download failed. Using Internet Archive images directly.',error.message)
   return
  }
 }
 if(createHash('sha256').update(pdf).digest('hex')!==digest)throw Error('Unexpected Madina PDF checksum')
 if(!existsSync(cache)){
  mkdirSync('node_modules/.cache',{recursive:true})
  writeFileSync(cache,pdf)
 }
 mkdirSync('public/madina',{recursive:true})
 // Each Quran page is one embedded 750 × 1075 JPEG. Skip the front matter
 // and stop before the closing prayer. Copy the streams without re-encoding.
 let pos=0
 for(let page=1;page<=604;page++){
  const prefix='\r'+(8+4*page)+' 0 obj<</Subtype/Image/Length '
  const object=pdf.indexOf(prefix,pos)
  const start=pdf.indexOf('stream\r\n',object)+8
  const length=parseInt(pdf.toString('ascii',object+prefix.length,start),10)
  const jpg=pdf.subarray(start,start+length)
  if(object<pos||jpg.readUInt16BE(0)!==0xffd8||jpg.readUInt16BE(length-2)!==0xffd9)
   throw Error('Invalid image for page '+page)
  writeFileSync('public/madina/'+page+'.jpg',jpg)
  pos=start+length
 }
 console.log('Prepared 604 original Madina pages')
}
await prepare()
