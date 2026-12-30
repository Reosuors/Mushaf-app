import numpy as np
from PIL import Image, ImageFilter

def clean(img, boxes, radius=34, feather=8):
    a = np.asarray(img).astype(np.float32)
    h, w = a.shape[:2]
    m = np.zeros((h, w), np.float32)
    for (x1, y1, x2, y2) in boxes:
        m[max(0,y1):min(h,y2), max(0,x1):min(w,x2)] = 1.0
    mi = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))
    m = np.asarray(mi).astype(np.float32) / 255.0
    soft = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(feather))
    m = np.asarray(soft).astype(np.float32)[:, :, None] / 255.0
    hard = m[:, :, 0] > 0.02
    fill = a.copy()
    for c in range(3):
        ch = fill[:, :, c]
        ch[hard] = np.nan
        valid = ~np.isnan(ch)
        idx = np.where(valid, ch, 0)
        small = np.asarray(Image.fromarray(idx.astype(np.uint8)).resize((max(1,w//12), max(1,h//12)), Image.BOX).resize((w, h), Image.BICUBIC)).astype(np.float32)
        ch[~valid] = small[~valid]
        fill[:, :, c] = ch
    blurred = Image.fromarray(np.clip(fill, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
    b = np.asarray(blurred).astype(np.float32)
    out = a * (1 - m) + b * m
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))

ayah = Image.open('/downloads/mushaf-qa/cut-ayah.png').convert('RGB')
clean(ayah, [(40,145,248,182),(742,145,866,182),(30,285,892,435)]).save('wg_ayah_card.png')
pr = Image.open('/downloads/mushaf-qa/cut-prayer.png').convert('RGB')
clean(pr, [(58,46,165,80),(700,42,872,84),(700,88,890,155),(700,158,890,200),(30,296,895,462)]).save('wg_prayer_card.png')
print('done')
