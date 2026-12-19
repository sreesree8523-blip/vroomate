"""Draws the Vroomate app icons (orange pin on navy) into assets/. Run before each build."""
import math
import os
from PIL import Image, ImageDraw

NAVY = (20, 33, 77, 255)
ORANGE = (242, 106, 27, 255)
WHITE = (255, 255, 255, 255)
CLEAR = (0, 0, 0, 0)
GROUND = (245, 246, 243, 255)
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets')


def pin(d, cx, cy, r, col, hole):
    tip = cy + 1.75 * r
    a = math.acos(r / (tip - cy))
    pts = []
    for i in range(61):
        ang = (math.pi / 2 + a) + (i / 60) * (2 * math.pi - 2 * a)
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    pts.append((cx, tip))
    d.polygon(pts, fill=col)
    h = r * 0.42
    d.ellipse([cx - h, cy - h, cx + h, cy + h], fill=hole)


def make(size, bg, col, hole, rfrac):
    s = size * 4
    im = Image.new('RGBA', (s, s), bg)
    d = ImageDraw.Draw(im)
    r = s * rfrac
    pin(d, s / 2, s / 2 - 0.35 * r, r, col, hole)
    return im.resize((size, size), Image.LANCZOS)


os.makedirs(OUT, exist_ok=True)
make(1024, NAVY, ORANGE, NAVY, 0.22).convert('RGB').save(os.path.join(OUT, 'icon.png'))
make(1024, CLEAR, ORANGE, NAVY, 0.15).save(os.path.join(OUT, 'android-icon-foreground.png'))
Image.new('RGB', (1024, 1024), NAVY[:3]).save(os.path.join(OUT, 'android-icon-background.png'))
make(1024, CLEAR, WHITE, CLEAR, 0.15).save(os.path.join(OUT, 'android-icon-monochrome.png'))
make(288, CLEAR, ORANGE, GROUND, 0.22).save(os.path.join(OUT, 'splash-icon.png'))
make(48, NAVY, ORANGE, NAVY, 0.22).save(os.path.join(OUT, 'favicon.png'))
print('icons drawn')
