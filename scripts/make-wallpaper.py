#!/usr/bin/env python3
"""Renders assets/wallpaper.png: the portfolio's backdrop as a still. Void black, a red glow from the top edge,
a perspective grid floor, a few embers, a vignette and a whisper of scanlines. No animation: a wallpaper is
mostly covered by windows, and an animated one costs battery for nothing.

    python3 scripts/make-wallpaper.py [WIDTH HEIGHT] [OUT.png]      (default 1920 1080, assets/wallpaper.png)

Colours come from tokens/tokens.json. Needs Pillow (apt: python3-pil).
"""
import json
import os
import random
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
tokens = json.load(open(os.path.join(ROOT, "tokens", "tokens.json")))
hexrgb = lambda h: tuple(int(h.lstrip("#")[i : i + 2], 16) for i in (0, 2, 4))

args = [a for a in sys.argv[1:]]
out = next((a for a in args if a.endswith(".png")), os.path.join(ROOT, "assets", "wallpaper.png"))
nums = [int(a) for a in args if a.isdigit()]
W, H = (nums + [1920, 1080])[:2] if len(nums) >= 2 else (1920, 1080)

VOID = hexrgb(tokens["palette"]["void"])
RED = hexrgb(tokens["palette"]["red"])
GLOW = (255, 30, 36)
random.seed(11)

img = Image.new("RGBA", (W, H), VOID + (255,))

# A red glow from above the top edge: a radial gradient, brightest at its centre, shaped by a curve.
gw, gh = int(W * 0.95), int(H * 1.25)
radial = ImageOps.invert(Image.radial_gradient("L").resize((gw, gh), Image.BICUBIC))
# the gradient is still ~30% bright at the middle of its edges, so fade to zero by then or the box shows
mask = radial.point(lambda v: int(((max(0.0, v - 80) / 175) ** 2.0) * 255 * 0.55))
canvas = Image.new("L", (W, H), 0)
canvas.paste(mask, (W // 2 - gw // 2, int(-H * 0.06) - gh // 2))
glow = Image.new("RGBA", (W, H), GLOW + (255,))
glow.putalpha(canvas)
img.alpha_composite(glow)

# The grid floor: horizontal lines bunching toward the horizon, verticals running to a vanishing point.
grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
d = ImageDraw.Draw(grid)
horizon = int(H * 0.55)
vp = W // 2
for i in range(1, 27):
    t = (i / 27) ** 1.7
    y = horizon + int((H - horizon) * t)
    a = int(255 * 0.30 * min(1.0, t * 1.5))
    d.line([(0, y), (W, y)], fill=RED + (a,), width=1)
for k in range(-14, 15):
    x_end = W // 2 + k * 160
    pts = []
    for s in range(0, 31):
        t = (s / 30) ** 1.7
        y = horizon + int((H - horizon) * t)
        x = vp + int((x_end - vp) * ((y - horizon) / (H - horizon)) ** 1.3)
        pts.append((x, y))
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        a = int(255 * 0.22 * min(1.0, ((y1 - horizon) / (H - horizon)) * 2))
        d.line([(x1, y1), (x2, y2)], fill=RED + (a,), width=1)
img.alpha_composite(grid.filter(ImageFilter.GaussianBlur(0.4)))

# Embers.
em = Image.new("RGBA", (W, H), (0, 0, 0, 0))
ed = ImageDraw.Draw(em)
for _ in range(max(24, W * H // 45000)):
    x, y = random.randint(0, W), random.randint(int(H * 0.2), H - 24)
    r = random.choice([1, 1, 1, 2])
    a = random.randint(70, 170)
    col = RED if random.random() < 0.55 else (236, 232, 228)
    ed.ellipse([x - r, y - r, x + r, y + r], fill=col + (a,))
img.alpha_composite(em)

# Vignette: darken the corners, keep the centre.
vig = Image.new("L", (W, H), 0)
ImageDraw.Draw(vig).ellipse([-W // 4, -H // 5, W + W // 4, H + H // 5], fill=255)
vig = vig.filter(ImageFilter.GaussianBlur(max(W, H) // 9))
dark = Image.new("RGBA", (W, H), (0, 0, 0, 255))
dark.putalpha(ImageChops.invert(vig).point(lambda v: int(v * 0.75)))
img.alpha_composite(dark)

# Scanlines: one faint line in three.
sc = Image.new("RGBA", (W, H), (0, 0, 0, 0))
sd = ImageDraw.Draw(sc)
for y in range(0, H, 3):
    sd.line([(0, y), (W, y)], fill=(255, 255, 255, 5))
img.alpha_composite(sc)

os.makedirs(os.path.dirname(out), exist_ok=True)
img.convert("RGB").save(out, optimize=True)
print("wallpaper rendered ->", out, f"({W}x{H})")
