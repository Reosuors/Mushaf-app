import numpy as np
from PIL import Image, ImageFilter, ImageDraw

def band(img, box):
    a = np.asarray(img).astype(np.float32)
    x1, y1, x2, y2 = box
    top = a[y1 - 1, x1:x2, :]; bot = a[y2 + 1, x1:x2, :]
    rows = y2 - y1 + 1
    t = (np.arange(rows, dtype=np.float32) / max(1, rows - 1))[:, None, None]
    a[y1:y2 + 1, x1:x2, :] = top[None] * (1 - t) + bot[None] * t
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

def med(img, box, size, blur=4):
    x1, y1, x2, y2 = box
    reg = img.crop((x1, y1, x2, y2)).filter(ImageFilter.MedianFilter(size)).filter(ImageFilter.GaussianBlur(blur))
    m = Image.new('L', reg.size, 0)
    ImageDraw.Draw(m).rectangle([3, 3, reg.width - 4, reg.height - 4], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(5))
    img.paste(reg, (x1, y1), m)
    return img

a = Image.open('/downloads/mushaf-qa/cut-ayah.png').convert('RGB')
a = band(a, (46, 152, 240, 174))
a = med(a, (700, 138, 884, 188), 27, 5)
a = med(a, (28, 286, 894, 434), 35, 5)
a.save('res/drawable-nodpi/wg_ayah_card.png')

p = Image.open('/downloads/mushaf-qa/cut-prayer.png').convert('RGB')
p = band(p, (64, 52, 156, 76))
p = med(p, (700, 40, 890, 86), 25, 4)
p = med(p, (700, 88, 892, 156), 41, 5)
p = med(p, (698, 158, 892, 198), 25, 4)
p = med(p, (30, 300, 892, 458), 45, 6)
for (x1, x2) in [(33, 193), (207, 367), (381, 541), (555, 715), (729, 889)]:
    p = med(p, (x1 + 6, 352, x2 - 6, 446), 23, 4)
p.save('res/drawable-nodpi/wg_prayer_card.png')
print('cards written')
