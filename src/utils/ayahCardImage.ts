export interface CardColors { canvasBg: string[]; textColor: string; goldColor: string; borderColor: string }

export function wrapCardLines(text: string, limit: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let current = '';
    for (const word of paragraph.split(' ')) {
      const next = current ? `${current} ${word}` : word;
      if (current && measure(next) > limit) { lines.push(current); current = word; }
      else current = next;
    }
    lines.push(current);
  }
  return lines;
}

export async function ayahCardImage(options: {
  verse: string; rtl: boolean; translation?: string; badge?: string; header?: string; footer: string; family: string; size: number; theme: CardColors;
}): Promise<Blob> {
  const { verse, rtl, translation, badge, header, footer, family, size, theme } = options;
  const face = `${size}px "${family}"`;
  if (!(await document.fonts.load(face, verse)).length) throw new Error('Quran font unavailable');
  const canvas = document.createElement('canvas');
  const width = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image rendering unavailable');
  const words = `﴿ ${verse} ﴾`;
  ctx.font = face;
  ctx.direction = 'rtl';
  const lines = wrapCardLines(words, 860, s => ctx.measureText(s).width);
  ctx.font = '27px sans-serif';
  ctx.direction = 'ltr';
  const translations = translation ? wrapCardLines(translation, 850, s => ctx.measureText(s).width) : [];
  const step = Math.ceil(size * 1.95);
  const top = badge ? 228 : 160;
  const block = lines.length * step + (translations.length ? translations.length * 48 + 65 : 0);
  const height = Math.max(1080, top + block + 190);
  if (height > 8192) throw new Error('Card is too tall');
  canvas.width = width; canvas.height = height;
  const grad = ctx.createLinearGradient(0, 0, width, height);
  theme.canvasBg.forEach((color, i) => grad.addColorStop(i / (theme.canvasBg.length - 1), color));
  ctx.fillStyle = grad; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = theme.goldColor; ctx.lineWidth = 4; ctx.strokeRect(41, 41, width - 82, height - 82);
  ctx.strokeStyle = theme.borderColor; ctx.lineWidth = 2; ctx.strokeRect(57, 57, width - 114, height - 114);
  ctx.fillStyle = theme.goldColor;
  for (const [x, y] of [[41,41],[width-41,41],[41,height-41],[width-41,height-41]]) {
    ctx.beginPath(); ctx.arc(x,y,7,0,Math.PI*2); ctx.fill();
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';

  if (header) { ctx.font = `bold 29px "${family}"`; ctx.fillText(header, width / 2, 115, 860); }
  if (badge) { ctx.font = 'bold 29px sans-serif'; ctx.fillText(badge, width / 2, 179, 860); }
  const contentY = top + Math.max(0, (height - top - 160 - block) / 2);
  ctx.fillStyle = theme.textColor; ctx.font = face;
  lines.forEach((line, i) => ctx.fillText(line, width / 2, contentY + step * (i + 0.5), 860));
  ctx.fillStyle = theme.goldColor;
  if (translations.length) {
    ctx.font = '27px sans-serif'; ctx.direction = /^[\p{Script=Arabic}\s\p{P}]+/u.test(translation || '') ? 'rtl' : 'ltr';
    translations.forEach((line, i) => ctx.fillText(line, width / 2, contentY + lines.length * step + 45 + i * 48, 850));
  }
  ctx.font = '23px sans-serif'; ctx.direction = 'inherit'; ctx.direction = rtl ? 'rtl' : 'ltr'; ctx.fillText(footer, width / 2, height - 97);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG export failed')), 'image/png'));
}
