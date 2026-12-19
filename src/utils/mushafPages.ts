import { PAGE_STARTS } from '../data/quranMeta';
import { getJuz, loadQuran, stripBasmala } from './quranText';

export const MUSHAF_PAGE_COUNT = PAGE_STARTS.length - 1;
export type PageReference = { surah: number; ayah: number };
export type PageVerse = PageReference & { text: string };
export type PageSurah = { surah: number; basmala: string; verses: PageVerse[] };
export type MushafPage = { number: number; start: PageReference; juz: number; groups: PageSurah[] };

export function collectMushafPage(quran: readonly (readonly string[])[], number: number, starts: readonly (readonly number[])[]=PAGE_STARTS): MushafPage {
  if (!Number.isInteger(number) || number < 1 || number > MUSHAF_PAGE_COUNT) throw new RangeError('Invalid Mushaf page');
  const [firstSurah, firstAyah] = starts[number - 1];
  const [endSurah, endAyah] = starts[number];
  const groups: PageSurah[] = [];
  for (let s = firstSurah; s <= Math.min(endSurah, quran.length); s++) {
    const source = quran[s - 1] || [];
    const start = s === firstSurah ? firstAyah : 1;
    const stop = s === endSurah ? endAyah : source.length + 1;
    if (start >= stop) continue;
    const verses: PageVerse[] = [];
    let basmala = '';
    for (let a = start; a < stop; a++) {
      const raw = source[a - 1];
      if (!raw) throw new Error(`Quran text missing at ${s}:${a}`);
      const text = stripBasmala(s, a, raw);
      if (text !== raw) basmala = raw.slice(0, raw.length - text.length).trimEnd();
      verses.push({ surah: s, ayah: a, text });
    }
    groups.push({ surah: s, basmala, verses });
  }
  if (!groups.length) throw new Error(`Empty Quran page ${number}`);
  return { number, start: { surah: firstSurah, ayah: firstAyah }, juz: getJuz(firstSurah, firstAyah), groups };
}

export async function getMushafPage(number: number, starts?: readonly (readonly number[])[]) {
  return collectMushafPage(await loadQuran(), number, starts);
}
