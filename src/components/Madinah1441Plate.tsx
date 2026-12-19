import React from 'react';
import { SURAHS } from '../data/surahs';
import { type MushafPage, type PageVerse } from '../utils/mushafPages';
import { type PrintedPlate } from '../utils/madinah1441';
import { toArabicDigits } from '../utils/quranText';

export function Madinah1441Plate({ data, plate, decorative, activeSurah, activeAyah, onVerse, arabic }: {
  data: MushafPage; plate: PrintedPlate; decorative: boolean; activeSurah: number | null; activeAyah: number | null;
  arabic: boolean; onVerse: (verse: PageVerse) => void;
}) {
  const verses = data.groups.flatMap(g => g.verses);
  const number = arabic ? toArabicDigits(data.number) : String(data.number);
  const title = arabic ? `مصحف المدينة، صفحة ${number}` : `Madinah Mushaf, page ${number}`;
  return <article dir="rtl" aria-hidden={decorative || undefined} data-mushaf-page={decorative ? undefined : data.number} className="mp-printed-folio">
    <img src={plate.image} draggable={false} alt={decorative ? '' : title} className="mp-plate-img" />
    <svg viewBox={`0 0 ${plate.box.join(' ')}`} className="mp-plate-overlay" aria-hidden={decorative || undefined} lang="ar" dir="rtl" preserveAspectRatio="none">
      <g transform={plate.transform}>
        {plate.paths.map(([surah, ayah, path], i) => {
          const verse = verses[i];
          const active = !decorative && activeSurah === surah && activeAyah === ayah;
          return <path key={`${surah}:${ayah}`} d={path} data-verse={decorative ? undefined : `${surah}:${ayah}`} role={decorative ? undefined : 'button'} tabIndex={decorative ? undefined : 0}
            className={active ? 'mp-plate-hit mp-plate-active' : 'mp-plate-hit'}
            aria-label={decorative ? undefined : `${SURAHS[surah - 1].ar}، ${toArabicDigits(ayah)}: ${verse.text}`}
            onClick={decorative ? undefined : () => onVerse(verse)} onKeyDown={decorative ? undefined : e => {if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();onVerse(verse);}}} />;
        })}
      </g>
    </svg>
  </article>;
}
