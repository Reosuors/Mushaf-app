import { MADINAH_1441_PAGE_STARTS } from '../data/madinah1441Pages';
import { type MushafPage } from './mushafPages';

export interface PrintedPlate {
  image: string;
  box: [number, number];
  transform: string;
  paths: [number, number, string][];
}

export function getMadinah1441Page(surah: number, ayah: number) {
  let lo = 0, hi = MADINAH_1441_PAGE_STARTS.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const [s, a] = MADINAH_1441_PAGE_STARTS[mid];
    if (s < surah || (s === surah && a <= ayah)) lo = mid; else hi = mid - 1;
  }
  return lo + 1;
}
const numbers = (value: unknown, amount: number): value is number[] => Array.isArray(value) && value.length === amount && value.every(n => typeof n === 'number' && Number.isFinite(n));
const pending = new Map<number, Promise<PrintedPlate>>();
export async function getMadinah1441Plate(page: MushafPage): Promise<PrintedPlate> {
  const current = pending.get(page.number);
  if (current) return current;
  const started = (async () => {
    const prefix = `/madinah-1441/${String(page.number).padStart(3, '0')}`;
    const response = await fetch(`${prefix}.json`);
    if (!response.ok) throw new Error('Printed page is unavailable');
    const v = await response.json();
    const verses = page.groups.flatMap(g => g.verses);
    if (!numbers(v.box, 2) || v.box.some((n: number) => n <= 0 || n > 1000) || !numbers(v.affine, 6) || !Number.isFinite(v.score) || v.score < .60 ||
      !Array.isArray(v.paths) || v.paths.length !== verses.length || !v.paths.every((row: unknown, i: number) => Array.isArray(row) && row.length === 3 && row[0] === verses[i].surah && row[1] === verses[i].ayah && typeof row[2] === 'string' && /^[\d\-. ,MLZ]{12,5000}$/.test(row[2]))) throw new Error('Printed page map failed verification');
    const [x,y,sx,sy,vx,vy] = v.affine;
    const image = new Image(); image.src = `${prefix}.webp`; await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Unreadable printed page');
    return { image: image.src, box: v.box, transform: `translate(${x} ${y}) scale(${sx} ${sy}) translate(${-vx} ${-vy})`, paths: v.paths } as PrintedPlate;
  })();
  pending.set(page.number, started);
  if (pending.size > 16) pending.delete(pending.keys().next().value!);
  started.catch(() => { if (pending.get(page.number) === started) pending.delete(page.number); });
  return started;
}
