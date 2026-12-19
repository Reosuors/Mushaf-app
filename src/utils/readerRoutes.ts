import type { Section } from '../types';
import { SURAHS } from '../data/surahs';
import { PAGE_STARTS } from '../data/quranMeta';
import { MADINAH_1441_PAGE_STARTS } from '../data/madinah1441Pages';

export type Edition = 'flow' | 'madinah-1441';
export type VerseRef = { surah: number; ayah: number };
export type PageRoute = { kind: 'page'; edition: Edition; page: number };
export type ReaderRoute =
  | { kind: 'section'; section: Section }
  | { kind: 'memorization' }
  | { kind: 'surah'; surah: number }
  | ({ kind: 'verse' } & VerseRef)
  | PageRoute;
export const INDEX: ReaderRoute = { kind: 'section', section: 'quran' };
export const PRACTICE: ReaderRoute = { kind: 'memorization' };
const sections: readonly Section[] = ['prayer', 'quran', 'azkar', 'tasbih', 'asma', 'support', 'about', 'ruqyah', 'board'];
const positive = (value = '') => /^[1-9][0-9]{0,2}$/.test(value) ? Number(value) : 0;
export const validVerse = (surah: number, ayah: number) => Number.isInteger(surah) && Number.isInteger(ayah) && ayah >= 1 && ayah <= (SURAHS[surah - 1]?.a || 0);
export const editionPages = (edition: Edition) => edition === 'madinah-1441' ? MADINAH_1441_PAGE_STARTS : PAGE_STARTS;
export function pageStart({edition, page}: PageRoute): VerseRef {
  const [surah, ayah] = editionPages(edition)[page - 1];
  return {surah, ayah};
}
export function pageForVerse(surah: number, ayah: number, edition: Edition): PageRoute {
  const starts = editionPages(edition);
  let low = 0, high = starts.length - 1; // final sentinel is not a printed page
  while (low + 1 < high) {
    const mid = (low + high) >>> 1;
    const [s, a] = starts[mid];
    if (s < surah || (s === surah && a <= ayah)) low = mid;
    else high = mid;
  }
  return { kind: 'page', edition, page: low + 1 };
}
export function storedEdition(): Edition {
  return localStorage.getItem('mushaf_classic_page_edition') === 'flow' ? 'flow' : 'madinah-1441';
}
export function readerHash(route: ReaderRoute): string {
  switch (route.kind) {
    case 'section': return route.section === 'quran' ? '' : `#section/${route.section}`;
    case 'memorization': return '#memorization';
    case 'surah': return `#surah/${route.surah}`;
    case 'verse': return `#verse/${route.surah}/${route.ayah}`;
    case 'page': return `#page/${route.edition}/${route.page}`;
  }
}
export function readReaderHash(hash: string): { route: ReaderRoute; invalid: boolean } {
  const parts = hash.slice(1).split('/');
  const [kind, first, second] = parts;
  const surah = positive(first), ayah = positive(second);
  let route: ReaderRoute | undefined;
  if (kind === 'surah' && parts.length === 2 && validVerse(surah, 1)) route = { kind, surah };
  if (kind === 'verse' && parts.length === 3 && validVerse(surah, ayah)) route = { kind, surah, ayah };
  if (kind === 'page' && parts.length === 3 && (first === 'flow' || first === 'madinah-1441') && ayah >= 1 && ayah < editionPages(first).length) route = {kind, edition:first, page:ayah};
  if (kind === 'section' && parts.length === 2 && sections.includes(first as Section)) route = {kind, section:first as Section};
  if (kind === 'memorization' && parts.length === 1) route = PRACTICE;
  return { route: route ?? INDEX, invalid: !route && ['surah','verse','page','section','memorization'].includes(kind) };
}

// Existing verified public app entry. Native WebViews cannot share their localhost URL.
const PUBLIC_READER = 'https://mishafapp32.vercel.app/';
export function readerLink(route: ReaderRoute, native = false): string {
  const origin = !native && typeof window !== 'undefined' && window.location.protocol.startsWith('http') ? window.location.origin : PUBLIC_READER;
  const url = new URL('/', origin);
  url.hash = readerHash(route);
  return url.href;
}
