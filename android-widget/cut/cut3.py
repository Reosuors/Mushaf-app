import numpy as np
from PIL import Image, ImageFilter

def down(img, f):
    return img.resize((max(1, img.width // f), max(1, img.height // f)), Image.BOX)

def clean(path, boxes, radius=26, feather=8, out=None):
    img = Image.open(path).convert('RGB')
    a = np.asarray(img).astype(np.float32)
    h, w = a.shape[:2]
    m = np.zeros((h, w), np.float32)
    for (x1, y1, x2, y2) in boxes:
        m[max(0,y1):min(h,y2), max(0,x1):min(w,x2)] = 1.0
    mi = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))
    m = np.asarray(mi).astype(np.float32) / 255.0
    soft = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(feather))).astype(np.float32)[:, :, None] / 255.0
    valid = (m < 0.5).astype(np.float32)
    vimg = Image.fromarray((valid * 255).astype(np.uint8))
    # weighted coarse average of the valid pixels, at a few scales
    num = a * valid[:, :, None]
    fill = np.zeros_like(a)
    for f in (24, 12, 6, 3):
        n = np.stack([np.asarray(down(Image.fromarray(np.clip(num[:, :, c], 0, 255).astype(np.uint8)), f)).astype(np.float32) for c in range(3)], -1)
        d = np.asarray(down(vimg, f)).astype(np.float32)[:, :, None] / 255.0 + 1e-4
        val = n / d
        up = np.stack([np.asarray(Image.fromarray(np.clip(val[:, :, c], 0, 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) for c in range(3)], -1)
        fill = up
    filled = Image.fromarray(np.clip(fill, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
    b = np.asarray(filled).astype(np.float32)
    outa = a * (1 - soft) + b * soft
    Image.fromarray(np.clip(outa, 0, 255).astype(np.uint8)).save(out)
    print('wrote', out)

clean('/downloads/mushaf-qa/cut-ayah.png', [(40,145,248,182),(742,145,866,182),(30,285,892,435)], out='wg_ayah_card.png')
clean('/downloads/mushaf-qa/cut-prayer.png', [(58,46,165,80),(700,42,872,84),(700,88,890,155),(700,158,890,200),(30,296,895,462)], out='wg_prayer_card.png')
