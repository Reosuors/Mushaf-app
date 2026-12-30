import numpy as np
from PIL import Image

def inpaint(img, boxes, iters=400):
    a = np.asarray(img).astype(np.float32)
    h, w = a.shape[:2]
    m = np.zeros((h, w), bool)
    for (x1, y1, x2, y2) in boxes:
        m[max(0,y1):min(h,y2), max(0,x1):min(w,x2)] = True
    work = a.copy()
    for c in range(3):
        ch = work[:, :, c]
        ch[m] = ch[~m].mean() if (~m).any() else 0
        work[:, :, c] = ch
    for _ in range(iters):
        for c in range(3):
            ch = work[:, :, c]
            nb = (np.roll(ch, 1, 0) + np.roll(ch, -1, 0) + np.roll(ch, 1, 1) + np.roll(ch, -1, 1)) / 4.0
            ch[m] = nb[m]
            work[:, :, c] = ch
    return Image.fromarray(np.clip(work, 0, 255).astype(np.uint8))

ayah = Image.open('/downloads/mushaf-qa/cut-ayah.png').convert('RGB')
inpaint(ayah, [(40,145,248,182),(742,145,866,182),(30,285,892,435)]).save('wg_ayah_card.png')
pr = Image.open('/downloads/mushaf-qa/cut-prayer.png').convert('RGB')
inpaint(pr, [(58,46,165,80),(700,42,872,84),(700,88,890,155),(700,158,890,200),(30,296,895,462)]).save('wg_prayer_card.png')
print('done')
