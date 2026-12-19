import { MUSHAF_PAGE_COUNT } from './mushafPages';

export type PageInputResult={page:number}|{error:'format'|'range'};
export function parsePageInput(raw:string):PageInputResult {
  const normalized=raw.trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
  if(!/^\d+$/.test(normalized))return {error:'format'};
  const value=Number(normalized);
  return Number.isSafeInteger(value)&&value>=1&&value<=MUSHAF_PAGE_COUNT?{page:value}:{error:'range'};
}
