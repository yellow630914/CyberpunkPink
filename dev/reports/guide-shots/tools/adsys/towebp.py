# 用法：python3 towebp.py <out.webp> <h|v> <part.png>...；多張就並排（h）或上下（v）拼起來，間隔 16 px
import sys, json, os
MAX = int(os.environ.get('MAXKB', '120')) * 1024  # 每張上限（KB），預設 120
from PIL import Image
out, layout, parts = sys.argv[1], sys.argv[2], sys.argv[3:]
ims = [Image.open(f).convert('RGB') for f in parts]
if len(ims) > 1:
    gap, bg = 16, (18, 14, 26)
    if layout == 'h':
        H = max(i.height for i in ims); W = sum(i.width for i in ims) + gap * (len(ims) - 1)
        im = Image.new('RGB', (W, H), bg); x = 0
        for i in ims: im.paste(i, (x, (H - i.height) // 2)); x += i.width + gap
    else:
        W = max(i.width for i in ims); H = sum(i.height for i in ims) + gap * (len(ims) - 1)
        im = Image.new('RGB', (W, H), bg); y = 0
        for i in ims: im.paste(i, ((W - i.width) // 2, y)); y += i.height + gap
else:
    im = ims[0]
if im.width > 1600:
    im = im.resize((1600, round(im.height * 1600 / im.width)), Image.LANCZOS)
q = 90
while True:
    im.save(out, 'WEBP', quality=q, method=6)
    sz = os.path.getsize(out)
    if sz <= MAX or q <= 30: break
    q -= 5
if sz > MAX:
    # 還是太大：再縮
    while sz > MAX:
        im = im.resize((int(im.width * 0.9), int(im.height * 0.9)), Image.LANCZOS)
        im.save(out, 'WEBP', quality=q, method=6); sz = os.path.getsize(out)
print(json.dumps({'w': im.width, 'h': im.height, 'kb': round(sz / 1024, 1), 'q': q}))
