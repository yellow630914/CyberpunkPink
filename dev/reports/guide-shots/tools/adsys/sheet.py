# 檢查用：把幾張 out/*.webp 上下排成一張 tmp/sheet.png（每張上方寫檔名）
import sys
from PIL import Image, ImageDraw
ims = [(f, Image.open(f).convert('RGB')) for f in sys.argv[2:]]
W = max(i.width for _, i in ims); H = sum(i.height + 24 for _, i in ims)
s = Image.new('RGB', (W, H), (255, 255, 255)); d = ImageDraw.Draw(s); y = 0
for f, i in ims:
    d.text((4, y + 4), f.split('/')[-1], fill=(0, 0, 0)); s.paste(i, (0, y + 24)); y += i.height + 24
s.save(sys.argv[1])
