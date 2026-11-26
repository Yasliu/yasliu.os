#!/usr/bin/env python3
# renders assets/wallpaper.png from the spec's mood: void, red glow off the top edge, grid floor, embers, scanlines
from PIL import Image, ImageDraw, ImageFilter
import random, sys, os
random.seed(11)
W, H = 1920, 1080
img = Image.new("RGB", (W, H), (4, 4, 4))
glow = Image.new("L", (W, H), 0)
gd = ImageDraw.Draw(glow)
maxr = int(H * 1.05); cx, cy = W // 2, int(-H * 0.12)
for r in range(maxr, 0, -4):
    a = int(255 * max(0.0, 1 - r / maxr) ** 1.6 * 0.55)
    gd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=a)
img = Image.composite(Image.new("RGB", (W, H), (255, 30, 36)), img, glow)
d = ImageDraw.Draw(img)
horizon = int(H * 0.55)
for i in range(1, 26):
    t = (i / 26) ** 1.7
    y = horizon + int((H - horizon) * t)
    a = int(255 * 0.32 * min(1.0, t * 1.4))
    d.line([(0, y), (W, y)], fill=(255, 43, 43, a)); d.line([(0, y + 1), (W, y + 1)], fill=(255, 43, 43, a // 2))
vpx = W // 2
for k in range(-14, 15):
    x_end = W // 2 + k * 160
    for s in range(1, 30):
        t1 = (s / 30) ** 1.7; t2 = ((s + 1) / 30) ** 1.7
        y1 = horizon + int((H - horizon) * t1); y2 = horizon + int((H - horizon) * t2)
        x1 = vpx + int((x_end - vpx) * ((y1 - horizon) / (H - horizon)) ** 1.3)
        x2 = vpx + int((x_end - vpx) * ((y2 - horizon) / (H - horizon)) ** 1.3)
        d.line([(x1, y1), (x2, y2)], fill=(255, 43, 43, 60))
embers = Image.new("L", (W, H), 0); ed = ImageDraw.Draw(embers)
for _ in range(46):
    x = random.randint(0, W); y = random.randint(int(H * 0.25), H - 30)
    r = random.choice([1, 1, 1, 2]); a = random.randint(70, 170)
    ed.ellipse([x - r, y - r, x + r, y + r], fill=a)
img = Image.composite(Image.new("RGB", (W, H), (255, 43, 43)), img, embers)
vig = Image.new("L", (W, H), 0); vd = ImageDraw.Draw(vig)
vd.ellipse([-W // 4, -H // 6, W + W // 4, H + H // 6], fill=255)
vig = vig.filter(ImageFilter.GaussianBlur(220))
img = Image.composite(img, Image.new("RGB", (W, H), (0, 0, 0)), vig)
d = ImageDraw.Draw(img)
for y in range(0, H, 3):
    d.line([(0, y), (W, y)], fill=(8, 8, 8))
out = os.path.join(os.path.dirname(__file__), "..", "assets", "wallpaper.png")
img.save(out, optimize=True)
print("wallpaper rendered ->", os.path.normpath(out))
