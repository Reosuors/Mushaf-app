export const ADMIN_HTML = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>إدارة مصحف</title><link rel="stylesheet" href="admin.css"><script src="admin.js" defer></script><body><main><header><span class="mark" aria-hidden="true">م</span><div><small>لوحة المطوّر</small><h1>إدارة مصحف</h1></div><button id="logout" type="button" hidden>تسجيل الخروج</button></header>
<section id="login" class="panel" hidden><h2>دخول خاص</h2><p>اكتب رمز الدخول للوحة. مستخدمو التطبيق ما بيحتاجوا حساب.</p><form id="login-form"><label for="pin">رمز الدخول</label><input id="pin" type="password" inputmode="numeric" autocomplete="current-password" minlength="12" maxlength="24" required dir="ltr"><button class="primary">ادخل</button></form></section>
<p id="status" role="status" aria-live="polite"></p>
<div id="dashboard" hidden><nav aria-label="أقسام الإدارة"><button id="support-tab" type="button" aria-pressed="true">الدعم</button><button id="board-tab" type="button" aria-pressed="false">إشراف الختمات</button><button id="features-tab" type="button" aria-pressed="false">إدارة الميزات</button><button id="refresh" type="button">تحديث</button></nav><section id="content" class="content" aria-label="الملفات"></section></div>
<dialog id="confirm"><form method="dialog"><h2 id="confirm-title"></h2><p id="confirm-text"></p><div class="actions"><button value="cancel">إلغاء</button><button value="yes" class="danger">تأكيد</button></div></form></dialog></main></body></html>`;

export const ADMIN_CSS = `:root{color-scheme:dark;--bg:#100f0c;--panel:#1d1912;--line:#514229;--cream:#f6eedc;--muted:#cec1a5;--gold:#f1ce80;--red:#ffd3cf}*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:var(--bg);color:var(--cream);font:1rem/1.65 system-ui,sans-serif}main{max-width:1060px;margin:auto;padding:1rem 1rem 3rem}header{display:flex;align-items:center;gap:.85rem;padding:.75rem 0 1.25rem;border-bottom:1px solid var(--line);margin-bottom:1rem}.mark{display:grid;place-items:center;border:1px solid var(--line);width:52px;height:52px;border-radius:15px;color:var(--gold);background:var(--panel);font-size:1.6rem}small,.quiet{color:var(--muted)}h1,h2,h3,p{margin:0}h1{font-size:clamp(1.6rem,4vw,2.5rem);color:var(--gold);line-height:1.2}h2{font-size:1.26rem;color:var(--gold);margin-bottom:.4rem}h3{font-size:1rem;margin-bottom:.15rem}.panel,.tile{padding:1rem;border:1px solid var(--line);border-radius:14px;background:var(--panel)}.panel>p,.tile>p{margin-bottom:.65rem}.list,.thread{display:grid;gap:.7rem;margin-top:.7rem}.thread{margin-bottom:1rem}.toolbar,.actions,nav{display:flex;align-items:center;flex-wrap:wrap;gap:.55rem}nav{margin-bottom:1rem}button,input,textarea{font:inherit;color:inherit;border-radius:.6rem;border:1px solid var(--line);background:#2a2318}button{cursor:pointer;padding:.42rem .72rem;min-height:40px}button:hover{border-color:var(--gold)}button:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid var(--gold);outline-offset:2px}button:disabled{opacity:.55;cursor:wait}.primary,[aria-pressed=true]{background:var(--gold);color:#181105;border-color:var(--gold);font-weight:700}.danger{color:var(--red);border-color:#85554b}input,textarea{display:block;width:100%;margin:.4rem 0 .8rem;padding:.5rem .65rem}textarea{min-height:6rem;resize:vertical}#logout{margin-inline-start:auto}#status{min-height:1rem;margin:.65rem 0;color:var(--muted)}#status:empty{display:none}.columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:1rem}.entry{display:flex;gap:.75rem;align-items:flex-start}.entry div{min-width:0}.thumb{width:55px;height:55px;object-fit:cover;border-radius:.5rem}.attachment{display:block;max-width:min(100%,360px);max-height:420px;object-fit:contain;margin:.55rem 0;border-radius:.5rem}.message{padding:.6rem .75rem;border:1px solid var(--line);border-radius:.65rem;max-width:100%}.message.dev{background:#312614}.message p{white-space:pre-wrap;overflow-wrap:anywhere}.ticket-link[aria-current=true]{border-color:var(--gold)}.paging{margin-top:.7rem}.ticket-link{text-align:start;width:100%;display:block;overflow-wrap:anywhere}.muted{color:var(--muted);font-size:.84rem}dialog{max-width:min(440px,90vw);border:1px solid var(--line);border-radius:14px;background:var(--panel);color:var(--cream);padding:1rem}dialog::backdrop{background:#000a}dialog p{margin:.6rem 0 .9rem}@media(max-width:650px){.columns{grid-template-columns:1fr}main{padding-inline:.7rem}}`;

export const ADMIN_JS = String.raw`(() => {
'use strict';
const $=id=>document.getElementById(id), s={tab:'support',id:null,seq:0,pending:null,ticketPage:0,pages:{entries:0,flags:0,banned:0}};
const form=$('login-form'), confirmDialog=$('confirm'), content=$('content');
const info={invalid_pin:'الرمز مش صحيح.',try_later:'محاولات كثيرة، جرّب بعد شوي.',stale:'العنصر تغيّر. حدّث القائمة قبل ما تحاول مرة ثانية.',invalid:'تأكد من البيانات وحاول مرة ثانية.',invalid_image:'الصورة كبيرة أو صيغة الصورة غير مدعومة.',unavailable:'الخدمة مو متاحة حالياً.',not_found:'العنصر مو موجود أو انتهت مدته.'};
const reasons={abuse:'مضايقة أو كراهية',sexual:'محتوى جنسي أو غير لائق',impersonation:'انتحال',privacy:'انتهاك الخصوصية',spam:'رسائل مزعجة أو احتيال',other:'سبب آخر'};
function el(tag,text='',className='') { const e=document.createElement(tag); if(text)e.textContent=text;if(className)e.className=className;return e; }
function button(label,fn,style=''){const b=el('button',label,style);b.type='button';b.addEventListener('click',fn);return b;}
function stamp(ms){return Number.isFinite(ms)?new Intl.DateTimeFormat('ar',{dateStyle:'medium',timeStyle:'short'}).format(new Date(ms)):'';}
function note(txt=''){$('status').textContent=txt;}
function logged(inSession){$('login').hidden=inSession;$('dashboard').hidden=!inSession;$('logout').hidden=!inSession;if(!inSession){content.replaceChildren();s.id=null;s.pending=null;s.seq++;}}
async function api(path,data) {
 const r=await fetch('api/'+path,{cache:'no-store',credentials:'same-origin',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});
 const j=await r.json(); if(!r.ok||!j.ok){if(j.error==='login_required')logged(false);throw new Error(info[j.error]||'ما اكتملت العملية. حاول مرة ثانية.');}return j;
}
async function protectedLogin(pin){
 if(!/^\d{12,24}$/.test(pin.trim()))throw new Error('أدخل الرمز بالأرقام فقط.');
 if(!globalThis.crypto?.subtle)throw new Error('افتح الرابط الآمن HTTPS.');
 const {salt}=await api('challenge'), bytes=Uint8Array.from(salt.match(/../g),n=>parseInt(n,16));
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin.trim()),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes,iterations:100000},key,256);
 return api('login',{proof:Array.from(new Uint8Array(bits),n=>n.toString(16).padStart(2,'0')).join('')});
}
function image(src,kind){const im=el('img','',kind);im.src=src;im.alt='صورة مرفقة';im.loading='lazy';return im;}
function supportImage(src){
 const figure=el('div'), img=image(src,'attachment');
 const error=el('p','الصورة ما تحمّلت.','muted'), retry=button('إعادة تحميل الصورة',()=>{error.hidden=true;retry.hidden=true;img.hidden=false;img.src=src+'?retry='+Date.now();});
 error.hidden=true;retry.hidden=true;img.addEventListener('error',()=>{img.hidden=true;error.hidden=false;retry.hidden=false;});
 figure.append(img,error,retry);return figure;
}
async function prepareReplyFile(file){
 if(!file || file.size>15_000_000)throw new Error('اختار صورة حجمها أقل من 15 ميغابايت.');
 const objectUrl=URL.createObjectURL(file);
 try {
  const img=await new Promise((ok,fail)=>{const x=new Image();x.onload=()=>ok(x);x.onerror=()=>fail(new Error('ما قدرنا نقرأ الصورة.'));x.src=objectUrl;});
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>45_000_000)throw new Error('الصورة كبيرة كتير. جرّب نسخة أصغر.');
  let scale=Math.min(1,1400/Math.max(img.naturalWidth,img.naturalHeight));
  for(let i=0;i<5;i++){
   const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
   const ctx=c.getContext('2d');if(!ctx)break;ctx.fillStyle='#ffffff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
   for(const q of [.82,.65,.5]){const data=c.toDataURL('image/jpeg',q);const s=data.split(',')[1];if(s && s.length<=800000)return {url:data,data:s};}
   scale*=.75;
  }
  throw new Error('ما قدرنا نصغّر الصورة كفاية. جرّب صورة أصغر.');
 } finally {URL.revokeObjectURL(objectUrl);}
}
function photo(src){return typeof src==='string'&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(src)?image(src,'thumb'):null;}
async function confirmAction(title,text){$('confirm-title').textContent=title;$('confirm-text').textContent=text;confirmDialog.returnValue='cancel';confirmDialog.showModal();return new Promise(ok=>confirmDialog.addEventListener('close',()=>ok(confirmDialog.returnValue==='yes'),{once:true}));}
async function moderate(action,v){
 const words={approve:['نشر البطاقة','رح تظهر البطاقة للجميع.'],remove:['إزالة البطاقة','رح تنشال البطاقة من اللوحة. بيقدر صاحبها يقدّم بطاقة جديدة للمراجعة.'],ban:['حظر الجهاز','رح تنشال البطاقة ويتمنع نفس الجهاز من النشر حتى تفك الحظر.'],unban:['فك حظر الجهاز','بيقدر الجهاز يرسل بطاقة جديدة للمراجعة.'],dismiss:['إغلاق البلاغ','ما رح تتغير البطاقة العامة.']};
 if(!await confirmAction(...words[action]))return;
 try{await api('board',{action,id:v.id,updatedAt:v.updated_at});s.pages={entries:0,flags:0,banned:0};await load();note('تم حفظ التغيير.');}catch(e){note(e.message);}
}
function boardEntry(v){const entry=el('article','','tile entry'), img=photo(v.photo),body=el('div');if(img)entry.append(img);
 body.append(el('h3',v.name||'البطاقة مش متاحة'),el('p',(v.approved?'منشورة':'بانتظار المراجعة')+' · '+String(v.khatmas??'')+' ختمات · '+String(v.ayahs??'')+' آيات','muted'));
 const actions=el('div','','actions');if(!v.approved)actions.append(button('نشر البطاقة',()=>moderate('approve',v),'primary'));actions.append(button('إزالة',()=>moderate('remove',v),'danger'),button('حظر الجهاز',()=>moderate('ban',v),'danger'));body.append(actions);entry.append(body);return entry;
}
function group(label,list,render,empty){const box=el('section','','panel');box.append(el('h2',label));const items=el('div','','list');if(!list.length)items.append(el('p',empty,'quiet'));else for(const v of list)items.append(render(v));box.append(items);return box;}
function paging(box,page,more,move){if(page===0&&!more)return box;const nav=el('div','','actions paging');if(page>0)nav.append(button('السابق',()=>move(page-1)));nav.append(el('small','صفحة '+(page+1)));if(more)nav.append(button('التالي',()=>move(page+1)));box.append(nav);return box;}
async function showBoard(seq){const j=await api('board?'+new URLSearchParams(s.pages));if(seq!==s.seq)return;const cols=el('div','','columns');const left=el('div','','list');const paginate=(node,key)=>paging(node,s.pages[key],j.more[key],page=>{s.pages[key]=page;load();});
 left.append(paginate(group('بلاغات الختمات',j.flags,v=>{const tile=el('article','','tile');tile.append(el('h3',v.name||'بطاقة أُزيلت'), el('p',(v.kind==='profile'?'الناشر':'البطاقة')+' · '+(reasons[v.reason]||'')+' · '+stamp(v.created_at),'muted'));
 const img=photo(v.photo);if(img)tile.append(img);const acts=el('div','','actions');acts.append(button('إغلاق البلاغ',()=>moderate('dismiss',v)));if(v.updated_at)acts.append(button('إزالة البطاقة',()=>moderate('remove',{id:v.target_id,updated_at:v.updated_at}),'danger'),button('حظر الجهاز',()=>moderate('ban',{id:v.target_id,updated_at:v.updated_at}),'danger'));tile.append(acts);return tile;},'ما في بلاغات مفتوحة.'),'flags'));
 left.append(paginate(group('الأجهزة المحظورة',j.banned,v=>{const row=el('div','','toolbar');row.append(el('bdi',v.id.slice(0,12)),button('فك الحظر',()=>moderate('unban',v)));return row;},'ما في أجهزة محظورة.'),'banned'));
 cols.append(left,paginate(group('البطاقات',j.entries,boardEntry,'ما في بطاقات لعرضها.'),'entries'));content.replaceChildren(cols);
}
async function showSupport(seq){const j=await api('tickets?page='+s.ticketPage);if(seq!==s.seq)return;const cols=el('div','','columns'), list=group('البلاغات الواردة',j.tickets,v=>{const b=button('',()=>{s.id=v.id;s.pending=null;load();},'ticket-link');b.setAttribute('aria-current',String(s.id===v.id));b.append(el('strong',v.section),el('p',v.preview||(v.attachment?'صورة مرفقة':'بلاغ'),'muted'),el('small',stamp(v.lastAt)+(v.lastFrom==='dev'?' · تم الرد':' · بانتظار الرد')));return b;},'ما في بلاغات حالياً.');
 const panel=el('section','','panel');cols.append(paging(list,s.ticketPage,j.more,page=>{s.ticketPage=page;load();}),panel);content.replaceChildren(cols);
 if(!s.id){panel.append(el('h2','محادثة الدعم'),el('p','اختار بلاغ من القائمة لتشوف الرسائل وترد.','quiet'));return;}
 const {ticket:t}=await api('tickets/'+s.id);if(seq!==s.seq)return;panel.append(el('h2',t.section),el('p',t.platform+' · '+t.version+' · #'+t.id.slice(0,8),'muted'));
 const messages=el('div','','thread');t.msgs.forEach(m=>{const box=el('div','','message '+(m.from==='dev'?'dev':''));box.append(el('small',(m.from==='dev'?'ردّك':'المستخدم')+' · '+stamp(m.at)));if(m.text)box.append(el('p',m.text));if(Number.isInteger(m.photo))box.append(supportImage('api/tickets/'+t.id+'/photo/'+m.photo));messages.append(box);});panel.append(messages);
 const reply=el('form'), label=el('label','ردّ داخل التطبيق'), input=el('textarea');input.id='reply-text';label.htmlFor=input.id;input.maxLength=2000;if(s.pending?.id===t.id)input.value=s.pending.text;
 let attached=s.pending?.id===t.id && s.pending.image?{url:'data:image/jpeg;base64,'+s.pending.image,data:s.pending.image}:null, selecting=false;
 const pick=el('input');pick.type='file';pick.accept='image/*';pick.id='reply-image'; const pickLabel=el('label','إرفاق صورة (اختياري)');pickLabel.htmlFor=pick.id;const preview=el('div','','reply-attachment');
 const send=el('button','أرسل الرد','primary');reply.append(label,input,pickLabel,pick,preview,send);panel.append(reply);
 const repaint=()=>{preview.replaceChildren();if(attached)preview.append(image(attached.url,'attachment'),button('إزالة الصورة',()=>{attached=null;pick.value='';repaint();}));};repaint();
 pick.addEventListener('change',async()=>{const file=pick.files?.[0];if(!file)return;selecting=true;send.disabled=true;try{attached=await prepareReplyFile(file);repaint();note();}catch(e){attached=null;repaint();note(e.message);}finally{selecting=false;send.disabled=false;}});
 reply.addEventListener('submit',async(ev)=>{ev.preventDefault();const text=input.value.trim(), picture=attached?.data||null;if(selecting||send.disabled)return;if(!text&&!picture){note('اكتب رد أو أرفق صورة.');return;}send.disabled=true;input.readOnly=true;pick.disabled=true;
 if(!s.pending||s.pending.id!==t.id||s.pending.text!==text||s.pending.image!==picture){const r=crypto.getRandomValues(new Uint8Array(16));s.pending={id:t.id,text,image:picture,requestId:Array.from(r,x=>x.toString(16).padStart(2,'0')).join('')};}
 try{const r=await api('tickets/'+t.id,s.pending);s.pending=null;attached=null;await load();note(r.notified===false?'حُفظ الرد بالتطبيق لكن تعذّر إشعار تيليغرام.':'حُفظ الرد داخل التطبيق.');}catch(e){note(e.message);}finally{send.disabled=false;input.readOnly=false;pick.disabled=false;}
 });
}
async function showFeatures(seq){
 const j=await api('features');if(seq!==s.seq)return;
 const panel=el('section','','panel');panel.append(el('h2','إدارة الميزات'),el('p','أوقف ميزة محددة وقت العطل ورجّع شغّلها بعد الإصلاح. القرآن الأساسي واللوحة الخاصة ما بيتوقفوا.','quiet'));
 const rows=el('div','','list');
 for(const [key,item] of Object.entries(j.catalog)){
  const paused=j.paused[key]===true,row=el('article','','tile');row.append(el('h3',item.label),el('p',item.detail,'muted'),el('p',paused?'متوقفة مؤقتاً':'شغّالة','quiet'));
  row.append(button(paused?'تشغيل الميزة':'إيقاف الميزة',async()=>{
    if(!await confirmAction(paused?'تشغيل '+item.label:'إيقاف '+item.label,paused?'سيُعاد تفعيل هذه الميزة.':'ستتوقف هذه الميزة فقط. يمكنك تشغيلها من هنا متى أردت.'))return;
    try{await api('features',{key,paused:!paused});await load();note(paused?'تم تشغيل الميزة.':'تم إيقاف الميزة.');}catch(e){note(e.message);}
  },paused?'primary':'danger'));rows.append(row);
 }
 panel.append(rows);content.replaceChildren(panel);
}
async function load(){const seq=++s.seq;note('جارِ التحديث…');try{if(s.tab==='board')await showBoard(seq);else if(s.tab==='features')await showFeatures(seq);else await showSupport(seq);if(seq===s.seq)note();}catch(e){if(seq===s.seq)note(e.message);}}
function tab(next){s.tab=next;$('board-tab').setAttribute('aria-pressed',String(next==='board'));$('support-tab').setAttribute('aria-pressed',String(next==='support'));$('features-tab').setAttribute('aria-pressed',String(next==='features'));load();}
$('features-tab').onclick=()=>tab('features');$('board-tab').onclick=()=>tab('board');$('support-tab').onclick=()=>tab('support');$('refresh').onclick=()=>load();
$('logout').onclick=async()=>{try{await api('logout',{});logged(false);note('طلعت من لوحة التحكم.');}catch(e){note(e.message);}};
form.addEventListener('submit',async(e)=>{e.preventDefault();const b=form.querySelector('button');if(b.disabled)return;b.disabled=true;try{await protectedLogin($('pin').value.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)));$('pin').value='';logged(true);await load();}catch(x){note(x.message);}finally{b.disabled=false;}});
api('session').then(()=>{logged(true);load();}).catch(()=>logged(false));
})();`;
