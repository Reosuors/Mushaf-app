import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Link2 } from 'lucide-react';
import { readerLink, type ReaderRoute } from '../utils/readerRoutes';

export function ClassicReaderLink({route, label, rtl, className='', iconOnly=false}:{route:ReaderRoute;label:string;rtl:boolean;className?:string;iconOnly?:boolean}){
  const url=readerLink(route,Capacitor.isNativePlatform());
  const [status,setStatus]=useState('');
  const [manual,setManual]=useState(false);
  return <>
    <button type="button" className={className} aria-label={label} title={label} onClick={async()=>{
      setStatus('');setManual(false);
      try {
        if(navigator.share)await navigator.share({url});
        else {await navigator.clipboard.writeText(url);setStatus(rtl?'نُسخ الرابط':'Link copied');}
      }catch(e){if(!(e instanceof DOMException&&e.name==='AbortError')){setManual(true);setStatus(rtl?'يمكنك نسخ الرابط أدناه.':'Copy the link below.');}}
    }}>{iconOnly?<Link2 size={15} />:label}</button>
    {status&&<small role="status" className="text-xs text-[var(--gold2)]">{status}</small>}
    {manual&&<input type="url" className="min-w-0 max-w-full text-xs bg-[var(--bg3)] text-[var(--text)]" dir="ltr" readOnly value={url} aria-label={label} onFocus={e=>e.currentTarget.select()} />}
  </>;
}
