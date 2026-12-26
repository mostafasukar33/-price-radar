import {VitePWA} from 'vite-plugin-pwa'
export default {
  base:'./',
  plugins:[VitePWA({
    registerType:'autoUpdate',
    workbox:{globPatterns:['**/*.{js,css,html,svg,woff2,png}'],maximumFileSizeToCacheInBytes:4000000},
    manifest:{name:'رفيق | وِردك اليومي',short_name:'رفيق',lang:'ar',dir:'rtl',theme_color:'#105449',background_color:'#faf9f4',icons:[192,512].map(n=>({src:'mark-'+n+'.png',sizes:n+'x'+n,type:'image/png'}))}
  })]
}
