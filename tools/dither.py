#!/usr/bin/env python3
"""JunoOS 95 imagery pipeline (v3, builder B).

Generated source stills live in assets/img-src/*.webp. Everything Juno
"owns" on the machine must look like a file from a 256-colour era, so
each output is downscaled first, then palette-quantised with dithering
and exported as lossless PNG (JPEG would destroy the 1px stipple):

  * photographs  -> Floyd-Steinberg error diffusion onto the VGA
                    6x6x6 colour cube + grey ramp (<=256 colours)
  * flat art     -> Bayer 8x8 ordered dither onto the VGA 16 palette

Run:  python3 tools/dither.py     (needs Pillow + numpy, both free)
Outputs land in assets/img/. Display them at integer scale with
image-rendering:pixelated.
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SRC = os.path.join(ROOT, "assets", "img-src")
OUT = os.path.join(ROOT, "assets", "img")
os.makedirs(OUT, exist_ok=True)

# VGA 6-level cube (216) + 24-step grey ramp = 240 colours, period 256 mode.
CUBE = np.array([[r, g, b] for r in (0, 51, 102, 153, 204, 255)
                 for g in (0, 51, 102, 153, 204, 255)
                 for b in (0, 51, 102, 153, 204, 255)], dtype=np.float64)
GREYS = np.array([[v, v, v] for v in range(8, 256, 10)], dtype=np.float64)
PALETTE_256 = np.vstack([CUBE, GREYS])

VGA16 = np.array([
    (0, 0, 0), (0, 0, 170), (0, 170, 0), (0, 170, 170),
    (170, 0, 0), (170, 0, 170), (170, 85, 0), (170, 170, 170),
    (85, 85, 85), (85, 85, 255), (85, 255, 85), (85, 255, 255),
    (255, 85, 85), (255, 85, 255), (255, 255, 85), (255, 255, 255),
], dtype=np.float64)

BAYER8 = (np.array([
    [0, 32, 8, 40, 2, 34, 10, 42], [48, 16, 56, 24, 50, 18, 58, 26],
    [12, 44, 4, 36, 14, 46, 6, 38], [60, 28, 52, 20, 62, 30, 54, 22],
    [3, 35, 11, 43, 1, 33, 9, 41], [51, 19, 59, 27, 49, 17, 57, 25],
    [15, 47, 7, 39, 13, 45, 5, 37], [63, 31, 55, 23, 61, 29, 53, 21],
], dtype=np.float64) / 64.0 - 0.5)


def nearest(px, palette):
    d = ((palette - px) ** 2).sum(axis=1)
    return palette[int(np.argmin(d))]


def floyd_steinberg(img, palette=PALETTE_256):
    """Error-diffusion dither of an RGB PIL image onto `palette`."""
    a = np.asarray(img.convert("RGB"), dtype=np.float64).copy()
    h, w, _ = a.shape
    # Precompute a coarse LUT (5 bits/channel) so this stays fast in Python.
    lut = {}
    for x in range(h):
        for y in range(w):
            old = np.clip(a[x, y], 0, 255)
            key = tuple((old // 8).astype(int))
            new = lut.get(key)
            if new is None:
                new = nearest(old, palette)
                lut[key] = new
            a[x, y] = new
            err = old - new
            if y + 1 < w:
                a[x, y + 1] += err * 7 / 16
            if x + 1 < h:
                if y > 0:
                    a[x + 1, y - 1] += err * 3 / 16
                a[x + 1, y] += err * 5 / 16
                if y + 1 < w:
                    a[x + 1, y + 1] += err * 1 / 16
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def bayer(img, palette=VGA16, spread=64.0):
    a = np.asarray(img.convert("RGB"), dtype=np.float64)
    h, w, _ = a.shape
    tile = np.tile(BAYER8, (h // 8 + 1, w // 8 + 1))[:h, :w]
    a = np.clip(a + tile[:, :, None] * spread, 0, 255)
    flat = a.reshape(-1, 3)
    # Vectorised nearest-palette in chunks.
    out = np.empty_like(flat)
    for i in range(0, len(flat), 8192):
        chunk = flat[i:i + 8192]
        d = ((chunk[:, None, :] - palette[None, :, :]) ** 2).sum(axis=2)
        out[i:i + 8192] = palette[np.argmin(d, axis=1)]
    return Image.fromarray(out.reshape(h, w, 3).astype(np.uint8))


def load(name):
    return Image.open(os.path.join(SRC, name)).convert("RGB")


def save(img, name):
    path = os.path.join(OUT, name)
    img.save(path, optimize=True)
    print(f"{name:28s} {img.size[0]}x{img.size[1]}  {os.path.getsize(path)//1024}KB")


def photo(src, box, size, name):
    im = load(src)
    if box:
        im = im.crop(box)
    im = im.resize(size, Image.LANCZOS)
    save(floyd_steinberg(im), name)


def main():
    # Welcome art: portrait crop of Juno's desk (CRT + mug + harbour window).
    photo("desk-src.webp", (110, 10, 650, 640), (360, 420), "welcome-desk.png")
    # Wallpapers (guest options in Display Properties; teal stays default).
    photo("harbour-src.webp", None, (800, 500), "wallpaper-harbour.png")
    photo("pasture-src.webp", None, (800, 500), "wallpaper-pasture.png")
    # kunanyi / Mt Wellington: snow-capped crop out of the pasture frame.
    photo("pasture-src.webp", (0, 60, 620, 440), (640, 392), "wallpaper-kunanyi.png")
    # Paint's half-finished harbour + Pictures folder files Juno owns.
    photo("harbour-src.webp", (60, 40, 900, 580), (560, 360), "paint-harbour.png")
    photo("harbour-src.webp", None, (480, 300), "pic-harbour.png")
    photo("pasture-src.webp", None, (480, 300), "pic-pasture.png")
    photo("desk-src.webp", None, (480, 300), "pic-desk.png")

    # Kiln vessel: cut the cream vessel out of its white studio backdrop.
    # Alpha from distance-to-white, tightened so the soft shadow drops out;
    # RGB dithered so glaze tinting in Kiln still reads as a period file.
    v = load("vessel-src.webp").resize((384, 384), Image.LANCZOS)
    a = np.asarray(v, dtype=np.float64)
    dist = 255.0 - a.min(axis=2)              # 0 on pure white
    alpha = np.clip((dist - 14) * 9, 0, 255).astype(np.uint8)
    rgb = np.asarray(floyd_steinberg(v))
    rgba = np.dstack([rgb, alpha])
    save(Image.fromarray(rgba, "RGBA"), "kiln-vessel.png")

    # Splash sky: Bayer-banded dusk gradient (flat art, VGA-16).
    w, h = 800, 500
    grad = np.zeros((h, w, 3), dtype=np.float64)
    stops = [(0.0, (0, 0, 85)), (0.45, (0, 85, 170)), (0.72, (0, 170, 170)),
             (0.88, (255, 170, 85)), (1.0, (170, 85, 0))]
    for y in range(h):
        t = y / (h - 1)
        for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
            if t0 <= t <= t1:
                f = (t - t0) / max(t1 - t0, 1e-6)
                grad[y, :, :] = [c0[i] + (c1[i] - c0[i]) * f for i in range(3)]
                break
    save(bayer(Image.fromarray(grad.astype(np.uint8)), spread=72), "splash-sky.png")

    # Fieldnotes tape-box header: drawn flat, then Bayer-dithered.
    tape = Image.new("RGB", (560, 120), (246, 234, 216))
    d = ImageDraw.Draw(tape)
    d.rectangle([0, 0, 559, 26], fill=(192, 80, 30))
    d.rectangle([0, 94, 559, 119], fill=(38, 32, 25))
    for cx in (86, 474):                       # reels
        d.ellipse([cx - 38, 32, cx + 38, 92], outline=(38, 32, 25), width=5)
        d.ellipse([cx - 9, 52, cx + 9, 72], fill=(38, 32, 25))
        for ang in range(0, 360, 60):
            import math
            x = cx + 27 * math.cos(math.radians(ang))
            y = 62 + 22 * math.sin(math.radians(ang))
            d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=(246, 234, 216),
                      outline=(38, 32, 25), width=3)
    try:
        font = ImageFont.load_default(size=30)
        small = ImageFont.load_default(size=17)
    except TypeError:                          # older Pillow
        font = small = ImageFont.load_default()
    d.text((150, 36), "TAPE 1147", fill=(38, 32, 25), font=font)
    d.text((150, 72), "REGATTA DAWN SHOW - 1994", fill=(138, 59, 18), font=small)
    save(bayer(tape, spread=40), "tape-header.png")


if __name__ == "__main__":
    main()
