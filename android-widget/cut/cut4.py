import numpy as np
from PIL import Image

def band_fill(path, boxes, out):
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w = a.shape[:2]
    for (x1, y1, x2, y2) in boxes:
        x1, x2 = max(0, x1), min(w, x2)
        y1, y2 = max(0, y1), min(h, y2)
        top = a[max(0, y1 - 3), x1:x2, :]
        bot = a[min(h - 1, y2 + 2), x1:x2, :]
        rows = y2 - y1
        t = (np.arange(rows, dtype=np.float32) / max(1, rows - 1))[:, None, None]
        a[y1:y2, x1:x2, :] = top[None, :, :] * (1 - t) + bot[None, :, :] * t
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(out)
    print('wrote', out)

band_fill('/downloads/mushaf-qa/cut-ayah.png', [(40,145,248,182),(742,145,866,182),(30,285,892,435)], 'wg_ayah_card.png')
band_fill('/downloads/mushaf-qa/cut-prayer.png', [(58,46,165,80),(700,42,872,84),(700,88,890,155),(700,158,890,200),(30,296,895,462)], 'wg_prayer_card.png')
