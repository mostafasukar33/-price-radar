// مواعيد الصلاة: بتتحسب على الجهاز نفسه (وعلى السيرفر للإشعارات) بنفس الكود ده
import {PrayerTimes,Coordinates,CalculationMethod} from 'adhan'
export const prayers=['الفجر','الظهر','العصر','المغرب','العشاء']
const keys=['fajr','dhuhr','asr','maghrib','isha']
export const methods={
 Egyptian:'الهيئة المصرية العامة للمساحة',UmmAlQura:'أم القرى (السعودية)',MuslimWorldLeague:'رابطة العالم الإسلامي',
 Dubai:'الإمارات',Kuwait:'الكويت',Qatar:'قطر',Turkey:'تركيا',Karachi:'كراتشي',NorthAmerica:'أمريكا الشمالية',Singapore:'سنغافورة'
}
const zones={
 'Africa/Cairo':'Egyptian','Africa/Khartoum':'Egyptian','Africa/Tripoli':'Egyptian','Asia/Beirut':'Egyptian','Asia/Damascus':'Egyptian',
 'Asia/Riyadh':'UmmAlQura','Asia/Aden':'UmmAlQura','Asia/Dubai':'Dubai','Asia/Muscat':'Dubai','Asia/Kuwait':'Kuwait','Asia/Qatar':'Qatar','Asia/Bahrain':'Qatar',
 'Europe/Istanbul':'Turkey','Asia/Karachi':'Karachi','Asia/Kolkata':'Karachi','Asia/Dhaka':'Karachi','Asia/Singapore':'Singapore','Asia/Kuala_Lumpur':'Singapore','Asia/Jakarta':'Singapore'
}
export const pickMethod=(method,tz)=>methods[method]?method:zones[tz]||(tz?.startsWith('America/')?'NorthAmerica':'MuslimWorldLeague')
export const cities=[
 ['القاهرة',30.0444,31.2357],['الجيزة',30.0131,31.2089],['الإسكندرية',31.2001,29.9187],['بنها',30.4660,31.1848],['شبين الكوم',30.5526,31.0090],['طنطا',30.7865,31.0004],
 ['المنصورة',31.0409,31.3785],['الزقازيق',30.5877,31.5020],['دمنهور',31.0341,30.4682],['كفر الشيخ',31.1107,30.9388],['دمياط',31.4165,31.8133],['بورسعيد',31.2653,32.3019],
 ['الإسماعيلية',30.5965,32.2715],['السويس',29.9668,32.5498],['العريش',31.1316,33.7984],['شرم الشيخ',27.9158,34.3300],['الغردقة',27.2579,33.8116],['الفيوم',29.3084,30.8428],
 ['بني سويف',29.0661,31.0994],['المنيا',28.0871,30.7618],['أسيوط',27.1810,31.1837],['سوهاج',26.5591,31.6957],['قنا',26.1551,32.7160],['الأقصر',25.6872,32.6396],
 ['أسوان',24.0889,32.8998],['مرسى مطروح',31.3543,27.2373],['الخارجة',25.4390,30.5586],['العاشر من رمضان',30.2964,31.7463],['المحلة الكبرى',30.9697,31.1669],
 ['مكة',21.4225,39.8262],['المدينة المنورة',24.4672,39.6111],['الرياض',24.7136,46.6753],['جدة',21.4858,39.1925],['الدمام',26.4207,50.0888],
 ['دبي',25.2048,55.2708],['أبوظبي',24.4539,54.3773],['الكويت',29.3759,47.9774],['الدوحة',25.2854,51.5310],['المنامة',26.2285,50.5860],['مسقط',23.5880,58.3829],
 ['عمّان',31.9539,35.9106],['القدس',31.7683,35.2137],['بيروت',33.8938,35.5018],['بغداد',33.3152,44.3661],['الخرطوم',15.5007,32.5599],['طرابلس',32.8872,13.1913],
 ['تونس',36.8065,10.1815],['الجزائر',36.7538,3.0588],['الدار البيضاء',33.5731,-7.5898],['إسطنبول',41.0082,28.9784]
]
export function distance(a,b){
 const r=Math.PI/180,x=(b.lon-a.lon)*r*Math.cos((a.lat+b.lat)/2*r),y=(b.lat-a.lat)*r
 return Math.hypot(x,y)*6371
}
export function nearest(lat,lon){
 const [d,name]=cities.map(([name,a,b])=>[distance({lat,lon},{lat:a,lon:b}),name]).sort((a,b)=>a[0]-b[0])[0]
 return d<8?name:d<60?'قرب '+name:'موقعك الحالي'
}
// ymd = [سنة، شهر، يوم] في المكان نفسه
export function times(ymd,loc,method,tz){
 const t=new PrayerTimes(new Coordinates(loc.lat,loc.lon),new Date(ymd[0],ymd[1]-1,ymd[2]),CalculationMethod[pickMethod(method,tz)]())
 return {list:keys.map(k=>t[k]),sunrise:t.sunrise}
}
export function localYmd(ms,tz){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:tz,year:'numeric',month:'numeric',day:'numeric'}).formatToParts(ms).map(x=>[x.type,+x.value]))
 return [p.year,p.month,p.day]
}
// كل تنبيهات الجهاز بعد «from» لحد «to» بالترتيب
const MIN=60000
export function events(dev,from,to){
 const out=[]
 for(let d=from-864e5;d<=to+864e5;d+=864e5){
 const {list}=times(localYmd(d,dev.tz),dev,dev.method,dev.tz)
 if(dev.pray)list.forEach((t,i)=>out.push({at:+t,kind:'pray',i}))
 if(dev.dhikr)out.push({at:+list[0]+30*MIN,kind:'dhikr',i:0},{at:+list[2]+30*MIN,kind:'dhikr',i:1})
 }
 return out.filter(e=>Number.isFinite(e.at)&&e.at>from&&e.at<=to).sort((a,b)=>a.at-b.at)
}
export function message(e,dev){
 const time=new Date(e.at).toLocaleTimeString('ar-EG-u-nu-latn',{timeZone:dev.tz,hour:'numeric',minute:'2-digit'})
 if(e.kind==='dhikr')return {title:e.i?'أذكار المساء':'أذكار الصباح',body:'وقتها دلوقتي. دقايق بسيطة وتخلّصها.',hash:'#dhikr'+e.i,tag:'dhikr'}
 const friday=e.i===1&&new Date(e.at).toLocaleDateString('en-US',{timeZone:dev.tz,weekday:'short'})==='Fri'
 return {title:'حان الآن وقت '+(friday?'صلاة الجمعة':'صلاة '+prayers[e.i]),body:time+(dev.name?' · '+dev.name:''),hash:'#home',tag:'pray'}
}
