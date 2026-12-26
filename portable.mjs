// Export a self-contained copy for readers who don't have a web server.
import {readFileSync,writeFileSync} from 'node:fs'
const text=file=>readFileSync(file,'utf8')
const asset=(file,type='image/svg+xml')=>'data:'+type+';base64,'+readFileSync('dist/'+file).toString('base64')
const html=text('dist/index.html')
const script=text('dist/'+html.match(/src="(.+?\.js)"/)[1]).replaceAll('./mark.svg',asset('mark.svg'))
const css=text('dist/'+html.match(/href="(.+?\.css)"/)[1])
.replace(/url\(\.\/([^)]*\.woff2)\)/g,(_,file)=>'url('+asset('assets/'+file,'font/woff2')+')')
.replace('../garden.svg',asset('garden.svg'))
const licenses=['@fontsource/amiri','@fontsource-variable/alexandria','@fontsource/amiri-quran','lucide','quran-meta','quran-json'].map(name=>text('node_modules/'+name+'/LICENSE'+(name==='quran-json'?'.txt':''))).join('\n')
writeFileSync('dist/rafiq.html',html.slice(0,html.indexOf('<script')).replace('./mark.svg',asset('mark.svg'))+
 '<style>'+css+'</style></head><body><div id="app"></div><dialog></dialog><script type="module">'+script+'</script></body></html>\n<!-- '+licenses.replaceAll('--','—')+' -->')
