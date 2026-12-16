export const MUSHAF_DESIGNS = [
  { id: 'classic', ar: 'التصميم الأساسي', en: 'Classic', noteAr: 'أسود وذهبي بطابع مصحف الأصلي', noteEn: 'The original Mushaf black and gold' },
  { id: 'indigo', ar: 'زخرفة نيلية', en: 'Indigo illumination', noteAr: 'إطار نيلي وذهبي مستوحى من زخارف المخطوطات', noteEn: 'Indigo and gold inspired by manuscript illumination' },
  { id: 'verdant', ar: 'زخرفة هندسية', en: 'Verdant geometry', noteAr: 'أخضر عميق مع زخارف هندسية هادئة', noteEn: 'Deep green with a quiet geometric border' },
] as const;
export type MushafDesignId = typeof MUSHAF_DESIGNS[number]['id'];
export function loadMushafDesign(): MushafDesignId {
  const saved = localStorage.getItem('mushaf_page_design');
  return MUSHAF_DESIGNS.find(d => d.id === saved)?.id ?? 'classic';
}
