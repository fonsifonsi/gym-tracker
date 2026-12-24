# Joins screenshots into one image per group, to look at many at once.
import sys, glob, os
from PIL import Image
out, W = sys.argv[1], 390
for g in sys.argv[2:]:
    for th in ('light', 'dark'):
        fs = sorted(glob.glob(f'shots/{th}/{g}-*.png'))
        for p in range(0, len(fs), 5):
            part = fs[p:p+5]
            im = Image.new('RGB', (len(part)*(W+8), 844), '#888')
            for i, f in enumerate(part): im.paste(Image.open(f).convert('RGB').resize((W, 844), Image.LANCZOS), (i*(W+8), 0))
            im.save(f'{out}/{g}-{th}-{p//5+1}.png')
