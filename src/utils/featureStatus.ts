import { useEffect, useSyncExternalStore } from 'react';
import { DEPLOYED_SUPPORT_URL } from '../data/supportEndpoint';

export type FeatureName = 'board_publishing' | 'support_intake' | 'recitation_voice' | 'live_prayer' | 'app_support';
const keys: FeatureName[] = ['board_publishing','support_intake','recitation_voice','live_prayer','app_support'];
const staged = import.meta.env.DEV || import.meta.env.MODE === 'moderation-stage';
const origin = staged ? (import.meta.env.VITE_SUPPORT_URL as string | undefined) || '' : DEPLOYED_SUPPORT_URL;
const storageKey = 'mushaf_feature_pauses_v1';
function sanitized(v: unknown): Partial<Record<FeatureName,boolean>> {
  if(!v || typeof v!=='object') return {};
  const source=v as Record<string,unknown>;
  return Object.fromEntries(keys.map(k=>[k,source[k]===true]));
}
let latest: Partial<Record<FeatureName,boolean>> = {};
try { latest=sanitized(JSON.parse(localStorage.getItem(storageKey)||'{}')); } catch { /* offline storage optional */ }
const subscribers=new Set<()=>void>();
let lastCheck=0, active=false, clock: number | undefined;
async function refresh() {
  if(!origin || active || document.hidden || navigator.onLine===false || Date.now()-lastCheck<15_000)return;
  lastCheck=Date.now();active=true;
  const controller=new AbortController(), expiry=window.setTimeout(()=>controller.abort(),6000);
  try {
    const r=await fetch(origin.replace(/\/$/,'')+'/api/features',{cache:'no-store',credentials:'omit',signal:controller.signal});
    const v=await r.json();if(!r.ok||v?.ok!==true||!v?.paused||typeof v.paused!=='object')return;
    const next=sanitized(v.paused); latest=next;
    try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{/* offline storage optional */}
    for(const handle of subscribers)handle();
  }catch{/* let the previously verified state stand while offline/unreachable */}
  finally{window.clearTimeout(expiry);active=false;}
}
function subscribe(cb:()=>void){
  subscribers.add(cb);
  if(subscribers.size===1){
    clock=window.setInterval(refresh,60_000);window.addEventListener('online',refresh);document.addEventListener('visibilitychange',refresh);
  }
  return ()=>{subscribers.delete(cb);if(!subscribers.size){window.clearInterval(clock);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh);}};
}
export function isFeaturePaused(key:FeatureName){ return latest[key]===true; }
export function useFeaturePaused(key:FeatureName){
  useEffect(()=>{void refresh();},[key]);
  return useSyncExternalStore(subscribe,()=>isFeaturePaused(key),()=>false);
}
