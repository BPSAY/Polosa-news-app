
from PIL import Image, ImageDraw
import os
out = r"C:\Users\Blood\OneDrive\Документы\deepseek-harness\Polosa-app-news\mobile\assets"
os.makedirs(out, exist_ok=True)
colors = [(0x2A,0x3B,0xEF),(0x0B,0x6B,0x4C),(0x14,0x16,0x1B),(0xFF,0x5B,0x22),(0xF4,0xA6,0xCB)]
def stripes(size, path, bg=None):
    img = Image.new("RGB", (size, size), (255,255,255) if bg is None else bg)
    d = ImageDraw.Draw(img)
    w = size/5.0
    for i,c in enumerate(colors):
        x0 = int(round(i*w)); x1 = int(round((i+1)*w))
        d.rectangle([x0,0,x1,size], fill=c)
    img.save(path)
stripes(1024, os.path.join(out,"icon.png"))
stripes(1024, os.path.join(out,"adaptive-icon.png"))
stripes(1024, os.path.join(out,"favicon.png"))
# splash: white with a centred stripe block near the middle
img = Image.new("RGB",(1284,2778),(255,255,255))
d = ImageDraw.Draw(img)
bw, bh = 360, 360
x0 = (1284-bw)//2; y0=(2778-bh)//2
w = bw/5.0
for i,c in enumerate(colors):
    d.rectangle([int(x0+i*w), y0, int(x0+(i+1)*w), y0+bh], fill=c)
img.save(os.path.join(out,"splash-icon.png"))
print("icons done:", os.listdir(out))
