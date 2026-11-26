# Generates PWA icons: python3 tools/make_icons.py
import math, os
from PIL import Image, ImageDraw
OUT = os.path.join(os.path.dirname(__file__), '..', 'www', 'icons'); os.makedirs(OUT, exist_ok=True)
COL = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#a855f7', '#fb923c']
TIP = [lambda x,y,z: z<=-5, lambda x,y,z: x>=5, lambda x,y,z: y<=-5, lambda x,y,z: z>=5, lambda x,y,z: x<=-5, lambda x,y,z: y>=5]
cells = []
for z in range(-8, 9):
    for x in range(-8, 9):
        y = -x - z
        if abs(y) > 8: continue
        if (x>=-4 and y>=-4 and z>=-4) or (x<=4 and y<=4 and z<=4): cells.append((x,y,z))
def hexc(h): return tuple(int(h[i:i+2],16) for i in (1,3,5))
def render(size, scale, maskable):
    S = size*3; img = Image.new('RGBA',(S,S),(0,0,0,0)); d = ImageDraw.Draw(img)
    if maskable: d.rectangle([0,0,S,S], fill=(21,18,42,255))
    else: d.rounded_rectangle([0,0,S-1,S-1], radius=int(S*0.22), fill=(21,18,42,255))
    # glow
    cx=cy=S/2; unit = S*scale/16.2
    def P(c): x,y,z=c; return cx+(x+z/2)*unit, cy+z*0.8660254*unit
    # star body
    tri = lambda ts: [P(next(c for c in cells if TIP[t](*c) and max(abs(c[0]),abs(c[1]),abs(c[2]))==8)) for t in ts]
    for ts in ([1,3,5],[0,2,4]):
        pts = tri(ts); d.polygon(pts, fill=(52,44,112,255))
        d.line(pts+[pts[0]], fill=(52,44,112,255), width=int(unit*1.7), joint='curve')
        for p in pts: d.ellipse([p[0]-unit*.85,p[1]-unit*.85,p[0]+unit*.85,p[1]+unit*.85], fill=(52,44,112,255))
    for c in cells:
        x,y = P(c); col=None
        for t in range(6):
            if TIP[t](*c): col=COL[t]
        r = unit*0.42
        if col:
            rgb=hexc(col); d.ellipse([x-r,y-r,x+r,y+r], fill=rgb+(255,))
            d.ellipse([x-r*.55-r*.2,y-r*.6-r*.2,x-r*.55+r*.35,y-r*.6+r*.2], fill=(255,255,255,120))
        else:
            r2=unit*.3; d.ellipse([x-r2,y-r2,x+r2,y+r2], fill=(24,20,52,255))
    return img.resize((size,size), Image.LANCZOS)
render(192,0.92,False).save(f'{OUT}/icon-192.png')
render(512,0.92,False).save(f'{OUT}/icon-512.png')
render(512,0.68,True).save(f'{OUT}/icon-maskable-512.png')
render(180,0.92,True).save(f'{OUT}/apple-touch-icon.png')
render(32,0.96,False).save(f'{OUT}/favicon-32.png')
print('icons ok')
