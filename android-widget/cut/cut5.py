import numpy as np
from PIL import Image, ImageFilter

def med_clean(path, jobs, out):
    img = Image.open(path).convert('RGB')
    for (box, size, pad) in jobs:
        x1, y1, x2, y2 = box
        x1, y1 = max(0, x1 - pad), max(0, y1 - pad)
        x2, y2 = min(img.width, x2 + pad), min(img.height, y2 + pad)
        reg = img.crop((x1, y1, x2, y2))
        med = reg.filter(ImageFilter.MedianFilter(size))
        med = med.filter(ImageFilter.GaussianBlur(3))
        # feathered composite so the patch has no hard edge
        m = Image.new('L', reg.size, 0)
        from PIL import ImageDraw
        d = ImageDraw.Draw(m)
        d.rectangle([4, 4, reg.width - 5, reg.height - 5], fill=255)
        m = m.filter(ImageFilter.GaussianBlur(6))
        img.paste(med, (x1, y1), m)
    img.save(out)
    print('wrote', out)

med_clean('/downloads/mushaf-qa/cut-ayah.png', [
    ((40, 148, 246, 178), 13, 2),
    ((744, 146, 864, 180), 13, 2),
    ((30, 288, 892, 432), 15, 2),
], 'wg_ayah_card.png')

med_clean('/downloads/mushaf-qa/cut-prayer.png', [
    ((58, 50, 162, 78), 13, 2),
    ((742, 44, 872, 82), 13, 2),
    ((702, 92, 888, 152), 23, 3),
    ((700, 160, 888, 196), 17, 2),
    ((30, 300, 892, 458), 25, 2),
], 'wg_prayer_card.png')
