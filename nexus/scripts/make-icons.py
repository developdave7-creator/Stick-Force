#!/usr/bin/env python3
"""Generates every icon/splash asset from code (original artwork, no external files).
Run:  python3 scripts/make-icons.py      (needs Pillow)"""
import os, math
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = 1024

def glow(im, color, radius, strength=1.0):
    layer = im.filter(ImageFilter.GaussianBlur(radius))
    return layer

def logo(size=S, transparent_bg=False, padding=0.0):
    """Stickman warrior silhouette with sword in front of a glowing rift."""
    base = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(base)
    if not transparent_bg:
        for y in range(S):
            t = y / S
            c = (int(10 + 30 * t), int(8 + 14 * t), int(30 + 60 * t), 255)
            d.line([(0, y), (S, y)], fill=c)
    # rift: jagged glowing crack
    rift = Image.new('RGBA', (S, S), (0, 0, 0, 0)); rd = ImageDraw.Draw(rift)
    pts = [(560, 40), (480, 200), (560, 330), (450, 470), (540, 610), (470, 760), (520, 980)]
    rd.line(pts, fill=(79, 216, 255, 255), width=26, joint='curve')
    base = Image.alpha_composite(base, glow(rift, None, 34))
    base = Image.alpha_composite(base, glow(rift, None, 12))
    base = Image.alpha_composite(base, rift.filter(ImageFilter.GaussianBlur(1.5)))
    fig = Image.new('RGBA', (S, S), (0, 0, 0, 0)); fd = ImageDraw.Draw(fig)
    col = (232, 240, 255, 255); w = 34
    hip = (470, 640); sh = (500, 430); head = (515, 345)
    fd.line([hip, sh], fill=col, width=w)                       # torso
    fd.ellipse([head[0]-52, head[1]-52, head[0]+52, head[1]+52], outline=col, width=w-8, fill=(10, 12, 24, 255))
    fd.line([hip, (560, 740), (520, 880)], fill=col, width=w, joint='curve')   # front leg
    fd.line([hip, (400, 760), (340, 870)], fill=col, width=w, joint='curve')   # back leg
    fd.line([sh, (610, 520), (700, 470)], fill=col, width=w, joint='curve')    # sword arm
    fd.line([sh, (410, 500), (380, 580)], fill=col, width=w, joint='curve')    # off arm
    # sword
    fd.line([(700, 470), (880, 190)], fill=(255, 255, 255, 255), width=24)
    fd.line([(660, 440), (745, 500)], fill=(255, 201, 77, 255), width=22)
    # shield
    fd.ellipse([300, 520, 420, 640], fill=(40, 54, 90, 255), outline=(255, 201, 77, 255), width=12)
    base = Image.alpha_composite(base, glow(fig, None, 18).point(lambda v: v // 2 if False else v))
    base = Image.alpha_composite(base, fig)
    if padding:
        canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0)); k = 1 - 2 * padding; sm = base.resize((int(S * k), int(S * k)), Image.LANCZOS)
        canvas.paste(sm, (int(S * padding), int(S * padding))); base = canvas
    return base.resize((size, size), Image.LANCZOS)

def rounded(im, r=0.2):
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.size[0]-1, im.size[1]-1], radius=int(im.size[0]*r), fill=255)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0)); out.paste(im, (0, 0), m); return out

def save(im, *parts):
    p = os.path.join(ROOT, *parts); os.makedirs(os.path.dirname(p), exist_ok=True); im.save(p); return p

full = logo(S)
save(rounded(full), 'build', 'icon.png')
save(rounded(full, 0.2).resize((512, 512), Image.LANCZOS), 'public', 'icon.png')
ico = rounded(full).resize((256, 256), Image.LANCZOS)
save(ico, 'build', 'icon.ico') if False else ico.save(os.path.join(ROOT, 'build', 'icon.ico'), sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])

# Android launcher assets
dens = {'mdpi': (48, 108), 'hdpi': (72, 162), 'xhdpi': (96, 216), 'xxhdpi': (144, 324), 'xxxhdpi': (192, 432)}
for name, (legacy, adaptive) in dens.items():
    leg = rounded(logo(legacy), 0.18)
    save(leg, 'resources', 'android', f'mipmap-{name}', 'ic_launcher.png')
    rnd = logo(legacy); m = Image.new('L', rnd.size, 0); ImageDraw.Draw(m).ellipse([0, 0, legacy-1, legacy-1], fill=255)
    o = Image.new('RGBA', rnd.size, (0, 0, 0, 0)); o.paste(rnd, (0, 0), m); save(o, 'resources', 'android', f'mipmap-{name}', 'ic_launcher_round.png')
    fg = logo(adaptive, transparent_bg=True, padding=0.2)   # keep art inside the adaptive-icon safe zone
    save(fg, 'resources', 'android', f'mipmap-{name}', 'ic_launcher_foreground.png')

# Splash (landscape)
W, H = 1920, 1080
sp = Image.new('RGBA', (W, H), (5, 6, 12, 255)); sd = ImageDraw.Draw(sp)
for y in range(H): sd.line([(0, y), (W, y)], fill=(5 + int(20 * y / H), 6 + int(8 * y / H), 12 + int(40 * y / H), 255))
lg = logo(520, transparent_bg=True, padding=0.04); sp.alpha_composite(lg, ((W - 520) // 2, (H - 520) // 2 - 40))
save(sp.convert('RGB'), 'resources', 'android', 'splash.png')
print('icons generated')
