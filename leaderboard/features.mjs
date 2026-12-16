const PREFIX='mushaf:f:';
export const CATALOG=Object.freeze({
  board_publishing:{label:'نشر بطاقات الختمات',detail:'يوقف النشر والتعديل فقط. تظل القراءة والإبلاغ وإزالة بطاقتك متاحة، حتى بالإصدارات القديمة.'},
  support_intake:{label:'استقبال بلاغات الدعم',detail:'يوقف الإرسال والمتابعة من تطبيق المستخدم. تظل البلاغات السابقة وردود الإدارة متاحة، حتى بالإصدارات القديمة.'},
  recitation_voice:{label:'التسميع بالميكروفون',detail:'يوقف خيار الميكروفون في الإصدارات الجديدة، ويترك اختبار الحفظ بالكتابة.'},
  live_prayer:{label:'جلب مواقيت الصلاة عبر الإنترنت',detail:'في الإصدارات الجديدة، يُستخدم الحساب المحلي بدل البحث عبر الإنترنت. تبقى المواقيت متاحة.'},
  app_support:{label:'خيارات دعم التطبيق والدفع',detail:'يخفي خيارات بدء دفع جديد من الإصدارات المتوافقة؛ لا يلغي دفعة بدأت، ولا يوقف بلاغات الدعم.'},
});
const KEYS=Object.keys(CATALOG);
export async function featureState(db){
 const {results}=await db.prepare("SELECT key,value FROM kv WHERE key GLOB 'mushaf:f:*'").bind().all();
 const lookup=new Map(results.map(r=>[r.key,r.value]));
 return Object.fromEntries(KEYS.map(key=>[key,lookup.get(PREFIX+key)==='pause']));
}
export async function featurePaused(db,key){
 return (await db.prepare('SELECT value FROM kv WHERE key=?').bind(PREFIX+key).first())?.value==='pause';
}
export async function setFeature(db,key,paused){
 if(!Object.hasOwn(CATALOG,key)||typeof paused!=='boolean')return false;
 // Persistent administrative flags never age out with support tickets.
 await db.prepare('INSERT INTO kv(key,value,expires_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,expires_at=excluded.expires_at')
  .bind(PREFIX+key,paused?'pause':'on',Number.MAX_SAFE_INTEGER).run();
 return true;
}
