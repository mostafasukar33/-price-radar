import {VitePWA} from 'vite-plugin-pwa'
export default {
  base:'./',
  plugins:[VitePWA({
    registerType:'autoUpdate',
    workbox:{globPatterns:['**/*.{js,css,html,svg,woff2,png}'],maximumFileSizeToCacheInBytes:4000000,importScripts:['push.js'],globIgnores:['push.js','rafiq.html'],navigateFallbackDenylist:[/^\/api\//],
      runtimeCaching:[{urlPattern:/^https:\/\/verses\.quran\.foundation\/fonts\//,handler:'CacheFirst',options:{cacheName:'mushaf-fonts',cacheableResponse:{statuses:[200]}}}]},
    manifest:{name:'رفيق | وِردك اليومي',short_name:'رفيق',id:'/',start_url:'./',display:'standalone',lang:'ar',dir:'rtl',theme_color:'#105449',background_color:'#faf9f4',icons:[192,512].map(n=>({src:'mark-'+n+'.png',sizes:n+'x'+n,type:'image/png'}))}
  })]
}
