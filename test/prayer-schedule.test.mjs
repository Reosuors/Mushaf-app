import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
const bundle=buildSync({stdin:{contents:"export * from './src/utils/prayerSchedule';export * from './src/utils/prayerClock';",resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node'}).outputFiles[0].text;
const {offlinePrayerPlace,loadPrayerBundle,localPrayerSchedule,prayerCountdown,placeZone,clockLabel,prayerCivilDay}=await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'));

const london={city:'London',country:'United Kingdom'};
const get=(events,key)=>events.find(e=>e.key===key);

test('known places have locally validated geographic zones without reusing Mecca or the handset zone',()=>{
 assert.equal(offlinePrayerPlace(london).zone,'Europe/London');
 assert.equal(offlinePrayerPlace({city:'Riyadh',country:'Saudi Arabia'}).zone,'Asia/Riyadh');
 assert.equal(offlinePrayerPlace({city:'London',country:'Canada'}),null);
 assert.equal(offlinePrayerPlace({city:'Tripoli',country:''}),null);
 assert.equal(offlinePrayerPlace({city:'Tripoli',country:'Lebanon'}),null);
 assert.equal(offlinePrayerPlace({city:'Unknown',country:'United Kingdom'}),null);
 assert.equal(placeZone({lat:27.7172,lng:85.324}),'Asia/Kathmandu');
 assert.equal(offlinePrayerPlace({city:'Near a boundary',country:'',coords:{lat:41.90,lng:-87.75,accuracy:900000}}),null);
});

test('local astronomical estimates use supplied Gregorian day, actual selected zone and requested Asr school',()=>{
 const saved=process.env.TZ;process.env.TZ='America/Los_Angeles';
 try {
  const place=offlinePrayerPlace(london);
  const a=localPrayerSchedule(place,'2026-07-01',3,0);
  const b=localPrayerSchedule(place,'2026-07-01',3,1);
  const winter=localPrayerSchedule(place,'2026-12-01',3,0);
  assert.equal(a.source,'estimate');
  assert(a.events.every(e=>prayerCivilDay(e.at,e.zone)==='2026-07-01'||(e.key==='Isha'&&prayerCivilDay(e.at,e.zone)==='2026-07-02')));
  assert(get(b.events,'Asr').at>get(a.events,'Asr').at);
  assert.equal(get(a.events,'Fajr').at,get(b.events,'Fajr').at);
  assert.notEqual(get(a.events,'Asr').time,clockLabel(get(a.events,'Asr').at,'UTC'));
  assert.equal(get(winter.events,'Asr').time,clockLabel(get(winter.events,'Asr').at,'UTC'));
  assert(get(localPrayerSchedule(place,'2026-07-01',12,0).events,'Fajr').at>get(a.events,'Fajr').at);
 } finally {if(saved===undefined) delete process.env.TZ; else process.env.TZ=saved;}
});

function aladhanFixture(url,opts={}) {
 const u=new URL(url),[dd,mm,yy]=u.pathname.split('/').at(-1).split('-'),day=`${yy}-${mm}-${dd}`;
 const method=Number(u.searchParams.get('method')),school=Number(u.searchParams.get('school'));
 const times={Fajr:dd==='02'?'02:16':'02:13',Sunrise:'04:40',Dhuhr:'13:01',Asr:school?'18:44':'17:33',Maghrib:'21:48',Isha:'23:26'};
 const offset=opts.wrongOffset?'+00:00':'+01:00';
 return Response.json({code:200,data:{timings:Object.fromEntries(Object.entries(times).map(([k,v])=>[k,`${day}T${v}:00${offset}`])),date:{readable:day,gregorian:{date:opts.wrongDate?'29-06-2026':`${dd}-${mm}-${yy}`}},meta:{timezone:opts.wrongZone?'Asia/Riyadh':'Europe/London',latitude:opts.wrongLocation?8:51.5074,longitude:-.1278,school:school?'HANAFI':'STANDARD',method:{id:method}}}});
}

test('live requests anchor today and tomorrow to the selected location, with the selected method/school',async()=>{
 const original=globalThis.fetch;const urls=[];globalThis.fetch=async (url)=>{urls.push(new URL(url));return aladhanFixture(url);};
 try {
  const now=Date.parse('2026-07-01T22:50:00Z');
  const b=await loadPrayerBundle(london,3,1,true,now,new AbortController().signal);
  assert.equal(b.today.source,'online');assert.equal(b.today.day,'2026-07-01');assert.equal(b.tomorrow.day,'2026-07-02');
  assert.equal(get(b.today.events,'Asr').time,'18:44');
  assert(urls.some(u=>u.pathname.endsWith('/02-07-2026')));
  assert(urls.every(u=>u.searchParams.get('school')==='1'&&u.searchParams.get('method')==='3'&&u.searchParams.get('iso8601')==='true'&&u.searchParams.get('timezonestring')==='Europe/London'));
  assert.equal(prayerCountdown(now,[...b.today.events,...b.tomorrow.events]).next.time,'02:16');
 } finally {globalThis.fetch=original;}
});

test('wrong date, geographic location, zone or ISO offset cannot masquerade as live times',async()=>{
 const original=globalThis.fetch;const now=Date.parse('2026-07-01T17:50:00Z');
 try {
  for(const bad of [{wrongDate:true},{wrongLocation:true},{wrongZone:true},{wrongOffset:true}]){
   globalThis.fetch=async (url)=>aladhanFixture(url,bad);
   const b=await loadPrayerBundle(london,3,0,true,now,new AbortController().signal);
   assert.equal(b.today.source,'estimate');
  }
  await assert.rejects(loadPrayerBundle({city:'Unknown',country:'United Kingdom'},3,0,false,now,new AbortController().signal),/location|time zone/i);
  const ctrl=new AbortController();ctrl.abort();
  await assert.rejects(loadPrayerBundle(london,3,0,false,now,ctrl.signal),/cancelled/i);
 } finally {globalThis.fetch=original;}
});
