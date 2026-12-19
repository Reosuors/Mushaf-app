import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
const {code}=transformSync(readFileSync(new URL('../src/utils/prayerClock.ts', import.meta.url),'utf8'),{loader:'ts',format:'esm'});
const { validPrayerZone, prayerCivilDay, prayerZoneOffset, prayerInstant, addPrayerDays, prayerEvents, prayerCountdown }=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));

test('the selected location determines prayer date and instant independently of the device locale',()=>{
 const t=Date.parse('2026-07-01T00:30:00Z');
 assert.equal(prayerCivilDay(t,'America/Los_Angeles'),'2026-06-30');
 assert.equal(prayerCivilDay(t,'Asia/Riyadh'),'2026-07-01');
 assert.equal(prayerInstant('2026-07-01','05:30','Europe/London'),Date.parse('2026-07-01T04:30:00Z'));
 assert.equal(prayerInstant('2026-12-01','05:30','Europe/London'),Date.parse('2026-12-01T05:30:00Z'));
 assert.equal(prayerZoneOffset(t,'Asia/Kathmandu'),345);
 assert.equal(validPrayerZone('Clock/Unknown'),false);
 assert.equal(addPrayerDays('2026-12-31',1),'2027-01-01');
});

test('DST gaps fail closed, repeated times use the first occurrence, and API ISO times carry an offset',()=>{
 assert.equal(prayerInstant('2026-03-29','01:30','Europe/London'),null);
 assert.equal(prayerInstant('2026-10-25','01:30','Europe/London'),Date.parse('2026-10-25T00:30:00Z'));
 assert.equal(prayerInstant('2026-10-25','2026-10-25T01:30:00+00:00','Europe/London'),Date.parse('2026-10-25T01:30:00Z'));
});

test('after Isha the countdown uses the actual provided tomorrow Fajr, never copies today',()=>{
 const zone='Europe/London';
 const today=prayerEvents({day:'2026-07-01',zone,timings:{Fajr:'04:00',Isha:'22:00'}});
 const tomorrow=prayerEvents({day:'2026-07-02',zone,timings:{Fajr:'04:04'}});
 const now=Date.parse('2026-07-01T22:00:00Z');
 assert.equal(prayerCountdown(now,today),null);
 const result=prayerCountdown(now,[...today,...tomorrow]);
 assert.equal(result.next.key,'Fajr');assert.equal(result.next.day,'2026-07-02');assert.equal(result.minutes,304);
});
