import { useEffect, useId, useRef, useState } from 'react';
import { parsePageInput } from '../utils/pageInput';

// Field label, action and the validation message, keyed by each Classic language.
const labels: Record<string, readonly [string, string, string]> = {
  ar: ['رقم الصفحة','انتقال','أدخل رقم صفحة صحيحًا من {a} إلى {b}.'],
  en: ['Page number','Go','Enter a whole page number from {a} to {b}.'],
  ur: ['صفحہ نمبر','جائیں','{a} سے {b} تک صفحے کا درست نمبر درج کریں۔'],
  bn: ['পৃষ্ঠা নম্বর','যান','{a} থেকে {b} পর্যন্ত একটি পূর্ণ পৃষ্ঠা নম্বর লিখুন।'],
  fr: ['Numéro de page','Aller','Saisissez un numéro de page entier entre {a} et {b}.'],
  tr: ['Sayfa numarası','Git','{a} ile {b} arasında bir tam sayfa numarası girin.'],
  id: ['Nomor halaman','Buka','Masukkan nomor halaman dari {a} sampai {b}.'],
  ms: ['Nombor halaman','Pergi','Masukkan nombor halaman antara {a} hingga {b}.'],
  de: ['Seitenzahl','Öffnen','Gib eine ganze Seitenzahl zwischen {a} und {b} ein.'],
  ru: ['Номер страницы','Перейти','Введите целый номер страницы от {a} до {b}.'],
  fa: ['شمارهٔ صفحه','برو','شمارهٔ صفحه را به صورت عدد صحیح از {a} تا {b} وارد کنید.'],
  sw: ['Nambari ya ukurasa','Nenda','Weka nambari nzima ya ukurasa kati ya {a} na {b}.'],
  so: ['Lambarka bogga','Tag','Geli lambar bog oo dhan oo u dhexeeya {a} iyo {b}.'],
  hi: ['पृष्ठ संख्या','जाएँ','{a} से {b} तक की कोई पूर्ण पृष्ठ संख्या दर्ज करें।'],
  zh: ['页码','跳转','请输入 {a} 到 {b} 之间的整数页码。'],
  es: ['Número de página','Ir','Introduce un número de página entero del {a} al {b}.'],
  pt: ['Número da página','Ir','Insere um número de página inteiro de {a} a {b}.'],
  ha: ['Lambar shafi','Je','Shigar da cikakkiyar lambar shafi daga {a} zuwa {b}.'],
  it: ['Numero di pagina','Vai','Inserisci un numero di pagina intero da {a} a {b}.'],
  ja: ['ページ番号','移動','{a} から {b} までの整数のページ番号を入力してください。'],
  vi: ['Số trang','Đi','Nhập số trang nguyên từ {a} đến {b}.'],
  th: ['หมายเลขหน้า','ไป','กรอกหมายเลขหน้าเป็นจำนวนเต็มตั้งแต่ {a} ถึง {b}'],
  uz: ['Sahifa raqami','O‘tish','{a} dan {b} gacha bo‘lgan butun sahifa raqamini kiriting.'],
  bs: ['Broj stranice','Idi','Unesite cijeli broj stranice od {a} do {b}.'],
};

export function ClassicPageJump({lang, pager, disabled, onGo}: {lang:string; pager?:boolean; disabled?:boolean; onGo:(page:number)=>void}) {
  const [value,setValue]=useState('');
  const [invalid,setInvalid]=useState(false);
  const id=useId();
  const input=useRef<HTMLInputElement>(null);
  const alert=useRef<HTMLParagraphElement>(null);
  useEffect(()=>{if(invalid)alert.current?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});},[invalid]);
  const [label,go,error]=labels[lang]||labels.en;
  const n=(value:number)=>value.toLocaleString(lang==='ar'?'ar-EG':lang==='fa'?'fa-IR':'en-GB');
  return <form className={pager?'mp-jump flex-wrap':'flex flex-wrap items-center gap-1.5'} onSubmit={event=>{
    event.preventDefault();
    if(disabled)return;
    const result=parsePageInput(value);
    if('error' in result){setInvalid(true);input.current?.focus({preventScroll:true});return;}
    setInvalid(false);setValue('');onGo(result.page);
  }}>
    <input ref={input} type="text" inputMode="numeric" autoComplete="off" spellCheck={false} value={value}
      aria-label={label} aria-invalid={invalid} aria-describedby={invalid?id:undefined}
      onChange={event=>{setValue(event.currentTarget.value);setInvalid(false);}}
      placeholder={pager?label:`${n(1)}–${n(604)}`}
      className={pager?undefined:'w-24 sm:w-28 bg-[var(--bg2)] border border-[var(--border2)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--text3)] focus:outline-none focus:border-[var(--gold)]'} />
    <button type="submit" disabled={disabled} className={pager?undefined:'px-3 py-1.5 rounded-xl bg-[var(--bg2)] border border-[var(--gold)]/35 hover:border-[var(--gold)] text-xs font-bold text-[var(--gold2)] cursor-pointer transition-colors'}>{go}</button>
    {invalid&&<p ref={alert} id={id} role="alert" className="w-full basis-full text-[var(--gold2)] text-xs">{error.replace('{a}',n(1)).replace('{b}',n(604))}</p>}
  </form>;
}
