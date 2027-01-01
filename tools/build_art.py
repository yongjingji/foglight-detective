"""Build the original SVG artwork for Foglight Files.

Usage:  python tools/build_art.py
Output: assets/scenes/*.svg, assets/portraits/*.svg
The artwork is intentionally self-contained (no external images or fonts needed).
"""

from __future__ import annotations

import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCENES = ROOT / "assets" / "scenes"
PORTRAITS = ROOT / "assets" / "portraits"
SCENES.mkdir(parents=True, exist_ok=True)
PORTRAITS.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# shared SVG helpers
# ---------------------------------------------------------------------------

def stops(*items: tuple) -> str:
    out = []
    for item in items:
        if len(item) == 2:
            offset, color = item
            opacity = None
        else:
            offset, color, opacity = item
        op = f' stop-opacity="{opacity}"' if opacity is not None else ""
        out.append(f'<stop offset="{offset}" stop-color="{color}"{op}/>')
    return "".join(out)


def linear(gid: str, *items: tuple, x1=0, y1=0, x2=0, y2=1) -> str:
    return (
        f'<linearGradient id="{gid}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">'
        f'{stops(*items)}</linearGradient>'
    )


def radial(gid: str, *items: tuple, cx=0.5, cy=0.5, r=0.5) -> str:
    return (
        f'<radialGradient id="{gid}" cx="{cx}" cy="{cy}" r="{r}">'
        f'{stops(*items)}</radialGradient>'
    )


def scene_open(title: str, desc: str, defs: str, body: str) -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900" role="img" aria-labelledby="title desc">
  <title id="title">{title}</title>
  <desc id="desc">{desc}</desc>
  <defs>
    {defs}
  </defs>
  {body}
</svg>
'''


def starfield(seed: int, count: int, x0=0, x1=1600, y0=0, y1=360) -> str:
    rng = random.Random(seed)
    parts = []
    for _ in range(count):
        x = rng.uniform(x0, x1)
        y = rng.uniform(y0, y1)
        r = rng.choice([0.8, 1.0, 1.2, 1.6, 2.0])
        o = rng.uniform(0.2, 0.75)
        parts.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="#f5ead3" opacity="{o:.2f}"/>')
    return "".join(parts)


def gear(cx: float, cy: float, r: float, teeth: int, color="#b98a4b", teeth_h=10, stroke="#0d1917", sw=2, inner=None, opacity=1.0) -> str:
    """A simple cog made of a ring plus radial teeth."""
    parts = [f'<g opacity="{opacity}">']
    for i in range(teeth):
        angle = math.radians(i * 360 / teeth)
        x1 = cx + math.cos(angle) * r
        y1 = cy + math.sin(angle) * r
        x2 = cx + math.cos(angle) * (r + teeth_h)
        y2 = cy + math.sin(angle) * (r + teeth_h)
        parts.append(
            f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
            f'stroke="{color}" stroke-width="{max(8, teeth_h * 1.25):.1f}" stroke-linecap="round"/>'
        )
    parts.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{color}" stroke-width="{max(12, r * 0.16):.1f}"/>')
    parts.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{stroke}" stroke-width="{sw}" opacity=".75"/>')
    rr = inner if inner is not None else r * 0.48
    parts.append(f'<circle cx="{cx}" cy="{cy}" r="{rr:.1f}" fill="{color}" stroke="{stroke}" stroke-width="{sw}" opacity=".92"/>')
    parts.append(f'<circle cx="{cx}" cy="{cy}" r="{max(4, rr * .26):.1f}" fill="{stroke}"/>')
    for i in range(4):
        a = math.radians(i * 90 + 20)
        parts.append(
            f'<line x1="{cx + math.cos(a) * rr * 0.35:.1f}" y1="{cy + math.sin(a) * rr * 0.35:.1f}" '
            f'x2="{cx + math.cos(a) * rr * 0.82:.1f}" y2="{cy + math.sin(a) * rr * 0.82:.1f}" '
            f'stroke="{stroke}" stroke-width="{max(3, rr * .09):.1f}" stroke-linecap="round" opacity=".65"/>'
        )
    parts.append("</g>")
    return "".join(parts)


def fog_ellipse(cx, cy, rx, ry, color="#b7cbc5", opacity=0.18, blur="fogBlur") -> str:
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="{color}" opacity="{opacity}" filter="url(#{blur})"/>'


def glow(cx, cy, r, color="#e9b46c", opacity=0.35) -> str:
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{color}" opacity="{opacity}" filter="url(#softGlow)"/>'


SOFT_DEFS = '''
<filter id="fogBlur" x="-60%" y="-100%" width="220%" height="300%"><feGaussianBlur stdDeviation="30"/></filter>
<filter id="fogBlurSmall" x="-60%" y="-100%" width="220%" height="300%"><feGaussianBlur stdDeviation="14"/></filter>
<filter id="softGlow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="18"/></filter>
<filter id="tinyGlow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="5"/></filter>
'''


# ---------------------------------------------------------------------------
# Scene 01: the clock tower at night (alley)
# ---------------------------------------------------------------------------

def scene_clocktower_alley() -> str:
    defs = "".join([
        SOFT_DEFS,
        linear("sky", (0, "#06100f"), (0.5, "#102827"), (1, "#23423d")),
        radial("moon", (0, "#f7edcf"), (0.7, "#e2cf9f"), (1, "#b89b63")),
        radial("moonHalo", (0, "#f7e8bd", 0.5), (0.45, "#e8cf99", 0.16), (1, "#e8cf99", 0)),
        linear("tower", (0, "#344b45"), (0.55, "#223b36"), (1, "#142824")),
        linear("towerSide", (0, "#3d5850"), (1, "#172c28")),
        linear("roof", (0, "#1e3834"), (1, "#0c1c1a")),
        radial("clockFace", (0, "#fff3d0"), (0.68, "#f0d596"), (1, "#b88d4e")),
        linear("window", (0, "#ffe6a9"), (1, "#d78f39")),
        linear("street", (0, "#16302c"), (1, "#071312")),
        linear("lightCone", (0, "#f6cb86", 0.32), (1, "#f6cb86", 0)),
        linear("boothWood", (0, "#3d2d21"), (1, "#1d1713")),
        radial("lampHalo", (0, "#ffd896", 0.48), (0.5, "#f2b361", 0.14), (1, "#f2b361", 0)),
        linear("haze", (0, "#7fa29a", 0), (0.5, "#7fa29a", 0.16), (1, "#7fa29a", 0)),
    ])
    b = []
    # sky and moon
    b.append('<rect width="1600" height="900" fill="url(#sky)"/>')
    b.append(starfield(13, 90, 0, 1600, 0, 390))
    b.append('<circle cx="1270" cy="172" r="300" fill="url(#moonHalo)"/>')
    b.append('<circle cx="1270" cy="172" r="92" fill="url(#moon)"/>')
    b.append('<circle cx="1240" cy="148" r="18" fill="#cdb987" opacity=".38"/>')
    b.append('<circle cx="1302" cy="200" r="26" fill="#cdb987" opacity=".26"/>')
    b.append('<circle cx="1260" cy="218" r="9" fill="#cdb987" opacity=".25"/>')
    # thin clouds around moon
    for cx, cy, rx, ry, op in [(1150, 215, 280, 26, .16), (1420, 120, 240, 20, .13), (900, 140, 300, 22, .09)]:
        b.append(fog_ellipse(cx, cy, rx, ry, "#b8c9c2", op))
    # far skyline
    b.append('<path d="M0 610 L0 540 L60 540 L60 500 L130 500 L130 552 L210 552 L210 512 L262 512 L262 560 L350 560 L350 520 L410 520 L410 570 L520 570 L520 542 L590 542 L590 900 L0 900 Z" fill="#0b1e1c"/>')
    b.append('<path d="M930 900 L930 548 L1010 548 L1010 505 L1082 505 L1082 552 L1160 552 L1160 520 L1240 520 L1240 568 L1320 568 L1320 532 L1400 532 L1400 576 L1480 576 L1480 540 L1600 540 L1600 900 Z" fill="#0b1f1d"/>')
    # distant lit windows
    rng = random.Random(7)
    for side in ("left", "right"):
        for _ in range(16):
            if side == "left":
                x = rng.uniform(20, 540)
                y = rng.uniform(575, 660)
            else:
                x = rng.uniform(950, 1580)
                y = rng.uniform(590, 680)
            b.append(f'<rect x="{x:.0f}" y="{y:.0f}" width="{rng.choice([7, 9, 11])}" height="{rng.choice([10, 14])}" fill="#e3a95a" opacity="{rng.uniform(.22, .65):.2f}"/>')
    # distant fog band
    b.append(fog_ellipse(800, 610, 780, 34, "#a8c0b9", .13))
    # tower spire
    b.append('<path d="M700 24 L575 172 L825 172 Z" fill="url(#roof)" stroke="#6e8f82" stroke-opacity=".25" stroke-width="2"/>')
    b.append('<path d="M700 24 L700 172" stroke="#9db5a9" stroke-opacity=".22" stroke-width="2"/>')
    b.append('<path d="M700 24 L700 4" stroke="#d9b36f" stroke-width="4" stroke-linecap="round"/>')
    b.append('<circle cx="700" cy="30" r="9" fill="#d9b36f"/>')
    # spire small dormer
    b.append('<path d="M655 140 L700 98 L745 140 Z" fill="#1b3531" stroke="#7b988c" stroke-opacity=".25"/>')
    b.append('<rect x="686" y="122" width="28" height="22" rx="4" fill="#e4ae5e" opacity=".65"/>')
    # tower body
    b.append('<rect x="590" y="170" width="220" height="710" fill="url(#tower)"/>')
    b.append('<rect x="810" y="170" width="34" height="710" fill="url(#towerSide)" opacity=".85"/>')
    b.append('<rect x="616" y="186" width="168" height="660" fill="none" stroke="#91ab9e" stroke-opacity=".18" stroke-width="2"/>')
    # stone courses
    for y in range(196, 840, 46):
        b.append(f'<line x1="616" y1="{y}" x2="784" y2="{y}" stroke="#0c1d1a" stroke-opacity=".3" stroke-width="1.5"/>')
        off = 34 if (y // 46) % 2 else 0
        for x in range(636 + off, 784, 68):
            b.append(f'<line x1="{x}" y1="{y}" x2="{x}" y2="{y+46}" stroke="#0c1d1a" stroke-opacity=".2" stroke-width="1.4"/>')
    # belfry arches under spire
    for ax in (642, 700, 758):
        b.append(f'<path d="M{ax-18} 238 L{ax-18} 200 Q{ax} 170 {ax+18} 200 L{ax+18} 238 Z" fill="#081513" stroke="#8fa79b" stroke-opacity=".22" stroke-width="2"/>')
        b.append(f'<line x1="{ax}" y1="184" x2="{ax}" y2="238" stroke="#5e7a70" stroke-opacity=".5" stroke-width="1.5"/>')
    # clock face
    cx, cy, r = 700, 330, 98
    b.append(glow(cx, cy, 172, "#f0c983", .26))
    b.append(f'<circle cx="{cx}" cy="{cy}" r="{r+14}" fill="#142a26" stroke="#c39a5a" stroke-width="7"/>')
    b.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="url(#clockFace)" stroke="#6e512c" stroke-width="4"/>')
    b.append(f'<circle cx="{cx}" cy="{cy}" r="{r-12}" fill="none" stroke="#7a5a31" stroke-opacity=".42" stroke-width="1.5"/>')
    for i in range(60):
        a = math.radians(i * 6)
        r1 = r - (16 if i % 5 == 0 else 10)
        r2 = r - 6
        b.append(
            f'<line x1="{cx + math.sin(a) * r1:.1f}" y1="{cy - math.cos(a) * r1:.1f}" '
            f'x2="{cx + math.sin(a) * r2:.1f}" y2="{cy - math.cos(a) * r2:.1f}" '
            f'stroke="#3b2c1b" stroke-width="{3.2 if i % 5 == 0 else 1.2}" opacity="{.85 if i % 5 == 0 else .5}" stroke-linecap="round"/>'
        )
    for i, (num, ang) in enumerate([("XII", 0), ("III", 90), ("VI", 180), ("IX", 270)]):
        a = math.radians(ang)
        nx, ny = cx + math.sin(a) * (r - 34), cy - math.cos(a) * (r - 34) + 7
        b.append(f'<text x="{nx:.1f}" y="{ny:.1f}" text-anchor="middle" font-family="Georgia, serif" font-size="22" font-weight="700" fill="#3d2d19">{num}</text>')
    # hands at midnight, just past 12
    b.append(f'<line x1="{cx}" y1="{cy}" x2="{cx+2}" y2="{cy-58}" stroke="#231a10" stroke-width="9" stroke-linecap="round"/>')
    b.append(f'<line x1="{cx}" y1="{cy}" x2="{cx+5}" y2="{cy-74}" stroke="#231a10" stroke-width="5" stroke-linecap="round"/>')
    b.append(f'<circle cx="{cx}" cy="{cy}" r="9" fill="#c59a55" stroke="#2a1e11" stroke-width="2"/>')
    # extra little hammer + wire (the 13th chime clue)
    b.append(f'<path d="M741 401 q20 15 41 10" fill="none" stroke="#d6b077" stroke-width="2.5" opacity=".9"/>')
    b.append('<line x1="781" y1="410" x2="803" y2="431" stroke="#d6b077" stroke-width="5" stroke-linecap="round"/>')
    b.append('<path d="M793 420 l18 10 l-9 14 l-18 -9 z" fill="#a97d42" stroke="#1c2b25" stroke-width="2"/>')
    b.append('<circle cx="746" cy="404" r="4.5" fill="#e7c184"/>')
    # workshop window
    b.append(glow(700, 552, 122, "#f0b25d", .25))
    b.append('<path d="M650 594 L650 490 Q700 446 750 490 L750 594 Z" fill="#3c2f1e" stroke="#9b7a4d" stroke-width="5"/>')
    b.append('<path d="M660 586 L660 495 Q700 459 740 495 L740 586 Z" fill="url(#window)"/>')
    b.append('<line x1="700" y1="463" x2="700" y2="590" stroke="#48321d" stroke-width="5"/>')
    b.append('<line x1="658" y1="530" x2="742" y2="530" stroke="#48321d" stroke-width="5"/>')
    b.append('<line x1="658" y1="560" x2="742" y2="560" stroke="#48321d" stroke-width="3" opacity=".65"/>')
    # tiny gear silhouette inside the window
    b.append('<circle cx="682" cy="570" r="13" fill="none" stroke="#6d471f" stroke-width="5" opacity=".75"/>')
    b.append('<circle cx="717" cy="566" r="8" fill="none" stroke="#6d471f" stroke-width="4" opacity=".6"/>')
    # window sill
    b.append('<rect x="634" y="594" width="132" height="11" rx="3" fill="#4d3a25" stroke="#a17f50" stroke-width="2"/>')
    # drain pipe at the left edge of the tower (clue)
    b.append('<rect x="576" y="186" width="14" height="590" fill="#253c37" stroke="#0b1917" stroke-width="2"/>')
    for y in range(220, 760, 82):
        b.append(f'<rect x="571" y="{y}" width="24" height="9" rx="3" fill="#506a60" opacity=".8"/>')
    b.append('<path d="M576 760 q-20 40 0 66" fill="none" stroke="#253c37" stroke-width="14" stroke-linecap="round"/>')
    # iron inspection stair on tower's right (clue)
    stair = []
    sx0, sy0 = 872, 720
    for i in range(7):
        y1 = 720 - i * 46
        y2 = y1 - 46
        xa, xb = (884, 962) if i % 2 == 0 else (962, 884)
        stair.append(f'<line x1="{xa}" y1="{y1}" x2="{xa}" y2="{y2}" stroke="#50675d" stroke-width="5" stroke-linecap="round"/>')
        stair.append(f'<line x1="{xb}" y1="{y1}" x2="{xb}" y2="{y2}" stroke="#50675d" stroke-width="5" stroke-linecap="round"/>')
        for k in range(1, 5):
            t = k / 5
            px = xa + (xb - xa) * t
            py = y1 + (y2 - y1) * t
            stair.append(f'<line x1="{px:.1f}" y1="{py:.1f}" x2="{px:.1f}" y2="{py+6:.1f}" stroke="#879c90" stroke-width="2" opacity=".55"/>')
    stair.append('<line x1="884" y1="720" x2="884" y2="444" stroke="#3a4f47" stroke-width="3" opacity=".6"/>')
    stair.append('<line x1="962" y1="720" x2="962" y2="444" stroke="#3a4f47" stroke-width="3" opacity=".6"/>')
    stair.append('<line x1="884" y1="446" x2="962" y2="446" stroke="#50675d" stroke-width="5"/>')
    b.append("".join(stair))
    b.append('<rect x="846" y="438" width="114" height="16" rx="3" fill="#3c2d20" stroke="#846744" stroke-width="2"/>')
    b.append('<path d="M846 438 L846 408 L960 408 L960 438" fill="none" stroke="#3e3327" stroke-width="4"/>')
    # tower base / doorway (not interactive)
    b.append('<path d="M666 880 L666 792 Q700 752 734 792 L734 880 Z" fill="#0a1917" stroke="#3e574d" stroke-width="3"/>')
    b.append('<line x1="700" y1="764" x2="700" y2="880" stroke="#2e443c" stroke-width="2"/>')
    # left townhouses
    b.append('<path d="M0 900 L0 520 L128 520 L128 476 L250 476 L250 545 L330 545 L330 500 L440 500 L440 548 L540 548 L540 900 Z" fill="#152e2b"/>')
    b.append('<path d="M0 520 L128 520 L128 476 L145 476 L145 520 Z" fill="#0b1e1c"/>')
    # left shopfront with hanging sign
    b.append('<rect x="42" y="620" width="168" height="160" fill="#0a1918" stroke="#3b544c" stroke-width="2"/>')
    b.append('<rect x="58" y="642" width="136" height="92" fill="#d69a4e" opacity=".76"/>')
    b.append('<line x1="126" y1="642" x2="126" y2="734" stroke="#3a2715" stroke-width="5"/>')
    b.append('<rect x="58" y="738" width="136" height="14" fill="#2c3c35"/>')
    b.append('<path d="M58 642 h136 v20 h-136 z" fill="#2e3f37" opacity=".55"/>')
    # awning above shop
    b.append('<path d="M30 606 L218 606 L240 648 L10 648 Z" fill="#2f423c" stroke="#7d988d" stroke-opacity=".3"/>')
    for i in range(7):
        x = 16 + i * 31
        b.append(f'<path d="M{x} 648 L{x+15} 606" stroke="#17312e" stroke-width="4" opacity=".6"/>')
    # street lamp
    b.append('<line x1="308" y1="470" x2="308" y2="820" stroke="#0a1716" stroke-width="9"/>')
    b.append('<path d="M308 476 Q308 438 356 438 L368 438" fill="none" stroke="#0a1716" stroke-width="7"/>')
    b.append('<path d="M356 432 L382 432 L376 468 L362 468 Z" fill="#e7b262" stroke="#1b2a25" stroke-width="4"/>')
    b.append('<path d="M356 432 L382 432 L369 418 Z" fill="#1b2a25"/>')
    b.append('<circle cx="369" cy="452" r="76" fill="url(#lampHalo)"/>')
    b.append('<path d="M350 468 L388 468 L520 900 L160 900 Z" fill="url(#lightCone)" opacity=".55"/>')
    # hanging clockmaker's sign from lamp post
    b.append('<line x1="308" y1="516" x2="392" y2="516" stroke="#0a1716" stroke-width="4"/>')
    b.append('<line x1="326" y1="516" x2="326" y2="544" stroke="#0a1716" stroke-width="2.5"/>')
    b.append('<line x1="366" y1="516" x2="366" y2="544" stroke="#0a1716" stroke-width="2.5"/>')
    b.append('<rect x="314" y="544" width="64" height="46" rx="5" fill="#e8d5ac" stroke="#3c2b18" stroke-width="3"/>')
    b.append('<circle cx="346" cy="566" r="14" fill="none" stroke="#3c2b18" stroke-width="3"/>')
    b.append('<line x1="346" y1="566" x2="346" y2="557" stroke="#3c2b18" stroke-width="2.5" stroke-linecap="round"/>')
    b.append('<line x1="346" y1="566" x2="353" y2="570" stroke="#3c2b18" stroke-width="2.5" stroke-linecap="round"/>')
    # right townhouses
    b.append('<path d="M1010 900 L1010 520 L1090 520 L1090 474 L1220 474 L1220 552 L1310 552 L1310 488 L1430 488 L1430 540 L1510 540 L1510 498 L1600 498 L1600 900 Z" fill="#132825"/>')
    b.append('<path d="M1310 552 L1310 488 L1350 488 L1372 552 Z" fill="#2a423c"/>')
    # right lit windows
    for x, y, w, h in [(1056, 590, 34, 52), (1120, 590, 34, 52), (1154, 660, 26, 40), (1512, 590, 38, 56), (1460, 650, 28, 46)]:
        b.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#d99b4b" opacity=".62" stroke="#3b2a18" stroke-width="3"/>')
        b.append(f'<line x1="{x+w/2}" y1="{y}" x2="{x+w/2}" y2="{y+h}" stroke="#3b2a18" stroke-width="2.5"/>')
    # guard booth (clue)
    b.append(glow(1364, 692, 130, "#efb05d", .25))
    b.append('<path d="M1298 640 L1364 590 L1430 640 Z" fill="#4b3626" stroke="#17110d" stroke-width="4"/>')
    b.append('<rect x="1310" y="640" width="108" height="150" fill="url(#boothWood)" stroke="#0f0c09" stroke-width="4"/>')
    b.append('<rect x="1328" y="662" width="72" height="58" fill="url(#window)" stroke="#20150d" stroke-width="4"/>')
    b.append('<line x1="1364" y1="662" x2="1364" y2="720" stroke="#20150d" stroke-width="3"/>')
    b.append('<line x1="1328" y1="691" x2="1400" y2="691" stroke="#20150d" stroke-width="3"/>')
    b.append('<rect x="1328" y="744" width="72" height="46" fill="#241a13" stroke="#0d0906" stroke-width="2.5"/>')
    b.append('<circle cx="1392" cy="768" r="3.5" fill="#d3a25e"/>')
    b.append('<rect x="1300" y="790" width="128" height="10" fill="#0c0d0c"/>')
    b.append('<rect x="1312" y="600" width="8" height="8" fill="#b79157" opacity=".6"/>')
    b.append('<rect x="1408" y="600" width="8" height="8" fill="#b79157" opacity=".6"/>')
    # black sedan (clue)
    b.append('<g>')
    b.append('<ellipse cx="1110" cy="838" rx="150" ry="16" fill="#020707" opacity=".6"/>')
    b.append('<path d="M1012 822 Q1000 790 1024 778 L1064 772 L1108 738 Q1130 724 1172 724 L1210 724 Q1234 726 1248 748 L1276 772 Q1300 778 1304 800 L1304 822 Z" fill="#0a1413" stroke="#40544d" stroke-width="2.5"/>')
    b.append('<path d="M1070 772 L1114 744 Q1140 732 1170 732 L1198 732 L1224 772 Z" fill="#14302d" stroke="#4e6960" stroke-width="2"/>')
    b.append('<line x1="1146" y1="732" x2="1146" y2="772" stroke="#4e6960" stroke-width="2"/>')
    b.append('<rect x="1008" y="798" width="16" height="16" rx="5" fill="#b9603f" opacity=".85"/>')
    b.append('<rect x="1286" y="798" width="16" height="16" rx="5" fill="#b9603f" opacity=".8"/>')
    for wx in (1058, 1242):
        b.append(f'<circle cx="{wx}" cy="824" r="23" fill="#050b0a" stroke="#2e403b" stroke-width="5"/>')
        b.append(f'<circle cx="{wx}" cy="824" r="8" fill="#6e8279" opacity=".6"/>')
    b.append('<rect x="1034" y="800" width="66" height="8" rx="4" fill="#1b312d" stroke="#3e564e" opacity=".6"/>')
    b.append('<rect x="1148" y="804" width="96" height="3" fill="#7b8f86" opacity=".22"/>')
    b.append('</g>')
    # foreground street
    b.append('<path d="M0 812 Q400 790 800 812 T1600 806 L1600 900 L0 900 Z" fill="url(#street)"/>')
    # wet cobblestones
    rng = random.Random(29)
    for _ in range(46):
        x = rng.uniform(0, 1600)
        y = rng.uniform(820, 895)
        w = rng.uniform(26, 64)
        b.append(f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{w:.0f}" ry="{rng.uniform(3, 6):.1f}" fill="#203b36" opacity="{rng.uniform(.25, .55):.2f}"/>')
    for x, w, col in [(690, 66, "#e6aa58"), (360, 96, "#d79a54"), (1270, 110, "#e3aa5f"), (1110, 90, "#9fb6ad")]:
        b.append(f'<rect x="{x}" y="{855}" width="{w}" height="5" rx="2.5" fill="{col}" opacity=".2"/>')
        b.append(f'<rect x="{x+14}" y="{866}" width="{w*.55:.0f}" height="3" rx="1.5" fill="{col}" opacity=".12"/>')
    # low fog layers
    b.append(fog_ellipse(260, 770, 420, 48, "#a7beb7", .25))
    b.append(fog_ellipse(770, 820, 380, 36, "#b7cac3", .2))
    b.append(fog_ellipse(1290, 800, 480, 52, "#9fb8b1", .25))
    b.append(fog_ellipse(800, 690, 800, 22, "#b5cac3", .09))
    b.append(fog_ellipse(900, 880, 900, 30, "#94aaa3", .16))
    # warm reflection under windows
    b.append('<ellipse cx="700" cy="820" rx="96" ry="18" fill="#e8aa55" opacity=".12" filter="url(#fogBlurSmall)"/>')
    b.append('<ellipse cx="1370" cy="810" rx="110" ry="18" fill="#e8aa55" opacity=".13" filter="url(#fogBlurSmall)"/>')
    # foreground stone wall on far left
    b.append('<path d="M0 780 L74 780 L94 900 L0 900 Z" fill="#0b1816"/>')
    b.append('<path d="M0 792 L60 792" stroke="#3a5148" stroke-width="3" opacity=".5"/>')
    return scene_open(
        "雾夜里的钟楼后巷",
        "钟楼在雾夜中亮着暖黄色的钟面，塔身右侧有检修梯，巷口停着一辆黑色轿车，旁边是守钟人的值夜小屋。",
        defs, "".join(b),
    )


# ---------------------------------------------------------------------------
# Scene 02: clock workshop interior
# ---------------------------------------------------------------------------

def scene_clocktower_workshop() -> str:
    defs = "".join([
        SOFT_DEFS,
        linear("wall", (0, "#14201c"), (0.55, "#241f17"), (1, "#1a1611")),
        linear("floor", (0, "#2b1c11"), (1, "#0d0b08")),
        linear("wood", (0, "#6e4a29"), (0.5, "#4b301a"), (1, "#2a1a0e")),
        linear("darkWood", (0, "#3a2817"), (1, "#160e08")),
        linear("brass", (0, "#f1cf8a"), (0.5, "#bd8d4c"), (1, "#6f4a22")),
        linear("clockGlass", (0, "#e9e2c4"), (0.5, "#b5b9a0"), (1, "#6e7f73")),
        linear("lampCone", (0, "#ffd792", 0.5), (1, "#ffd792", 0)),
        linear("doorLight", (0, "#a9c3bb", 0.32), (1, "#a9c3bb", 0)),
        radial("bulb", (0, "#fff1c8"), (0.4, "#ffc66d", 0.8), (1, "#ffb347", 0)),
        linear("glass", (0, "#d0d7bd"), (1, "#7e9389")),
        linear("ticker", (0, "#f3dfb5"), (1, "#c9a974")),
    ])
    b = ["<rect width='1600' height='900' fill='url(#wall)'/>"]
    # wall texture: beams and panels
    for x in (0, 260, 540, 900, 1180, 1450):
        b.append(f'<rect x="{x}" y="0" width="20" height="780" fill="#0c1310" opacity=".38"/>')
    b.append('<rect x="0" y="0" width="1600" height="96" fill="#0b1110" opacity=".55"/>')
    b.append('<rect x="0" y="96" width="1600" height="22" fill="url(#wood)" opacity=".7"/>')
    # floor
    b.append('<path d="M0 760 L1600 760 L1600 900 L0 900 Z" fill="url(#floor)"/>')
    for i in range(11):
        y = 770 + i * 14
        b.append(f'<line x1="0" y1="{y}" x2="1600" y2="{y}" stroke="#3d2a19" stroke-width="2" opacity=".5"/>')
    for x in range(-200, 1800, 240):
        b.append(f'<line x1="{x}" y1="760" x2="{x+140}" y2="900" stroke="#3d2a19" stroke-width="2" opacity=".35"/>')
    # cool light through broken door
    b.append('<path d="M0 170 L246 240 L246 772 L0 850 Z" fill="#203c38" opacity=".35"/>')
    b.append('<path d="M0 330 L238 410 L238 760 L0 815 Z" fill="url(#doorLight)"/>')
    # ---------------- door, left ----------------
    b.append('<rect x="74" y="196" width="184" height="586" fill="#0d1715" stroke="#4f3720" stroke-width="8"/>')
    # ajar, broken door leaf
    b.append('<path d="M88 226 L244 218 L270 752 L118 764 Z" fill="url(#wood)" stroke="#1b1109" stroke-width="5"/>')
    b.append('<path d="M100 238 L232 231 L256 738 L128 748 Z" fill="none" stroke="#a17342" stroke-opacity=".3" stroke-width="2"/>')
    for x in (140, 190, 228):
        b.append(f'<line x1="{x}" y1="228" x2="{x+24}" y2="752" stroke="#21150b" stroke-width="3" opacity=".5"/>')
    b.append('<circle cx="232" cy="514" r="12" fill="none" stroke="#c59c5c" stroke-width="5"/>')
    # broken iron bolt hanging
    b.append('<path d="M190 438 L300 424 L304 444 L196 462 Z" fill="#7c6a52" stroke="#16110c" stroke-width="3"/>')
    b.append('<path d="M292 424 q24 12 8 38" fill="none" stroke="#8e7c61" stroke-width="6" stroke-linecap="round"/>')
    b.append('<rect x="254" y="414" width="26" height="58" rx="4" fill="none" stroke="#5e5242" stroke-width="5"/>')
    # splinters
    b.append('<path d="M74 200 L108 252 L86 260 L70 214 Z" fill="#6b4a2b"/>')
    b.append('<path d="M254 210 L282 232 L260 246 L242 224 Z" fill="#6b4a2b"/>')
    # light spill
    b.append('<path d="M108 764 L270 752 L520 900 L60 900 Z" fill="url(#doorLight)" opacity=".55"/>')
    # ---------------- keys board ----------------
    b.append('<rect x="310" y="286" width="92" height="176" rx="5" fill="#3d2b1a" stroke="#8b673d" stroke-width="3"/>')
    b.append('<rect x="322" y="298" width="68" height="152" rx="2" fill="#21170e"/>')
    for row, y in enumerate((332, 370, 408)):
        for col, x in enumerate((340, 372)):
            b.append(f'<circle cx="{x}" cy="{y}" r="4" fill="#b28c53"/>')
            if not (row == 0 and col == 1):
                b.append(f'<line x1="{x}" y1="{y}" x2="{x}" y2="{y+22}" stroke="#b9a98c" stroke-width="3"/>')
                if row == 1 and col == 0:
                    b.append(f'<rect x="{x-7}" y="{y+22}" width="14" height="10" rx="2" fill="#b28c53"/>')
                elif row == 2 and col == 1:
                    b.append(f'<circle cx="{x}" cy="{y+27}" r="8" fill="none" stroke="#b9a98c" stroke-width="3"/>')
                else:
                    b.append(f'<circle cx="{x}" cy="{y+18}" r="5" fill="none" stroke="#b9a98c" stroke-width="2.5"/>')
        # little tag for third row
    b.append('<rect x="356" y="428" width="26" height="34" rx="2" fill="#d2bd91" transform="rotate(6 356 428)"/>')
    b.append('<path d="M330 428 L318 442" stroke="#a38456" stroke-width="2"/>')
    # ---------------- notice board ----------------
    b.append('<rect x="414" y="168" width="120" height="162" rx="4" fill="#4c3620" stroke="#8d6a41" stroke-width="3"/>')
    b.append('<rect x="426" y="180" width="96" height="138" rx="2" fill="#2a1d12"/>')
    b.append('<rect x="438" y="192" width="72" height="54" fill="#d8c69e" transform="rotate(-3 438 192)"/>')
    for yy in (206, 218, 230):
        b.append(f'<line x1="446" y1="{yy}" x2="500" y2="{yy-2}" stroke="#6a5a45" stroke-width="2" opacity=".7"/>')
    b.append('<circle cx="466" cy="194" r="3.5" fill="#a74334"/>')
    b.append('<rect x="444" y="258" width="70" height="42" fill="#c7b48b" transform="rotate(4 444 258)" opacity=".9"/>')
    b.append('<circle cx="504" cy="258" r="3" fill="#6e5b43"/>')
    b.append('<path d="M450 272 l18 10 l18 -14" fill="none" stroke="#6a5a45" stroke-width="2" opacity=".6"/>')
    b.append('<rect x="478" y="306" width="38" height="6" rx="3" fill="#bfa77b" transform="rotate(-5 478 306)" opacity=".7"/>')
    # ---------------- big clock movement / cabinet ----------------
    cx, cy, R = 720, 296, 198
    b.append(glow(cx, cy, 330, "#e4b56b", .12))
    # cabinet frame behind clock
    b.append('<rect x="530" y="116" width="386" height="430" rx="8" fill="#2c1f13" stroke="#8c673b" stroke-width="7"/>')
    b.append('<rect x="548" y="134" width="350" height="394" rx="4" fill="#19140e" stroke="#5b4126" stroke-width="3"/>')
    b.append(f'<circle cx="{cx}" cy="{cy}" r="{R+22}" fill="url(#darkWood)" stroke="#a47744" stroke-width="9"/>')
    b.append(f'<circle cx="{cx}" cy="{cy}" r="{R+13}" fill="none" stroke="#d8b171" stroke-width="2" opacity=".45"/>')
    b.append(f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="url(#clockGlass)" stroke="#553a1f" stroke-width="7"/>')
    # clock face numerals + ticks
    for i in range(60):
        a = math.radians(i * 6)
        r1 = R - (32 if i % 5 == 0 else 22)
        r2 = R - 14
        b.append(f'<line x1="{cx + math.sin(a) * r1:.1f}" y1="{cy - math.cos(a) * r1:.1f}" x2="{cx + math.sin(a) * r2:.1f}" y2="{cy - math.cos(a) * r2:.1f}" stroke="#2a3a32" stroke-width="{5 if i % 5 == 0 else 1.6}" opacity="{.8 if i % 5 == 0 else .45}" stroke-linecap="round"/>')
    for num, ang in [("XII", 0), ("III", 90), ("VI", 180), ("IX", 270)]:
        a = math.radians(ang)
        nx, ny = cx + math.sin(a) * (R - 62), cy - math.cos(a) * (R - 62) + 12
        b.append(f'<text x="{nx:.1f}" y="{ny:.1f}" text-anchor="middle" font-family="Georgia, serif" font-size="38" font-weight="700" fill="#26372f" opacity=".85">{num}</text>')
    # exposed inner mechanism
    b.append(f'<circle cx="{cx}" cy="{cy}" r="98" fill="#16231f" opacity=".72"/>')
    b.append(gear(cx - 28, cy + 22, 68, 20, "#b88b4e", 12, "#101814", 2.5, 32, .95))
    b.append(gear(cx + 52, cy - 32, 44, 14, "#d5ae6e", 11, "#101814", 2.2, 20, .95))
    b.append(gear(cx + 36, cy + 66, 30, 12, "#9b7540", 9, "#101814", 2, 13, .95))
    b.append(gear(cx - 90, cy - 64, 26, 10, "#c09a5c", 9, "#101814", 2, 11, .85))
    # empty core socket (the missing escapement) highlighted
    b.append(f'<circle cx="{cx-28}" cy="{cy+22}" r="45" fill="#0b1311" stroke="#e0b873" stroke-width="4" stroke-dasharray="7 7"/>')
    b.append(f'<circle cx="{cx-28}" cy="{cy+22}" r="28" fill="#1c2d27" stroke="#8d6b42" stroke-width="3"/>')
    b.append(f'<path d="M{cx-28} {cy+22} m-10 0 a10 10 0 1 1 20 0 a10 10 0 1 1 -20 0" fill="none" stroke="#d8b070" stroke-width="3"/>')
    b.append(f'<line x1="{cx-28}" y1="{cy+22}" x2="{cx-28}" y2="{cy-2}" stroke="#d8b070" stroke-width="4" stroke-linecap="round"/>')
    b.append(f'<line x1="{cx-28}" y1="{cy+22}" x2="{cx-8}" y2="{cy+34}" stroke="#d8b070" stroke-width="4" stroke-linecap="round"/>')
    # hands of the tower clock behind the mechanism
    b.append(f'<line x1="{cx}" y1="{cy}" x2="{cx}" y2="{cy-140}" stroke="#1b2a24" stroke-width="11" stroke-linecap="round" opacity=".85"/>')
    b.append(f'<line x1="{cx}" y1="{cy}" x2="{cx+92}" y2="{cy+30}" stroke="#1b2a24" stroke-width="8" stroke-linecap="round" opacity=".75"/>')
    b.append(f'<circle cx="{cx}" cy="{cy}" r="14" fill="#d3a45f" stroke="#2a1b0e" stroke-width="3"/>')
    # velvet case on top of the cabinet
    b.append('<rect x="820" y="128" width="82" height="31" rx="6" fill="#3a1518" stroke="#9e5e4e" stroke-width="2"/>')
    b.append('<ellipse cx="861" cy="142" rx="26" ry="8" fill="#110c0c" stroke="#774238" stroke-width="2"/>')
    b.append('<circle cx="861" cy="137" r="4" fill="#d6ad69"/>')
    # hatch / dark service opening behind the lower cabinet (hidden clue)
    b.append('<path d="M736 504 L870 498 L876 636 L742 648 Z" fill="#07100f" stroke="#49351f" stroke-width="5"/>')
    b.append('<path d="M748 514 L860 509 L864 624 L752 634 Z" fill="#0a1715" opacity=".9"/>')
    # ajar small iron door inside, cool rim light
    b.append('<path d="M758 520 L820 516 L832 632 L756 640 Z" fill="#182a27" stroke="#7a8f85" stroke-width="3"/>')
    b.append('<path d="M820 516 L868 506 L874 628 L832 632 Z" fill="#0d1a18" stroke="#415a51" stroke-width="2"/>')
    b.append('<circle cx="833" cy="572" r="9" fill="none" stroke="#b59058" stroke-width="4"/>')
    # wool tuft on the latch
    b.append('<path d="M866 566 q12 6 8 21 M868 568 q9 14 2 26 M870 566 q15 10 13 24" fill="none" stroke="#a9aaa1" stroke-width="2.5" stroke-linecap="round" opacity=".85"/>')
    b.append('<path d="M744 642 L886 632 L884 666 L744 676 Z" fill="#2f2115" opacity=".75"/>')
    # cabinet lower drawers and tools
    b.append('<rect x="550" y="524" width="164" height="120" rx="4" fill="#302113" stroke="#6c4f2f" stroke-width="4"/>')
    for y in (554, 590, 616):
        b.append(f'<line x1="564" y1="{y}" x2="700" y2="{y}" stroke="#855f38" stroke-width="2.5" opacity=".65"/>')
        b.append(f'<circle cx="632" cy="{y-15}" r="3.5" fill="#c7a064"/>')
    # tiny hanging tag
    b.append('<rect x="560" y="532" width="32" height="18" rx="2" fill="#d3bf95" transform="rotate(-4 560 532)"/>')
    # ---------------- coat rack, far right ----------------
    b.append(glow(1470, 390, 150, "#e7b66b", .1))
    b.append('<rect x="1456" y="270" width="12" height="490" fill="#3d2b1a" stroke="#1a1009" stroke-width="3"/>')
    b.append('<path d="M1462 276 L1462 252 M1428 278 L1496 278" stroke="#6f512e" stroke-width="9" stroke-linecap="round"/>')
    b.append('<circle cx="1428" cy="278" r="7" fill="#a77d48"/>')
    b.append('<circle cx="1496" cy="278" r="7" fill="#a77d48"/>')
    # old coat
    b.append('<path d="M1432 280 Q1470 264 1506 284 L1518 400 L1498 560 L1438 564 L1422 410 Z" fill="#263b36" stroke="#0e1917" stroke-width="4"/>')
    b.append('<path d="M1462 276 L1462 560" stroke="#0e1917" stroke-width="3" opacity=".6"/>')
    b.append('<path d="M1452 300 L1448 340 M1478 300 L1482 340" stroke="#4a635b" stroke-width="3" opacity=".7"/>')
    for y in (378, 426, 474):
        b.append(f'<circle cx="1472" cy="{y}" r="4" fill="#8e744f"/>')
    # scarf and hat on side hooks
    b.append('<path d="M1396 288 q-20 46 4 84 q18 -30 8 -78 Z" fill="#8c5a3d"/>')
    b.append('<ellipse cx="1528" cy="280" rx="26" ry="10" fill="#3a2c20"/>')
    b.append('<path d="M1508 276 q16 -26 40 0 z" fill="#4d3b2a"/>')
    # ---------------- workbench ----------------
    # shelves above workbench
    b.append('<rect x="946" y="300" width="440" height="16" rx="3" fill="#4c341e" stroke="#1c120a" stroke-width="3"/>')
    b.append('<rect x="946" y="372" width="440" height="16" rx="3" fill="#4c341e" stroke="#1c120a" stroke-width="3"/>')
    # small clocks, jars, rolls
    b.append('<circle cx="1000" cy="270" r="28" fill="#d8c28f" stroke="#6e4e2c" stroke-width="6"/>')
    b.append('<line x1="1000" y1="270" x2="1000" y2="252" stroke="#2f2113" stroke-width="3.5" stroke-linecap="round"/>')
    b.append('<line x1="1000" y1="270" x2="1012" y2="278" stroke="#2f2113" stroke-width="3.5" stroke-linecap="round"/>')
    b.append('<circle cx="1000" cy="270" r="3.5" fill="#6e4e2c"/>')
    for x, w, h, col in [(1050, 26, 48, "#557a6a"), (1082, 22, 38, "#8e6a3f"), (1110, 30, 54, "#465f5a"), (1150, 24, 44, "#6c4b2c"), (1182, 34, 34, "#7d8e78")]:
        b.append(f'<rect x="{x}" y="{362-h}" width="{w}" height="{h}" rx="4" fill="{col}" stroke="#0f1714" stroke-width="2.5"/>')
        b.append(f'<rect x="{x+3}" y="{362-h+2}" width="{w-6}" height="6" fill="#b39b72" opacity=".55"/>')
    # rolled scrolls on top shelf
    for x, y, w in [(1240, 286, 105), (1260, 300, 86)]:
        b.append(f'<rect x="{x}" y="{y}" width="{w}" height="15" rx="7.5" fill="#c9b183" stroke="#5d4528" stroke-width="2"/>')
        b.append(f'<circle cx="{x+7}" cy="{y+7.5}" r="5" fill="none" stroke="#5d4528" stroke-width="2"/>')
    # workbench top
    b.append('<path d="M890 588 L1518 572 L1540 628 L910 650 Z" fill="url(#wood)" stroke="#1a0f08" stroke-width="6"/>')
    b.append('<path d="M910 650 L1540 628 L1528 754 L922 786 Z" fill="#302010" stroke="#120b06" stroke-width="5"/>')
    b.append('<path d="M922 786 L1528 754 L1520 812 L920 848 Z" fill="#1c130b" opacity=".8"/>')
    # drawers + handles
    for x, w in [(940, 160), (1118, 190), (1324, 176)]:
        b.append(f'<rect x="{x}" y="674" width="{w}" height="72" rx="4" fill="#3a2717" stroke="#170e08" stroke-width="4"/>')
        b.append(f'<rect x="{x + w/2 - 26}" y="702" width="52" height="7" rx="3.5" fill="#b58b4f"/>')
    # warm hanging lamp above bench
    b.append('<line x1="1010" y1="0" x2="1010" y2="322" stroke="#0b0d0b" stroke-width="4"/>')
    b.append('<path d="M948 354 Q1010 300 1072 354 Z" fill="#3b2b1a" stroke="#0b0d0b" stroke-width="5"/>')
    b.append('<ellipse cx="1010" cy="354" rx="54" ry="13" fill="#ffdc99"/>')
    b.append('<circle cx="1010" cy="368" r="16" fill="url(#bulb)"/>')
    b.append('<circle cx="1010" cy="366" r="170" fill="#ffce7d" opacity=".12" filter="url(#softGlow)"/>')
    b.append('<path d="M956 360 L1064 360 L1280 760 L760 760 Z" fill="url(#lampCone)" opacity=".35"/>')
    b.append('<path d="M1010 352 L1010 300" stroke="#1a110a" stroke-width="4"/>')
    # ---------------- workbench props ----------------
    # banker's lamp on the left end
    b.append('<ellipse cx="946" cy="592" rx="44" ry="10" fill="#2c1d0f" opacity=".6"/>')
    b.append('<rect x="933" y="536" width="8" height="56" fill="#a47b45"/>')
    b.append('<path d="M888 536 Q934 498 980 536 Z" fill="#235043" stroke="#183a30" stroke-width="4"/>')
    b.append('<ellipse cx="934" cy="537" rx="38" ry="5" fill="#9ad6b9" opacity=".7"/>')
    b.append('<rect x="902" y="592" width="64" height="12" rx="6" fill="#7c5a31" stroke="#2c1c0d" stroke-width="3"/>')
    # blue ledger, open
    b.append('<g transform="rotate(-3 1060 650)">')
    b.append('<path d="M990 616 L1082 608 L1108 690 L1012 704 Z" fill="#1f3a52" stroke="#0e1b26" stroke-width="4"/>')
    b.append('<path d="M1002 622 L1078 616 L1098 684 L1020 694 Z" fill="#e9dcbf" stroke="#9f8b68" stroke-width="2"/>')
    b.append('<path d="M1038 618 L1064 688" stroke="#b3a281" stroke-width="3"/>')
    for k in range(4):
        b.append(f'<line x1="1010" y1="{636+k*10}" x2="1042" y2="{632+k*10}" stroke="#7d6d57" stroke-width="2" opacity=".55"/>')
        b.append(f'<line x1="1060" y1="{634+k*10}" x2="1088" y2="{629+k*10}" stroke="#7d6d57" stroke-width="2" opacity=".55"/>')
    # torn edge of a page
    b.append('<path d="M1084 616 L1094 642 L1102 632 L1110 654 L1096 680 L1078 614 Z" fill="#d9c9a8" stroke="#8c7b60" stroke-width="1.5"/>')
    b.append('</g>')
    # pencil and shavings
    b.append('<line x1="1120" y1="670" x2="1176" y2="646" stroke="#d5b161" stroke-width="5" stroke-linecap="round"/>')
    b.append('<path d="M1176 646 l16 -7 l-8 14 z" fill="#e9d5ae"/>')
    # two coffee cups
    b.append(glow(1300, 618, 90, "#ffd28a", .15))
    b.append('<ellipse cx="1262" cy="645" rx="28" ry="8" fill="#0c0906" opacity=".4"/>')
    b.append('<path d="M1238 612 L1284 610 L1279 646 Q1261 654 1244 646 Z" fill="#d8d2c1" stroke="#3a3026" stroke-width="3"/>')
    b.append('<ellipse cx="1261" cy="611" rx="23" ry="7" fill="#5a3a1c"/>')
    b.append('<path d="M1283 618 q22 4 10 22 q-6 6 -13 4" fill="none" stroke="#3a3026" stroke-width="4"/>')
    b.append('<path d="M1258 589 q-9 10 0 15 q8 5 0 14" fill="none" stroke="#e4d8c0" stroke-width="2.5" opacity=".3" stroke-linecap="round"/>')
    b.append('<ellipse cx="1334" cy="641" rx="30" ry="9" fill="#0c0906" opacity=".4"/>')
    b.append('<path d="M1308 608 L1360 606 L1356 642 Q1335 652 1314 642 Z" fill="#efe9d8" stroke="#3a3026" stroke-width="3"/>')
    b.append('<ellipse cx="1334" cy="607" rx="26" ry="8" fill="#5a3a1c"/>')
    b.append('<path d="M1359 614 q22 3 12 20 q-5 6 -14 4" fill="none" stroke="#3a3026" stroke-width="4"/>')
    b.append('<text x="1334" y="633" text-anchor="middle" font-family="Georgia, serif" font-size="10" fill="#7b5d3b" letter-spacing="1">JINGXING</text>')
    # little parts and tools on bench
    b.append('<circle cx="1198" cy="630" r="11" fill="none" stroke="#c9a05e" stroke-width="5"/>')
    b.append('<circle cx="1220" cy="642" r="5" fill="#c9a05e"/>')
    b.append('<line x1="1168" y1="600" x2="1190" y2="592" stroke="#8d9791" stroke-width="4" stroke-linecap="round"/>')
    b.append('<rect x="1408" y="606" width="62" height="14" rx="4" fill="#5d3e21" stroke="#20140b" stroke-width="2" transform="rotate(6 1408 606)"/>')
    # shelf under bench shadow + floor clutter
    b.append('<path d="M922 786 L1528 754 L1518 812 L920 848 Z" fill="#0c0907" opacity=".55"/>')
    # drag marks on the floor from workbench toward hatch
    for i in range(3):
        y = 842 - i * 8
        b.append(f'<path d="M1040 {y} Q900 {y-18} 760 {y-54}" fill="none" stroke="#5a3d25" stroke-width="5" opacity=".35" stroke-dasharray="28 18" stroke-linecap="round"/>')
    # toolbox on floor left of bench
    b.append('<rect x="820" y="742" width="112" height="72" rx="5" fill="#32453d" stroke="#0c1412" stroke-width="4"/>')
    b.append('<path d="M836 742 q40 -22 80 0" fill="none" stroke="#8f7a59" stroke-width="6"/>')
    b.append('<rect x="854" y="770" width="44" height="8" rx="4" fill="#b28b51"/>')
    # warm dust motes in lamp light
    rng = random.Random(4)
    for _ in range(28):
        x = rng.uniform(800, 1260)
        y = rng.uniform(380, 740)
        b.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rng.uniform(1, 2.4):.1f}" fill="#ffe6b7" opacity="{rng.uniform(.1, .35):.2f}"/>')
    # cold shaft from hatch
    b.append('<path d="M750 650 L880 640 L900 860 L700 880 Z" fill="#7ba39c" opacity=".06"/>')
    # vignette-ish darker corners
    b.append('<rect width="1600" height="900" fill="none"/>')
    return scene_open(
        "钟楼工坊内部",
        "钟楼三楼的工坊：左侧是破损的门和钥匙板，墙上是字条，中央是巨大的钟与敞开的机芯，右侧工作台上放着账簿、两只咖啡杯，衣架上挂着外套。",
        defs, "".join(b),
    )


# ---------------------------------------------------------------------------
# Scene 03: the museum gallery at midnight
# ---------------------------------------------------------------------------

def scene_gallery_night() -> str:
    defs = "".join([
        SOFT_DEFS,
        linear("wallBack", (0, "#102425"), (0.55, "#173030"), (1, "#0c1b1c")),
        linear("wallSide", (0, "#0b1a1b"), (1, "#122a2b")),
        linear("floor", (0, "#1a2625"), (1, "#070f0f")),
        linear("frame", (0, "#e3bd72"), (0.4, "#a47537"), (1, "#5e3d1c")),
        radial("skyLight", (0, "#dfe7da"), (0.6, "#b6c6bd"), (1, "#728b85")),
        linear("beam", (0, "#d8e2d6", 0.28), (1, "#d8e2d6", 0.02)),
        linear("canvasSea", (0, "#28454a"), (0.55, "#4d6964"), (1, "#9b9b7b")),
        radial("lampScreen", (0, "#b9e6e0"), (0.5, "#5aa7a0"), (1, "#173b3c")),
        radial("shield", (0, "#d7ba7b"), (1, "#7f5c2f")),
        linear("gilded", (0, "#f1d593"), (0.5, "#c49653"), (1, "#6d4b25")),
    ])
    b = ["<rect width='1600' height='900' fill='#0a1516'/>"]
    # ceiling
    b.append('<path d="M0 0 L1600 0 L1600 118 L0 118 Z" fill="#0b1516"/>')
    for x in range(0, 1601, 160):
        b.append(f'<rect x="{x}" y="0" width="18" height="118" fill="#172a29" opacity=".8"/>')
        b.append(f'<line x1="{x+9}" y1="0" x2="{x+9}" y2="118" stroke="#314845" stroke-width="2" opacity=".4"/>')
    b.append('<rect x="0" y="108" width="1600" height="22" fill="#1d3230"/>')
    b.append('<rect x="0" y="130" width="1600" height="6" fill="#caa15e" opacity=".35"/>')
    # skylight
    b.append('<rect x="628" y="16" width="344" height="74" rx="4" fill="#081313" stroke="#7c6a4d" stroke-width="5"/>')
    b.append('<rect x="646" y="28" width="308" height="50" fill="url(#skyLight)"/>')
    b.append('<circle cx="898" cy="48" r="17" fill="#f0e7c9" opacity=".85"/>')
    for x in (724, 800, 876):
        b.append(f'<line x1="{x}" y1="28" x2="{x}" y2="78" stroke="#253b38" stroke-width="4"/>')
    b.append('<line x1="646" y1="53" x2="954" y2="53" stroke="#253b38" stroke-width="3"/>')
    # side walls perspective (left and right)
    b.append('<path d="M0 118 L560 150 L560 690 L0 765 Z" fill="url(#wallSide)"/>')
    b.append('<path d="M1600 118 L1040 150 L1040 690 L1600 765 Z" fill="url(#wallSide)"/>')
    # back wall
    b.append('<path d="M560 150 L1040 150 L1040 690 L560 690 Z" fill="url(#wallBack)"/>')
    # pilasters
    for x, w in [(520, 46), (1034, 46)]:
        b.append(f'<rect x="{x}" y="130" width="{w}" height="570" fill="#1d3231" stroke="#35504c" stroke-width="2"/>')
        b.append(f'<rect x="{x-5}" y="130" width="{w+10}" height="22" fill="#cba35f" opacity=".35"/>')
        b.append(f'<rect x="{x-5}" y="662" width="{w+10}" height="28" fill="#cba35f" opacity=".28"/>')
    # wall panels / molding
    b.append('<rect x="588" y="170" width="424" height="484" fill="none" stroke="#c9a15d" stroke-opacity=".22" stroke-width="3"/>')
    b.append('<rect x="30" y="190" width="430" height="490" fill="none" stroke="#c9a15d" stroke-opacity=".18" stroke-width="3" transform="skewY(4)"/>')
    # floor
    b.append('<path d="M0 765 L560 690 L1040 690 L1600 765 L1600 900 L0 900 Z" fill="url(#floor)"/>')
    # parquet lines
    for i in range(1, 9):
        t = i / 9
        xl = 560 * t
        xr = 1600 - 560 * t
        y = 690 + 75 * t
        b.append(f'<line x1="{xl:.0f}" y1="{y:.0f}" x2="{xr:.0f}" y2="{y:.0f}" stroke="#37504b" stroke-width="2" opacity=".38"/>')
    for x in range(100, 1600, 150):
        b.append(f'<line x1="{x}" y1="690" x2="{x + (x-800)*.55:.0f}" y2="900" stroke="#314a45" stroke-width="2" opacity=".3"/>')
    # moonlight beam
    b.append('<path d="M646 78 L954 78 L1070 690 L530 690 Z" fill="url(#beam)"/>')
    # dust motes in beam
    rng = random.Random(31)
    for _ in range(42):
        x = rng.uniform(650, 950)
        y = rng.uniform(120, 650)
        b.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rng.uniform(1, 2.2):.1f}" fill="#e9e6d3" opacity="{rng.uniform(.08, .35):.2f}"/>')
    # other paintings on side walls
    def framed(x, y, w, h, kind="sea", skew=0):
        parts = [f'<g transform="translate({x} {y}) skewY({skew})">']
        parts.append(f'<rect x="0" y="0" width="{w}" height="{h}" fill="#d4ab66" stroke="#2a1b0d" stroke-width="4"/>')
        parts.append(f'<rect x="10" y="10" width="{w-20}" height="{h-20}" fill="#0e1c1c"/>')
        if kind == "sea":
            parts.append(f'<rect x="10" y="10" width="{w-20}" height="{h-20}" fill="#335158"/>')
            parts.append(f'<rect x="10" y="{10+(h-20)*.58}" width="{w-20}" height="{(h-20)*.42}" fill="#152f35"/>')
            parts.append(f'<path d="M{10+w*.22} {10+(h-20)*.6} L{10+w*.55} {10+(h-20)*.6} L{10+w*.48} {10+(h-20)*.2} Z" fill="#d7c28e" opacity=".7"/>')
        elif kind == "portrait":
            parts.append(f'<rect x="10" y="10" width="{w-20}" height="{h-20}" fill="#1c2a28"/>')
            parts.append(f'<ellipse cx="{w*.5}" cy="{h*.4}" rx="{w*.18}" ry="{h*.16}" fill="#b89776"/>')
            parts.append(f'<path d="M{w*.2} {h-10} Q{w*.5} {h*.55} {w*.8} {h-10} Z" fill="#3d2d27"/>')
        else:
            parts.append(f'<rect x="10" y="10" width="{w-20}" height="{h-20}" fill="#263d3d"/>')
            parts.append(f'<circle cx="{w*.62}" cy="{h*.32}" r="{w*.16}" fill="#d2ba87" opacity=".75"/>')
            parts.append(f'<path d="M10 {h*.75} L{w*.4} {h*.45} L{w*.62} {h*.68} L{w*.82} {h*.5} L{w-10} {h*.7} L{w-10} {h-10} L10 {h-10} Z" fill="#102423"/>')
        parts.append('</g>')
        return "".join(parts)
    b.append(framed(64, 226, 132, 160, "portrait", 4))
    b.append(framed(226, 246, 168, 186, "sea", 4))
    b.append(framed(1300, 232, 150, 172, "sea", -4))
    b.append(framed(1460, 216, 112, 142, "portrait", -4))
    # labels next to side paintings
    b.append('<rect x="86" y="404" width="54" height="10" rx="2" fill="#c7a76f" opacity=".45" transform="skewY(4)"/>')
    b.append('<rect x="270" y="448" width="62" height="10" rx="2" fill="#c7a76f" opacity=".45" transform="skewY(4)"/>')
    # central painting: ornate frame
    b.append('<g>')
    b.append('<rect x="640" y="142" width="320" height="368" rx="2" fill="url(#frame)" stroke="#2a1a0c" stroke-width="7"/>')
    b.append('<rect x="656" y="158" width="288" height="336" fill="#50381d"/>')
    b.append('<rect x="670" y="172" width="260" height="308" fill="url(#canvasSea)"/>')
    # painting content: sea, fog, lighthouse
    b.append('<rect x="670" y="172" width="260" height="308" fill="#2c4b50"/>')
    b.append('<rect x="670" y="336" width="260" height="144" fill="#1e3a42"/>')
    b.append('<rect x="670" y="300" width="260" height="70" fill="#aab3a0" opacity=".32"/>')
    b.append('<ellipse cx="820" cy="345" rx="150" ry="26" fill="#b9c0ab" opacity=".26"/>')
    # cliffs
    b.append('<path d="M670 480 L670 402 Q730 372 764 388 Q790 360 838 392 L892 420 L930 404 L930 480 Z" fill="#1a2d2c"/>')
    # lighthouse
    b.append('<path d="M796 394 L778 244 L818 244 L834 394 Z" fill="#e7ddc6"/>')
    b.append('<path d="M778 286 L818 286 L812 252 L784 252 Z" fill="#b3513e"/>')
    b.append('<path d="M784 336 L828 336 L824 304 L788 304 Z" fill="#b3513e"/>')
    b.append('<rect x="778" y="226" width="44" height="22" fill="#1d2b2c"/>')
    b.append('<rect x="786" y="206" width="28" height="24" fill="#f2cf85"/>')
    b.append('<path d="M776 206 L800 184 L824 206 Z" fill="#1d2b2c"/>')
    b.append('<circle cx="800" cy="218" r="10" fill="#ffe5a6" opacity=".95"/>')
    # light beams
    b.append('<path d="M800 218 L650 178 L650 250 Z" fill="#ffd992" opacity=".26"/>')
    b.append('<path d="M800 218 L930 190 L930 272 Z" fill="#ffd992" opacity=".2"/>')
    # wave highlights
    for _ in range(20):
        x = rng.uniform(680, 922)
        y = rng.uniform(380, 474)
        w = rng.uniform(14, 42)
        b.append(f'<line x1="{x:.0f}" y1="{y:.0f}" x2="{x+w:.0f}" y2="{y:.0f}" stroke="#a7bcb3" stroke-width="2" opacity="{rng.uniform(.12, .35):.2f}" stroke-linecap="round"/>')
    # boat tiny silhouette
    b.append('<path d="M854 392 l34 0 l-8 10 l-20 0 Z" fill="#0f1b1c" opacity=".8"/>')
    b.append('<line x1="872" y1="392" x2="872" y2="374" stroke="#0f1b1c" stroke-width="3"/>')
    b.append('<path d="M872 376 l14 12 l-14 0 Z" fill="#c7b28a" opacity=".5"/>')
    # frame ornaments (corner squares, highlight)
    for (fx, fy) in [(640, 142), (916, 142), (640, 466), (916, 466)]:
        b.append(f'<rect x="{fx}" y="{fy}" width="44" height="44" fill="#d9b26b" stroke="#5b3b19" stroke-width="4"/>')
        b.append(f'<circle cx="{fx+22}" cy="{fy+22}" r="12" fill="none" stroke="#6d4a21" stroke-width="3"/>')
    b.append('<rect x="644" y="146" width="312" height="360" fill="none" stroke="#f2d795" stroke-opacity=".45" stroke-width="2"/>')
    b.append('</g>')
    # spotlight glow
    b.append('<ellipse cx="800" cy="310" rx="230" ry="210" fill="#e6dfb9" opacity=".05" filter="url(#fogBlur)"/>')
    # plaque under painting (not hotspot)
    b.append('<rect x="746" y="524" width="108" height="20" rx="2" fill="#c6a56d" opacity=".5"/>')
    # activity display wall, left foreground (clue)
    b.append('<g>')
    b.append('<path d="M322 604 L525 576 L554 826 L350 865 Z" fill="#1a2b2a" stroke="#0c1514" stroke-width="5"/>')
    b.append('<path d="M336 616 L512 592 L538 812 L362 846 Z" fill="#112120" stroke="#3a504c" stroke-width="2"/>')
    b.append('<rect x="360" y="638" width="118" height="78" fill="#e5d9bd" opacity=".85" transform="rotate(-6 360 638)"/>')
    b.append('<line x1="372" y1="660" x2="462" y2="648" stroke="#7e6a50" stroke-width="3" opacity=".55"/>')
    b.append('<line x1="376" y1="676" x2="450" y2="666" stroke="#7e6a50" stroke-width="2.5" opacity=".45"/>')
    b.append('<path d="M356 740 L530 716" stroke="#c5a76d" stroke-width="3" opacity=".4"/>')
    # wrapping paper + tube peeking behind the wall
    b.append('<path d="M500 786 L610 772 L626 826 L518 844 Z" fill="#d4c29b" stroke="#746243" stroke-width="2" transform="rotate(-8 500 786)"/>')
    b.append('<line x1="524" y1="790" x2="540" y2="836" stroke="#2c4d73" stroke-width="7" opacity=".45" transform="rotate(-8 500 786)"/>')
    b.append('<rect x="584" y="758" width="112" height="38" rx="16" fill="#b7a889" stroke="#5d4f39" stroke-width="3" transform="rotate(7 584 758)"/>')
    b.append('<ellipse cx="598" cy="776" rx="12" ry="17" fill="#1e2a28" stroke="#5d4f39" stroke-width="3" transform="rotate(7 598 776)"/>')
    b.append('<rect x="630" y="770" width="48" height="13" rx="2" fill="#d4b473" opacity=".8" transform="rotate(7 630 770)"/>')
    b.append('</g>')
    # lighting console, left foreground (clue)
    b.append('<g>')
    b.append('<ellipse cx="212" cy="746" rx="92" ry="16" fill="#030808" opacity=".6"/>')
    b.append('<path d="M150 696 L266 692 L284 760 L158 766 Z" fill="#1a2e2d" stroke="#071010" stroke-width="5"/>')
    b.append('<path d="M166 608 L254 598 L280 694 L154 700 Z" fill="#223a38" stroke="#081111" stroke-width="6"/>')
    b.append('<path d="M178 618 L246 610 L266 680 L168 688 Z" fill="url(#lampScreen)" stroke="#0c1b1b" stroke-width="4"/>')
    b.append('<rect x="190" y="682" width="60" height="12" rx="5" fill="#112221"/>')
    b.append('<text x="216" y="640" text-anchor="middle" font-family="Consolas, monospace" font-size="12" fill="#d5f4ed" opacity=".9">NIGHT</text>')
    b.append('<text x="216" y="658" text-anchor="middle" font-family="Consolas, monospace" font-size="19" font-weight="700" fill="#f4dfad">07:00</text>')
    b.append('<circle cx="232" cy="674" r="3" fill="#f0ae5a"/>')
    # cable from console
    b.append('<path d="M254 704 Q420 736 552 700" fill="none" stroke="#0c1716" stroke-width="5" opacity=".7"/>')
    b.append('</g>')
    # security desk, right foreground (clue)
    b.append('<g>')
    b.append('<ellipse cx="1408" cy="742" rx="108" ry="16" fill="#030808" opacity=".6"/>')
    b.append('<path d="M1306 684 L1506 672 L1528 752 L1318 766 Z" fill="#172a29" stroke="#061010" stroke-width="5"/>')
    b.append('<path d="M1318 766 L1528 752 L1520 822 L1320 838 Z" fill="#112121" stroke="#061010" stroke-width="4"/>')
    # monitors
    b.append('<rect x="1332" y="592" width="114" height="82" rx="5" fill="#0c1616" stroke="#223b39" stroke-width="5"/>')
    b.append('<rect x="1342" y="602" width="94" height="58" fill="#172d2c"/>')
    # CCTV grid on screen
    for i in range(2):
        for j in range(2):
            x = 1346 + i * 44
            y = 606 + j * 26
            b.append(f'<rect x="{x}" y="{y}" width="38" height="22" fill="#263f3b"/>')
            b.append(f'<path d="M{x+4} {y+17} l10 -9 l8 6 l9 -11" fill="none" stroke="#72958d" stroke-width="2" opacity=".55"/>')
            b.append(f'<circle cx="{x+30}" cy="{y+5}" r="2" fill="#d99c53"/>')
    b.append('<rect x="1410" y="676" width="88" height="50" rx="4" fill="#d9ccb0" stroke="#55432c" stroke-width="2" transform="rotate(-3 1410 676)"/>')
    for k in range(4):
        b.append(f'<line x1="1420" y1="{686+k*8}" x2="{1478-k*4}" y2="{685+k*8}" stroke="#7b6b55" stroke-width="2" opacity=".55" transform="rotate(-3 1410 676)"/>')
    b.append('<rect x="1456" y="590" width="26" height="50" rx="6" fill="#213a37" stroke="#071010" stroke-width="4"/>')
    b.append('<circle cx="1469" cy="600" r="4" fill="#d7984e"/>')
    b.append('</g>')
    # velvet rope in front of painting (clue)
    b.append('<g>')
    b.append('<rect x="598" y="690" width="10" height="130" fill="#b48a50" stroke="#3a2713" stroke-width="3"/>')
    b.append('<rect x="982" y="688" width="10" height="130" fill="#b48a50" stroke="#3a2713" stroke-width="3"/>')
    b.append('<ellipse cx="603" cy="820" rx="28" ry="9" fill="#8f6c3e" stroke="#3a2713" stroke-width="3"/>')
    b.append('<ellipse cx="987" cy="818" rx="28" ry="9" fill="#8f6c3e" stroke="#3a2713" stroke-width="3"/>')
    b.append('<circle cx="603" cy="686" r="12" fill="#c49a5b" stroke="#3a2713" stroke-width="3"/>')
    b.append('<circle cx="987" cy="684" r="12" fill="#c49a5b" stroke="#3a2713" stroke-width="3"/>')
    # rope sags to the floor at right - rehung awkwardly
    b.append('<path d="M603 700 Q740 790 880 776 Q940 770 987 698" fill="none" stroke="#7f2f2f" stroke-width="13" stroke-linecap="round"/>')
    b.append('<path d="M603 700 Q740 790 880 776 Q940 770 987 698" fill="none" stroke="#c07663" stroke-width="3" stroke-linecap="round" opacity=".55" stroke-dasharray="18 9"/>')
    # knot at right post (wrong side)
    b.append('<circle cx="975" cy="706" r="12" fill="none" stroke="#8f3d36" stroke-width="7"/>')
    b.append('<path d="M968 716 q-8 18 10 24" fill="none" stroke="#8f3d36" stroke-width="6" stroke-linecap="round"/>')
    b.append('</g>')
    # exit door on right side wall
    b.append('<path d="M1180 268 L1270 252 L1270 690 L1180 704 Z" fill="#0a1717" stroke="#3b524d" stroke-width="5"/>')
    b.append('<rect x="1194" y="278" width="65" height="34" fill="#173c36" stroke="#5d877c" stroke-width="2"/>')
    b.append('<text x="1226" y="300" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="700" fill="#b9d7c9" letter-spacing="1">EXIT</text>')
    # service camera above painting
    b.append('<circle cx="800" cy="136" r="8" fill="#0d1616" stroke="#3d5550" stroke-width="2"/>')
    # floor reflection of painting and moonbeam
    b.append('<ellipse cx="800" cy="760" rx="210" ry="34" fill="#d9d6bd" opacity=".06" filter="url(#fogBlurSmall)"/>')
    b.append('<ellipse cx="800" cy="820" rx="300" ry="36" fill="#c7c3a7" opacity=".035" filter="url(#fogBlur)"/>')
    # ambient darkening at edges
    b.append('<path d="M0 0 L330 0 L0 300 Z" fill="#030909" opacity=".35"/>')
    b.append('<path d="M1600 0 L1270 0 L1600 300 Z" fill="#030909" opacity=".35"/>')
    b.append('<path d="M0 900 L280 900 L0 760 Z" fill="#030909" opacity=".4"/>')
    b.append('<path d="M1600 900 L1320 900 L1600 760 Z" fill="#030909" opacity=".4"/>')
    return scene_open(
        "午夜的美术馆特展厅",
        "月光从天窗落在《雾中灯塔》上。画作两侧是灯光控制台和安保台，前方横着隔离绳，左前方的活动展墙后露出包装纸和长纸筒。",
        defs, "".join(b),
    )


# ---------------------------------------------------------------------------
# Scene 04: restoration lab
# ---------------------------------------------------------------------------

def scene_restoration_lab() -> str:
    defs = "".join([
        SOFT_DEFS,
        linear("wall", (0, "#12201e"), (0.5, "#1c2a27"), (1, "#111a17")),
        linear("floor", (0, "#1d2a27"), (1, "#080d0c")),
        linear("bench", (0, "#7a5b35"), (0.5, "#4c3620"), (1, "#24180d")),
        linear("wood", (0, "#5c4026"), (1, "#2a1c10")),
        radial("windowSky", (0, "#d6dfd2"), (0.55, "#95aca5"), (1, "#405d5b")),
        linear("uvCone", (0, "#a98cff", 0.34), (1, "#7a5cff", 0.02)),
        linear("lampCone", (0, "#ffd592", 0.36), (1, "#ffd592", 0)),
        radial("uvBulb", (0, "#f0e8ff"), (0.4, "#b9a1ff", 0.7), (1, "#8d6dff", 0)),
        radial("warmBulb", (0, "#fff0c5"), (0.45, "#ffc467", 0.7), (1, "#f0a03c", 0)),
        radial("canvasGlow", (0, "#a58de6", 0.32), (1, "#6c52b8", 0.05)),
        linear("curtain", (0, "#2d2118"), (1, "#150f0a")),
    ])
    b = ["<rect width='1600' height='900' fill='url(#wall)'/>"]
    # subtle wall panels
    for x in range(0, 1600, 200):
        b.append(f'<line x1="{x}" y1="0" x2="{x}" y2="800" stroke="#0a1110" stroke-width="3" opacity=".4"/>')
    b.append('<rect x="0" y="0" width="1600" height="70" fill="#0b1210" opacity=".6"/>')
    b.append('<line x1="0" y1="70" x2="1600" y2="70" stroke="#3d534d" stroke-width="2" opacity=".5"/>')
    # floor
    b.append('<path d="M0 760 L1600 760 L1600 900 L0 900 Z" fill="url(#floor)"/>')
    for y in (790, 830, 872):
        b.append(f'<line x1="0" y1="{y}" x2="1600" y2="{y}" stroke="#344a44" stroke-width="2" opacity=".36"/>')
    # left wall: door edge, coat hooks
    b.append('<rect x="0" y="140" width="66" height="640" fill="#0c1514" stroke="#3c2b1b" stroke-width="5"/>')
    b.append('<rect x="14" y="180" width="34" height="560" fill="#1e2e2a" stroke="#2f443e" stroke-width="2"/>')
    b.append('<circle cx="36" cy="520" r="5" fill="#c59b5c"/>')
    # wall hooks and white lab coat silhouette
    b.append('<path d="M92 198 q32 -18 60 2 l20 96 l-18 126 l-64 4 l-14 -126 z" fill="#d7d1bf" opacity=".75" stroke="#5a5a4e" stroke-width="3"/>')
    b.append('<path d="M123 200 L123 420" stroke="#8e8a7c" stroke-width="2.5" opacity=".6"/>')
    b.append('<circle cx="120" cy="226" r="4" fill="#6c6b60"/>')
    b.append('<circle cx="120" cy="278" r="4" fill="#6c6b60"/>')
    # window, back left
    b.append('<rect x="286" y="104" width="250" height="276" fill="#0a1110" stroke="#2a3934" stroke-width="7"/>')
    b.append('<rect x="300" y="118" width="222" height="248" fill="url(#windowSky)"/>')
    # skyline in window
    b.append('<path d="M300 366 L300 292 L346 292 L346 258 L392 258 L392 302 L438 302 L438 274 L482 274 L482 310 L522 310 L522 366 Z" fill="#172a29"/>')
    for x in (322, 366, 410, 458, 496):
        b.append(f'<rect x="{x}" y="322" width="8" height="10" fill="#e2ad5e" opacity=".55"/>')
    b.append('<circle cx="454" cy="174" r="30" fill="#efe6c8" opacity=".8"/>')
    b.append('<rect x="408" y="118" width="7" height="248" fill="#2a3934"/>')
    b.append('<rect x="300" y="232" width="222" height="7" fill="#2a3934"/>')
    b.append('<rect x="278" y="378" width="266" height="12" rx="3" fill="#40524b" stroke="#101715" stroke-width="2"/>')
    # wall phone (clue)
    b.append(glow(250, 336, 70, "#e9b56a", .12))
    b.append('<rect x="218" y="284" width="70" height="98" rx="7" fill="#d2c5a9" stroke="#2c241a" stroke-width="4"/>')
    b.append('<path d="M228 280 q26 -28 52 0 l-4 30 q-22 -8 -44 0 z" fill="#e7ddc8" stroke="#2c241a" stroke-width="4"/>')
    b.append('<circle cx="253" cy="314" r="16" fill="none" stroke="#6e5b43" stroke-width="3"/>')
    for i, (dx, dy) in enumerate([(0, 0), (18, -3), (36, 0)]):
        b.append(f'<circle cx="{236 + dx}" cy="{336 + dy}" r="8" fill="#b9ad95" stroke="#4c3f2e" stroke-width="2"/>')
    b.append('<circle cx="253" cy="364" r="5" fill="#a1533f"/>')
    # coiled phone cord
    b.append('<path d="M248 382 q-14 26 4 42 q18 14 -2 34 q-14 16 2 34 q16 18 10 64" fill="none" stroke="#c7bca6" stroke-width="3" opacity=".6" stroke-dasharray="4 6"/>')
    # shelf with jars and rolled canvases, right back
    b.append('<rect x="944" y="164" width="360" height="18" rx="3" fill="#3f2e1c" stroke="#120c07" stroke-width="3"/>')
    b.append('<rect x="944" y="286" width="360" height="18" rx="3" fill="#3f2e1c" stroke="#120c07" stroke-width="3"/>')
    b.append('<rect x="944" y="408" width="360" height="18" rx="3" fill="#3f2e1c" stroke="#120c07" stroke-width="3"/>')
    # jars row 1
    for x, w, h, col in [(966, 42, 62, "#3d5f5a"), (1022, 38, 78, "#5a4a36"), (1074, 52, 56, "#475b4e"), (1140, 36, 68, "#5d3d34"), (1190, 46, 52, "#3b4c5e"), (1250, 32, 72, "#4f5a3d")]:
        y = 164 - h
        b.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="5" fill="{col}" stroke="#0e1513" stroke-width="3"/>')
        b.append(f'<rect x="{x+4}" y="{y+2}" width="{w-8}" height="8" fill="#cdbd9a" opacity=".45"/>')
    # rolled canvases on top of shelf
    for x, y, w, h in [(982, 126, 88, 20), (1004, 107, 88, 20), (1026, 88, 78, 20)]:
        b.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="#cfbf9e" stroke="#5a462d" stroke-width="2.5"/>')
        b.append(f'<ellipse cx="{x+9}" cy="{y+10}" rx="5" ry="9" fill="none" stroke="#5a462d" stroke-width="2"/>')
    # row 2: books, bottles
    for x, w, h, col in [(958, 16, 76, "#3c4a43"), (978, 14, 88, "#5a3c2e"), (996, 20, 70, "#46584c"), (1024, 14, 82, "#6a5436"), (1060, 34, 52, "#2e4c4a"), (1100, 28, 64, "#4a3b4a")]:
        y = 286 - h
        b.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="3" fill="{col}" stroke="#0d1412" stroke-width="2.5"/>')
    # tape rolls on row 3 (clue) - green core
    for i, x in enumerate((1056, 1108, 1160)):
        b.append(f'<circle cx="{x}" cy="374" r="26" fill="#bca77d" stroke="#4c3e2a" stroke-width="4"/>')
        b.append(f'<circle cx="{x}" cy="374" r="14" fill="#3f7a56" stroke="#1b3a2b" stroke-width="3"/>')
        b.append(f'<circle cx="{x}" cy="374" r="7" fill="#16251e"/>')
    b.append('<rect x="1218" y="362" width="72" height="30" rx="4" fill="#d4c4a2" stroke="#5b4a33" stroke-width="2.5" transform="rotate(-4 1218 362)"/>')
    b.append('<line x1="1228" y1="372" x2="1280" y2="368" stroke="#7b6b55" stroke-width="2" opacity=".55" transform="rotate(-4 1218 362)"/>')
    b.append('<line x1="1228" y1="382" x2="1270" y2="379" stroke="#7b6b55" stroke-width="2" opacity=".55" transform="rotate(-4 1218 362)"/>')
    # roll labels
    b.append('<rect x="1034" y="330" width="70" height="12" rx="2" fill="#c5b082" opacity=".65"/>')
    # back bench / work surface with easel
    b.append(glow(920, 520, 230, "#a78bff", .18))
    # easel
    b.append('<line x1="850" y1="388" x2="806" y2="746" stroke="#6d4c2a" stroke-width="9" stroke-linecap="round"/>')
    b.append('<line x1="990" y1="386" x2="1024" y2="746" stroke="#6d4c2a" stroke-width="9" stroke-linecap="round"/>')
    b.append('<line x1="920" y1="362" x2="920" y2="730" stroke="#4b321b" stroke-width="7"/>')
    b.append('<line x1="800" y1="688" x2="1036" y2="672" stroke="#6d4c2a" stroke-width="12" stroke-linecap="round"/>')
    # canvas under UV light
    b.append('<path d="M814 392 L1004 378 L1036 660 L838 680 Z" fill="#d2c3a4" stroke="#2e2115" stroke-width="7"/>')
    b.append('<path d="M830 408 L988 396 L1016 642 L850 660 Z" fill="#2c4650"/>')
    # test paint swatches
    b.append('<path d="M830 408 L988 396 L1016 642 L850 660 Z" fill="url(#canvasGlow)"/>')
    for i, (cx, cy, r, col) in enumerate([(880, 470, 40, "#7d7db9"), (940, 520, 46, "#5b8d9a"), (900, 580, 36, "#a38ac2"), (958, 610, 28, "#4e6a84")]):
        b.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{col}" opacity=".45"/>')
    b.append('<path d="M874 440 q50 -18 84 12" fill="none" stroke="#e4d7ff" stroke-width="3" opacity=".35"/>')
    b.append('<path d="M862 620 q52 12 108 -18" fill="none" stroke="#d7c9ff" stroke-width="3" opacity=".28"/>')
    # UV lamp arm above easel
    b.append('<line x1="900" y1="230" x2="900" y2="328" stroke="#1a201e" stroke-width="7"/>')
    b.append('<path d="M848 328 L952 328 L940 372 L860 372 Z" fill="#2e2a3c" stroke="#111014" stroke-width="5"/>')
    b.append('<rect x="866" y="362" width="68" height="10" rx="4" fill="#c8b7ff"/>')
    b.append('<circle cx="900" cy="378" r="14" fill="url(#uvBulb)"/>')
    b.append('<path d="M862 374 L938 374 L1060 690 L720 690 Z" fill="url(#uvCone)" opacity=".75"/>')
    # UV test cards on bench, left of easel (clue)
    b.append('<g transform="rotate(-4 680 650)">')
    b.append('<rect x="606" y="610" width="156" height="88" rx="4" fill="#d7c8aa" stroke="#4d3c28" stroke-width="3"/>')
    for i in range(3):
        x = 618 + i * 46
        b.append(f'<rect x="{x}" y="622" width="34" height="47" fill="#e9dfc8" stroke="#6e5d48" stroke-width="2"/>')
        b.append(f'<rect x="{x+4}" y="640" width="26" height="25" fill="{["#b3a3d8","#8ca6c5","#d2b38c"][i]}" opacity=".75"/>')
        b.append(f'<line x1="{x+4}" y1="682" x2="{x+30}" y2="682" stroke="#6e5d48" stroke-width="2"/>')
    b.append('<text x="682" y="608" text-anchor="middle" font-family="Consolas, monospace" font-size="10" fill="#4f402d" letter-spacing="1">UV 23:40 — 00:10</text>')
    b.append('</g>')
    # small UV desk lamp above cards
    b.append('<path d="M612 566 L706 558 L714 592 L620 600 Z" fill="#2b3130" stroke="#0d1110" stroke-width="4"/>')
    b.append('<rect x="630" y="588" width="64" height="7" rx="3" fill="#b8a7ff"/>')
    b.append('<circle cx="662" cy="602" r="9" fill="url(#uvBulb)"/>')
    b.append('<line x1="662" y1="510" x2="662" y2="560" stroke="#151b1a" stroke-width="5"/>')
    # workbench top foreground
    b.append('<path d="M200 576 L1378 558 L1420 632 L190 654 Z" fill="url(#bench)" stroke="#160e08" stroke-width="7"/>')
    b.append('<path d="M190 654 L1420 632 L1404 770 L196 804 Z" fill="#2c1d11" stroke="#100b07" stroke-width="5"/>')
    b.append('<path d="M196 804 L1404 770 L1392 826 L198 866 Z" fill="#17100a" opacity=".85"/>')
    # bench drawers / panels
    for x, w in [(236, 214), (490, 200), (726, 218), (980, 200), (1216, 176)]:
        b.append(f'<rect x="{x}" y="700" width="{w}" height="78" rx="4" fill="#382616" stroke="#150d07" stroke-width="4"/>')
        b.append(f'<rect x="{x + w/2 - 26}" y="730" width="52" height="8" rx="4" fill="#b68b4f"/>')
    # bench props: jars, brushes, palette, coffee
    b.append('<rect x="236" y="524" width="40" height="52" rx="4" fill="#4a3d55" stroke="#12100f" stroke-width="3"/>')
    b.append('<rect x="282" y="540" width="34" height="36" rx="4" fill="#39544d" stroke="#12100f" stroke-width="3"/>')
    b.append('<rect x="320" y="564" width="60" height="12" rx="5" fill="#263330" stroke="#12100f" stroke-width="3"/>')
    # brush jar
    b.append('<rect x="760" y="536" width="40" height="46" rx="4" fill="#34413d" stroke="#0e1110" stroke-width="3"/>')
    for i, dx in enumerate((8, 18, 28)):
        b.append(f'<line x1="{768+dx}" y1="538" x2="{762+dx*1.3:.0f}" y2="492" stroke="#b28c5d" stroke-width="4" stroke-linecap="round"/>')
        b.append(f'<line x1="{762+dx*1.3:.0f}" y1="492" x2="{760+dx*1.3:.0f}" y2="482" stroke="#d9c9a7" stroke-width="5" stroke-linecap="round"/>')
    # palette
    b.append('<ellipse cx="1130" cy="590" rx="74" ry="20" fill="#9a7a53" stroke="#3b2917" stroke-width="4" transform="rotate(-2 1130 590)"/>')
    for dx, dy, col in [(-42, -2, "#b4533d"), (-16, -8, "#d3a34f"), (14, 2, "#426579"), (42, -5, "#6b7f52"), (0, 7, "#d9d0be")]:
        b.append(f'<ellipse cx="{1130+dx}" cy="{590+dy}" rx="11" ry="6" fill="{col}" stroke="#3b2917" stroke-width="2" transform="rotate(-2 1130 590)"/>')
    # coffee cup
    b.append('<ellipse cx="1260" cy="600" rx="32" ry="8" fill="#0a0806" opacity=".35"/>')
    b.append('<path d="M1234 566 L1286 564 L1282 600 Q1259 610 1238 600 Z" fill="#d6d0c0" stroke="#2b241c" stroke-width="3"/>')
    b.append('<ellipse cx="1260" cy="565" rx="25" ry="7" fill="#4a2f18"/>')
    b.append('<path d="M1284 572 q20 4 10 20 q-6 5 -14 3" fill="none" stroke="#2b241c" stroke-width="4"/>')
    # supply crate with clipboard, bottom-left foreground (clue)
    b.append('<g>')
    b.append('<path d="M274 678 L438 660 L456 802 L288 828 Z" fill="#3c2d1e" stroke="#140e08" stroke-width="5"/>')
    b.append('<path d="M288 696 L434 680 L442 726 L296 744 Z" fill="#6b4e2f" opacity=".8"/>')
    b.append('<path d="M300 744 L444 724 L452 792 L312 812 Z" fill="#4d3722" stroke="#1c120b" stroke-width="3"/>')
    b.append('<rect x="362" y="652" width="92" height="68" rx="4" fill="#d9ccb0" stroke="#4a3b27" stroke-width="3" transform="rotate(-7 362 652)"/>')
    b.append('<rect x="386" y="646" width="40" height="15" rx="3" fill="#7e6a4a" stroke="#3e3120" stroke-width="2" transform="rotate(-7 362 652)"/>')
    for k in range(3):
        b.append(f'<line x1="376" y1="{674+k*12}" x2="426" y2="{669+k*12}" stroke="#74634c" stroke-width="2" opacity=".6" transform="rotate(-7 362 652)"/>')
    b.append('</g>')
    # sink counter right foreground with rag (clue)
    b.append('<g>')
    b.append('<path d="M1374 586 L1600 566 L1600 640 L1388 660 Z" fill="#2e3d39" stroke="#0c1412" stroke-width="5"/>')
    b.append('<path d="M1388 660 L1600 640 L1600 790 L1398 820 Z" fill="#1d2a27" stroke="#0a1110" stroke-width="4"/>')
    # sink basin
    b.append('<ellipse cx="1492" cy="612" rx="78" ry="20" fill="#0b1413" stroke="#43544e" stroke-width="4"/>')
    b.append('<ellipse cx="1492" cy="607" rx="64" ry="13" fill="#172624"/>')
    # faucet
    b.append('<path d="M1460 592 Q1460 532 1508 534 Q1534 536 1534 572" fill="none" stroke="#8b9b93" stroke-width="9" stroke-linecap="round"/>')
    b.append('<line x1="1534" y1="572" x2="1534" y2="594" stroke="#8b9b93" stroke-width="7" stroke-linecap="round"/>')
    # blue stained rag
    b.append('<path d="M1406 604 q38 -22 88 -4 q10 36 -10 48 q-34 18 -74 2 q-14 -22 -4 -46 Z" fill="#c9bfa8" stroke="#514435" stroke-width="3"/>')
    b.append('<path d="M1424 618 q28 -10 52 4 M1420 636 q30 2 58 -4" fill="none" stroke="#34527f" stroke-width="6" opacity=".55" stroke-linecap="round"/>')
    # bottles by sink
    b.append('<rect x="1424" y="548" width="22" height="48" rx="4" fill="#6b5a3f" stroke="#18110a" stroke-width="2.5"/>')
    b.append('<rect x="1430" y="534" width="10" height="18" rx="2" fill="#c9b389"/>')
    b.append('<rect x="1560" y="554" width="20" height="46" rx="4" fill="#3c5c57" stroke="#101817" stroke-width="2.5"/>')
    b.append('</g>')
    # hot-plate / bench lamp center-left giving warm glow
    b.append(glow(560, 500, 150, "#ffcf85", .2))
    b.append('<line x1="560" y1="0" x2="560" y2="452" stroke="#0b0e0d" stroke-width="4"/>')
    b.append('<path d="M500 488 Q560 432 620 488 Z" fill="#3c2b1c" stroke="#0a0c0b" stroke-width="5"/>')
    b.append('<ellipse cx="560" cy="489" rx="50" ry="11" fill="#ffdc9a"/>')
    b.append('<circle cx="560" cy="506" r="13" fill="url(#warmBulb)"/>')
    b.append('<path d="M510 494 L610 494 L800 690 L330 690 Z" fill="url(#lampCone)" opacity=".6"/>')
    # clutter: paper sheets, pencil cup, small frame
    b.append('<path d="M1190 640 L1280 628 L1294 688 L1204 700 Z" fill="#d2c3a4" stroke="#5a4a35" stroke-width="2" opacity=".9"/>')
    b.append('<line x1="1208" y1="656" x2="1268" y2="648" stroke="#806f58" stroke-width="2" opacity=".5"/>')
    b.append('<line x1="1212" y1="670" x2="1258" y2="664" stroke="#806f58" stroke-width="2" opacity=".5"/>')
    # hanging plant? no. dust motes
    rng2 = random.Random(17)
    for _ in range(26):
        x = rng2.uniform(380, 1180)
        y = rng2.uniform(380, 720)
        b.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rng2.uniform(1, 2.2):.1f}" fill="#dcd3ff" opacity="{rng2.uniform(.08, .3):.2f}"/>')
    # cool window light spill on floor
    b.append('<path d="M300 520 L620 560 L700 860 L230 880 Z" fill="#a7c4bd" opacity=".045"/>')
    return scene_open(
        "美术馆修复室",
        "修复室里，工作台上摆着紫外测试卡和工具，右侧架子上有三卷绿色纸芯的胶带，墙边有内线电话，左侧下方是耗材箱，右侧水槽边搭着一块沾了深蓝颜料的抹布。",
        defs, "".join(b),
    )


# ---------------------------------------------------------------------------
# Scene 05: the Foglight archive room (story backdrop)
# ---------------------------------------------------------------------------

def scene_archive_office() -> str:
    defs = "".join([
        SOFT_DEFS,
        linear("officeWall", (0, "#12201e"), (0.55, "#1c2723"), (1, "#131713")),
        linear("officeFloor", (0, "#261b12"), (1, "#0c0a08")),
        linear("deskTop", (0, "#7b5a35"), (0.45, "#583d22"), (1, "#2e1d10")),
        linear("shelfWood", (0, "#4b3420"), (1, "#20150d")),
        linear("officeWindow", (0, "#172f33"), (0.55, "#31535a"), (1, "#0d2023")),
        linear("rainSky", (0, "#0b1c20"), (0.55, "#1e3e45"), (1, "#3c5652")),
        radial("deskLamp", (0, "#ffe5b2"), (0.35, "#ffbf67", 0.75), (1, "#e9a54a", 0)),
        radial("lampHalo", (0, "#ffd28c", 0.4), (0.5, "#f6b35f", 0.12), (1, "#f6b35f", 0)),
        linear("lampCone", (0, "#ffd18a", 0.42), (1, "#ffd18a", 0)),
        linear("doorGlow", (0, "#ffcf88", 0.32), (1, "#ffcf88", 0.03)),
        linear("rainStreak", (0, "#cde1dd", 0), (0.5, "#cde1dd", 0.35), (1, "#cde1dd", 0)),
        linear("curtain", (0, "#1d3a33"), (1, "#0f201d")),
        radial("mugSteam", (0, "#f4e8d4", 0.35), (1, "#f4e8d4", 0)),
        linear("folder", (0, "#c9b68f"), (1, "#a48c63")),
        linear("photoPaper", (0, "#e5d8ba"), (1, "#bca77e")),
    ])
    b = ["<rect width='1600' height='900' fill='url(#officeWall)'/>"]
    # wall panel lines and picture rail
    for x in range(0, 1601, 200):
        b.append(f'<line x1="{x}" y1="0" x2="{x}" y2="700" stroke="#0a1110" stroke-width="3" opacity=".32"/>')
    b.append('<rect x="0" y="0" width="1600" height="70" fill="#0a1110" opacity=".55"/>')
    b.append('<line x1="0" y1="70" x2="1600" y2="70" stroke="#3b4b43" stroke-width="2" opacity=".45"/>')
    b.append('<rect x="0" y="690" width="1600" height="14" fill="#3a2a1a" opacity=".8"/>')
    # floor
    b.append('<path d="M0 700 L1600 700 L1600 900 L0 900 Z" fill="url(#officeFloor)"/>')
    for y in (735, 780, 832, 886):
        b.append(f'<line x1="0" y1="{y}" x2="1600" y2="{y}" stroke="#3b2a1a" stroke-width="2" opacity=".5"/>')
    # ---------------- bookcase, left ----------------
    b.append('<rect x="42" y="126" width="436" height="580" fill="#1c120b" stroke="#0b0705" stroke-width="8"/>')
    b.append('<rect x="58" y="142" width="404" height="548" fill="#281b11"/>')
    shelf_ys = [228, 344, 460, 576, 688]
    for y in shelf_ys:
        b.append(f'<rect x="50" y="{y}" width="420" height="15" fill="url(#shelfWood)" stroke="#120c08" stroke-width="2.5"/>')
        b.append(f'<line x1="58" y1="{y+1}" x2="462" y2="{y+1}" stroke="#a37a48" stroke-width="1.5" opacity=".45"/>')
    rng = random.Random(41)
    binder_cols = ["#3f5147", "#5f4732", "#34464e", "#61423a", "#46533d", "#7a603f", "#3e3d4e", "#5e5546", "#2f4a47"]
    for row, base_y in enumerate(shelf_ys[:4]):
        x = 70
        while x < 444:
            width = rng.choice([18, 22, 26, 32])
            height = rng.randint(68, 100) - row * 2
            color = rng.choice(binder_cols)
            if rng.random() < 0.22:
                # flat archival box
                box_w = rng.choice([62, 76, 88])
                b.append(f'<rect x="{x}" y="{base_y-height-2}" width="{box_w}" height="{height-4}" rx="3" fill="#b29a72" stroke="#3a2c1c" stroke-width="2.5"/>')
                b.append(f'<rect x="{x+10}" y="{base_y-height+18}" width="{box_w-20}" height="20" fill="#e5d8ba" opacity=".8"/>')
                b.append(f'<circle cx="{x+box_w/2}" cy="{base_y-height+42}" r="5" fill="#7d684b"/>')
                x += box_w + 8
            else:
                b.append(f'<rect x="{x}" y="{base_y-height}" width="{width}" height="{height}" rx="2" fill="{color}" stroke="#0d1412" stroke-width="2.5"/>')
                b.append(f'<rect x="{x+3}" y="{base_y-height+12}" width="{width-6}" height="18" fill="#d3c19c" opacity=".55"/>')
                b.append(f'<line x1="{x+4}" y1="{base_y-height+44}" x2="{x+width-4}" y2="{base_y-height+44}" stroke="#c9b48c" stroke-width="2" opacity=".35"/>')
                x += width + rng.choice([3, 4, 5])
        # row shadow
        b.append(f'<rect x="58" y="{base_y+15}" width="404" height="14" fill="#0a0b09" opacity=".45"/>')
    # bottom shelf: a few horizontal albums
    b.append('<rect x="80" y="640" width="310" height="28" rx="3" fill="#4a3c2b" stroke="#17100b" stroke-width="3"/>')
    b.append('<rect x="94" y="610" width="270" height="26" rx="3" fill="#5a4430" stroke="#17100b" stroke-width="3"/>')
    b.append('<rect x="112" y="584" width="214" height="24" rx="3" fill="#3e5148" stroke="#17100b" stroke-width="3"/>')
    # warm strip under shelf
    b.append('<rect x="80" y="156" width="360" height="7" rx="3" fill="#d9a15e" opacity=".35"/>')
    # ---------------- frosted glass door, center ----------------
    b.append(glow(628, 420, 160, "#eab266", .2))
    b.append('<rect x="526" y="148" width="200" height="560" fill="#3a2818" stroke="#0d0906" stroke-width="6"/>')
    b.append('<rect x="548" y="170" width="156" height="516" fill="#1e2f2a"/>')
    b.append('<path d="M556 178 L696 178 L696 286 L556 286 Z" fill="url(#doorGlow)" stroke="#5b4a34" stroke-width="4"/>')
    b.append('<path d="M556 300 L696 300 L696 454 L556 454 Z" fill="url(#doorGlow)" stroke="#5b4a34" stroke-width="4"/>')
    b.append('<path d="M556 468 L696 468 L696 674 L556 674 Z" fill="url(#doorGlow)" stroke="#5b4a34" stroke-width="4"/>')
    # frosted glass streaks & sign
    b.append('<path d="M572 210 q30 -16 52 8 q25 -18 52 2" fill="none" stroke="#ffe6b7" stroke-width="4" opacity=".25"/>')
    b.append('<rect x="576" y="322" width="100" height="36" rx="3" fill="#1b2824" opacity=".8"/>')
    b.append('<text x="626" y="346" text-anchor="middle" font-family="Noto Serif SC, SimSun, serif" font-size="15" fill="#e9c78f" letter-spacing="3">雾灯档案</text>')
    b.append('<circle cx="684" cy="480" r="11" fill="none" stroke="#c9a15d" stroke-width="5"/>')
    b.append('<rect x="642" y="488" width="42" height="9" rx="4" fill="#b78b4f" stroke="#4b3318" stroke-width="2"/>')
    # light spilling at the threshold
    b.append('<path d="M556 680 L696 680 L790 800 L500 800 Z" fill="#f3bd72" opacity=".07"/>')
    # ---------------- rainy window, right ----------------
    b.append('<rect x="884" y="94" width="556" height="512" fill="#0b1312" stroke="#2e2418" stroke-width="8"/>')
    b.append('<rect x="904" y="114" width="516" height="472" fill="url(#rainSky)"/>')
    # far skyline outside
    b.append('<path d="M904 586 L904 420 L950 420 L950 372 L996 372 L996 432 L1040 432 L1040 392 L1084 392 L1084 442 L1140 442 L1140 398 L1178 398 L1178 450 L1230 450 L1230 406 L1278 406 L1278 456 L1322 456 L1322 380 L1378 380 L1378 470 L1420 470 L1420 586 Z" fill="#0c1f21"/>')
    for _ in range(24):
        x = rng.uniform(918, 1400)
        y = rng.uniform(430, 560)
        b.append(f'<rect x="{x:.0f}" y="{y:.0f}" width="{rng.choice([5, 7, 9])}" height="{rng.choice([7, 10])}" fill="{rng.choice(["#e5ae62", "#d7a35f", "#c78d4b"])}" opacity="{rng.uniform(.25, .65):.2f}"/>')
    # wet roof reflection / fog
    b.append('<ellipse cx="1170" cy="480" rx="250" ry="18" fill="#8eaaa3" opacity=".12" filter="url(#fogBlurSmall)"/>')
    # rain: diagonal streaks + drops
    for _ in range(90):
        x = rng.uniform(908, 1415)
        y = rng.uniform(118, 575)
        length = rng.uniform(18, 54)
        b.append(f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{x - length*.34:.1f}" y2="{y + length:.1f}" stroke="#c8dcda" stroke-width="{rng.uniform(.7, 1.6):.1f}" opacity="{rng.uniform(.1, .38):.2f}"/>')
    for _ in range(24):
        x = rng.uniform(918, 1405)
        y = rng.uniform(128, 568)
        b.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rng.uniform(1.2, 2.6):.1f}" fill="#d6e7e3" opacity="{rng.uniform(.18, .45):.2f}"/>')
    # window muntins
    b.append('<rect x="1138" y="114" width="10" height="472" fill="#2e2418"/>')
    b.append('<rect x="904" y="334" width="516" height="9" fill="#2e2418"/>')
    b.append('<rect x="892" y="596" width="540" height="19" rx="3" fill="#4a3521" stroke="#100b07" stroke-width="3"/>')
    # curtains
    b.append('<path d="M882 94 Q930 110 924 220 L926 590 Q880 596 866 620 L860 104 Z" fill="url(#curtain)" opacity=".95"/>')
    b.append('<path d="M1440 94 Q1394 112 1400 232 L1396 592 Q1446 600 1462 620 L1474 110 Z" fill="url(#curtain)" opacity=".95"/>')
    for cx in (884, 898, 916, 1424, 1440, 1458):
        b.append(f'<path d="M{cx} 112 Q{cx-10} 330 {cx+6} 590" fill="none" stroke="#0a1513" stroke-width="4" opacity=".35"/>')
    # window light on the floor / wall
    b.append('<path d="M930 600 L1400 600 L1330 770 L870 770 Z" fill="#8eb2b0" opacity=".055"/>')
    b.append(f'<ellipse cx="1170" cy="605" rx="280" ry="16" fill="#a6c3bd" opacity=".12" filter="url(#fogBlurSmall)"/>')
    # ---------------- coat rack, far right ----------------
    b.append('<rect x="1512" y="252" width="12" height="464" fill="#362616" stroke="#130d08" stroke-width="3"/>')
    b.append('<path d="M1518 256 L1450 250 M1518 256 L1584 246" stroke="#5e4528" stroke-width="9" stroke-linecap="round"/>')
    b.append('<path d="M1478 250 Q1520 234 1562 250 L1576 380 L1554 540 L1492 542 L1464 376 Z" fill="#223937" stroke="#0b1514" stroke-width="4"/>')
    b.append('<path d="M1518 250 L1518 538" stroke="#0b1514" stroke-width="3" opacity=".55"/>')
    b.append('<path d="M1492 280 q8 18 22 28 q12 -10 20 -28" fill="#35524d" stroke="#0b1514" stroke-width="2"/>')
    b.append('<path d="M1556 388 q26 34 8 74 q-22 -30 -8 -74 Z" fill="#6e4f33"/>')
    # ---------------- desk ----------------
    b.append(glow(470, 610, 260, "#f4bd70", .22))
    b.append('<path d="M150 620 L1410 604 L1480 690 L128 706 Z" fill="url(#deskTop)" stroke="#130c07" stroke-width="7"/>')
    b.append('<path d="M128 706 L1480 690 L1452 808 L146 832 Z" fill="#2a1a0f" stroke="#0e0906" stroke-width="6"/>')
    b.append('<path d="M146 832 L1452 808 L1438 866 L152 886 Z" fill="#130c08" opacity=".9"/>')
    for x, w in [(200, 230), (470, 220), (732, 260), (1032, 240)]:
        b.append(f'<rect x="{x}" y="742" width="{w}" height="64" rx="4" fill="#3b2717" stroke="#150c07" stroke-width="4"/>')
        b.append(f'<rect x="{x + w/2 - 24}" y="770" width="48" height="8" rx="4" fill="#b2864c"/>')
    # banker's lamp (left-center)
    b.append('<ellipse cx="470" cy="632" rx="86" ry="16" fill="#0a0806" opacity=".45"/>')
    b.append('<rect x="458" y="556" width="9" height="72" fill="#aa834c"/>')
    b.append('<rect x="430" y="620" width="72" height="14" rx="6" fill="#7f5d33" stroke="#2c1b0d" stroke-width="3"/>')
    b.append('<path d="M400 562 Q466 508 532 562 Z" fill="#275647" stroke="#173a30" stroke-width="5"/>')
    b.append('<ellipse cx="466" cy="562" rx="64" ry="8" fill="#b1e1bb" opacity=".65"/>')
    b.append('<circle cx="466" cy="575" r="14" fill="url(#deskLamp)"/>')
    b.append('<circle cx="466" cy="572" r="180" fill="url(#lampHalo)"/>')
    b.append('<path d="M408 566 L524 566 L790 760 L250 760 Z" fill="url(#lampCone)" opacity=".45"/>')
    # open case files & photographs
    b.append('<g transform="rotate(-2 830 650)">')
    b.append('<path d="M680 630 L950 618 L982 704 L702 722 Z" fill="#1f3d35" stroke="#0e1b17" stroke-width="4"/>')
    b.append('<path d="M698 636 L940 626 L966 696 L716 712 Z" fill="url(#photoPaper)" stroke="#8c7858" stroke-width="2.5"/>')
    b.append('<path d="M812 632 L846 700" stroke="#a5906c" stroke-width="3"/>')
    for k in range(4):
        b.append(f'<line x1="716" y1="{650+k*12}" x2="800" y2="{645+k*12}" stroke="#7e6c54" stroke-width="2" opacity=".55"/>')
        b.append(f'<line x1="862" y1="{648+k*12}" x2="944" y2="{641+k*12}" stroke="#7e6c54" stroke-width="2" opacity=".5"/>')
    # small case photo tucked on the folder
    b.append('<g transform="rotate(7 876 642)"><rect x="846" y="612" width="82" height="68" fill="#f1e7d1" stroke="#5e4d37" stroke-width="2.5"/><rect x="852" y="618" width="70" height="44" fill="#203833"/><circle cx="887" cy="634" r="9" fill="#e9c481" opacity=".8"/><path d="M852 662 L874 642 L892 654 L910 636 L922 660 L922 662 Z" fill="#0a1412"/><line x1="860" y1="671" x2="908" y2="671" stroke="#7a6a55" stroke-width="2" opacity=".55"/></g>')
    b.append('</g>')
    # magnifying glass on the desk
    b.append('<g transform="rotate(-14 606 692)"><circle cx="590" cy="678" r="30" fill="#bfd7d0" fill-opacity=".12" stroke="#c59a5a" stroke-width="6"/><line x1="613" y1="700" x2="654" y2="736" stroke="#7b5a35" stroke-width="9" stroke-linecap="round"/><line x1="572" y1="662" x2="590" y2="654" stroke="#fff" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/></g>')
    # vintage typewriter (right-center)
    b.append('<g>')
    b.append('<ellipse cx="1172" cy="650" rx="112" ry="14" fill="#090705" opacity=".5"/>')
    b.append('<path d="M1082 610 L1258 604 L1280 656 L1100 664 Z" fill="#2f3332" stroke="#111413" stroke-width="4"/>')
    b.append('<path d="M1104 566 L1250 558 L1264 610 L1094 618 Z" fill="#3e4240" stroke="#111413" stroke-width="4"/>')
    b.append('<path d="M1116 570 L1238 562 L1244 588 L1120 596 Z" fill="#e9dfc9" stroke="#6e604b" stroke-width="2"/>')
    for k in range(3):
        b.append(f'<line x1="1128" y1="{578+k*7}" x2="1230" y2="{573+k*7}" stroke="#7f705b" stroke-width="2" opacity=".5"/>')
    for row in range(2):
        for col in range(8):
            cx = 1114 + col * 20 + row * 5
            cy = 626 + row * 14
            b.append(f'<circle cx="{cx}" cy="{cy}" r="5" fill="#d2c5a8" stroke="#131615" stroke-width="2"/>')
    b.append('<rect x="1092" y="600" width="170" height="10" rx="5" fill="#171c1b"/>')
    b.append('</g>')
    # coffee mug
    b.append('<ellipse cx="1018" cy="620" rx="34" ry="8" fill="#0a0705" opacity=".4"/>')
    b.append('<path d="M992 584 L1044 582 L1038 620 Q1016 630 998 620 Z" fill="#d7cdb8" stroke="#2d261e" stroke-width="3"/>')
    b.append('<ellipse cx="1018" cy="583" rx="26" ry="7" fill="#4a2e18"/>')
    b.append('<path d="M1042 590 q24 4 12 23 q-7 6 -17 4" fill="none" stroke="#2d261e" stroke-width="4"/>')
    b.append('<path d="M1008 562 q-10 16 2 24 q10 8 0 20" fill="none" stroke="#e6d5bd" stroke-width="3" opacity=".28" stroke-linecap="round"/>')
    # stacked files and books (far right of desk)
    for i, (x, y, w, h, col) in enumerate([(1300, 606, 150, 24, "#273d3b"), (1318, 582, 132, 22, "#5d3f2b"), (1292, 560, 128, 20, "#42533d")]):
        b.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="2" fill="{col}" stroke="#100d09" stroke-width="3"/>')
        b.append(f'<line x1="{x+10}" y1="{y+7}" x2="{x+w-12}" y2="{y+7}" stroke="#d1bf9a" stroke-width="2" opacity=".35"/>')
    b.append('<circle cx="1354" cy="574" r="8" fill="#c49b5b" opacity=".8"/>')
    # ink bottle, pen, desk plaque
    b.append('<rect x="742" y="590" width="28" height="34" rx="4" fill="#2a3b46" stroke="#0d1417" stroke-width="3"/>')
    b.append('<rect x="750" y="578" width="12" height="14" rx="2" fill="#c5ad82"/>')
    b.append('<line x1="790" y1="610" x2="858" y2="634" stroke="#d9b25f" stroke-width="5" stroke-linecap="round"/>')
    b.append('<path d="M858 634 l16 6 l-11 8 z" fill="#e8d6b0"/>')
    b.append('<g transform="rotate(-1 330 668)"><rect x="260" y="654" width="130" height="30" rx="3" fill="#c5a05d" stroke="#4d3519" stroke-width="3"/><rect x="270" y="662" width="110" height="14" rx="2" fill="#1d2b27" opacity=".85"/><text x="325" y="674" text-anchor="middle" font-family="Noto Serif SC, SimSun, serif" font-size="10" fill="#e6c68f" letter-spacing="2">雾灯档案室</text></g>')
    # foreground clutter: chair back silhouette, bottom-left
    b.append('<path d="M0 900 L0 792 Q38 786 60 800 L112 900 Z" fill="#080d0c"/>')
    b.append('<path d="M1600 900 L1600 810 L1538 900 Z" fill="#080d0c"/>')
    # rain glow at window sill
    b.append('<ellipse cx="1170" cy="590" rx="240" ry="10" fill="#b6d0cb" opacity=".07" filter="url(#fogBlurSmall)"/>')
    # floating dust in the lamp light
    for _ in range(26):
        x = rng.uniform(380, 1000)
        y = rng.uniform(420, 720)
        b.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rng.uniform(1, 2.2):.1f}" fill="#ffe4b2" opacity="{rng.uniform(.06, .25):.2f}"/>')
    return scene_open(
        "雾灯档案室 · 雨夜",
        "雨夜里的旧档案室：左侧是塞满卷宗的木书架和磨砂玻璃门，右侧窗外下着雨，桌上摊着案卷、照片、放大镜和老式打字机，绿色台灯亮着暖光。",
        defs, "".join(b),
    )


# ---------------------------------------------------------------------------
# Scene 06: Dorm room 317 (the four wardrobes)
# ---------------------------------------------------------------------------

def scene_dorm317() -> str:
    defs = "".join([
        SOFT_DEFS,
        linear("wall", (0, "#17211f"), (0.55, "#222d28"), (1, "#0f1513")),
        linear("floor", (0, "#2e241b"), (1, "#0b0907")),
        linear("wood", (0, "#6b4b2b"), (0.5, "#3e2a16"), (1, "#1b1109")),
        linear("cab", (0, "#4e3822"), (0.55, "#332214"), (1, "#171009")),
        linear("bed", (0, "#3a4d52"), (1, "#162327")),
        linear("pillow", (0, "#c3bcaa"), (1, "#7c7768")),
        radial("nightSky", (0, "#c7d4d0"), (0.55, "#7d9797"), (1, "#223738")),
        linear("lampCone", (0, "#ffd592", 0.3), (1, "#ffd592", 0)),
        linear("tape", (0, "#e0bd6a"), (1, "#a2782e")),
    ])
    b = ["<rect width='1600' height='900' fill='url(#wall)'/>"]
    b.append('<rect x="0" y="0" width="1600" height="58" fill="#0d1412" opacity=".7"/>')
    b.append('<line x1="0" y1="58" x2="1600" y2="58" stroke="#334741" stroke-width="2" opacity=".55"/>')
    for x in range(0, 1600, 200):
        b.append(f'<line x1="{x}" y1="60" x2="{x}" y2="700" stroke="#0a100e" stroke-width="2" opacity=".32"/>')
    b.append('<path d="M0 700 L1600 700 L1600 900 L0 900 Z" fill="url(#floor)"/>')
    for y in (740, 790, 850):
        b.append(f'<line x1="0" y1="{y}" x2="1600" y2="{y}" stroke="#4a3a2a" stroke-width="2" opacity=".36"/>')
    # window on the right
    b.append('<rect x="1070" y="72" width="350" height="270" fill="#0a1010" stroke="#2f3c36" stroke-width="8"/>')
    b.append('<rect x="1086" y="88" width="318" height="238" fill="url(#nightSky)"/>')
    b.append('<circle cx="1348" cy="138" r="24" fill="#efe6c9" opacity=".88"/>')
    b.append('<path d="M1086 326 L1086 262 L1140 262 L1140 228 L1198 228 L1198 286 L1250 286 L1250 246 L1310 246 L1310 300 L1360 300 L1360 260 L1404 260 L1404 326 Z" fill="#172827"/>')
    for x in (1112, 1160, 1228, 1300, 1378):
        b.append(f'<rect x="{x}" y="276" width="7" height="9" fill="#e2ad5e" opacity=".5"/>')
    b.append('<rect x="1248" y="88" width="7" height="238" fill="#2d3a34"/>')
    b.append('<rect x="1086" y="200" width="318" height="6" fill="#2d3a34"/>')
    b.append('<path d="M1050 62 L1120 62 L1110 360 L1040 372 Z" fill="#28362f" opacity=".9"/>')
    b.append('<path d="M1450 62 L1510 62 L1530 372 L1468 360 Z" fill="#28362f" opacity=".9"/>')
    b.append('<rect x="1062" y="346" width="366" height="12" rx="3" fill="#3f4c45" stroke="#101513" stroke-width="2"/>')
    # wall calendar
    b.append('<g transform="rotate(-1 840 190)"><rect x="798" y="118" width="112" height="138" rx="4" fill="#d8cdb2" stroke="#3a2d1d" stroke-width="4"/><rect x="798" y="118" width="112" height="34" fill="#7b2f2c"/><text x="854" y="142" text-anchor="middle" font-family="Noto Serif SC, SimSun, serif" font-size="17" fill="#f3e7cf">2004. 2</text><text x="854" y="196" text-anchor="middle" font-family="Consolas, monospace" font-size="34" fill="#3a2c1b">23</text><line x1="812" y1="216" x2="896" y2="216" stroke="#9d8b6d" stroke-width="2"/></g>')
    # room number
    b.append('<rect x="300" y="86" width="110" height="46" rx="4" fill="#15201d" stroke="#7a6847" stroke-width="3"/>')
    b.append('<text x="355" y="118" text-anchor="middle" font-family="Consolas, monospace" font-size="28" fill="#d8b877" letter-spacing="3">317</text>')
    # four wardrobes
    for i, x in enumerate((60, 235, 410, 585)):
        b.append(f'<rect x="{x}" y="140" width="160" height="560" rx="3" fill="url(#cab)" stroke="#0e0906" stroke-width="6"/>')
        b.append(f'<rect x="{x + 6}" y="146" width="148" height="548" fill="none" stroke="#704f2b" stroke-width="2" opacity=".55"/>')
        for dx in (12, 84):
            b.append(f'<rect x="{x + dx}" y="158" width="64" height="470" rx="2" fill="#3f2c1a" stroke="#160e08" stroke-width="4"/>')
            b.append(f'<rect x="{x + dx + 8}" y="170" width="48" height="446" fill="none" stroke="#5e4428" stroke-width="2" opacity=".5"/>')
            b.append(f'<rect x="{x + dx + 12}" y="188" width="40" height="8" rx="3" fill="#2b1c10" opacity=".6"/>')
        b.append(f'<circle cx="{x + 74}" cy="330" r="6" fill="#c49b5c"/><circle cx="{x + 86}" cy="330" r="6" fill="#c49b5c"/>')
        b.append(f'<rect x="{x + 66}" y="470" width="28" height="34" rx="4" fill="#a98a58" stroke="#2a1c0e" stroke-width="3"/>')
        b.append(f'<path d="M{x + 72} 470 v-12 a8 8 0 0 1 16 0 v12" fill="none" stroke="#c8b48d" stroke-width="3"/>')
        b.append(f'<circle cx="{x + 80}" cy="486" r="3" fill="#2a1c0e"/>')
        b.append(f'<g transform="rotate(-2 {x + 80} 400)"><rect x="{x - 4}" y="392" width="168" height="16" rx="2" fill="url(#tape)" opacity=".9"/><text x="{x + 80}" y="404" text-anchor="middle" font-family="Noto Serif SC, SimSun, serif" font-size="10" fill="#3a2a12" letter-spacing="4">现场勘查</text></g>')
        b.append(f'<path d="M{x + 80} 690 l10 18 h-20 z" fill="#e2c15f" stroke="#2a2110" stroke-width="2"/><text x="{x + 80}" y="704" text-anchor="middle" font-family="Consolas, monospace" font-size="11" fill="#2a2110">{i + 1}</text>')
    b.append('<rect x="70" y="112" width="84" height="22" rx="3" fill="#3e2d1b" stroke="#120c07" stroke-width="3"/>')
    b.append('<rect x="180" y="122" width="54" height="14" rx="3" fill="#594424" stroke="#120c07" stroke-width="2"/>')
    b.append('<rect x="470" y="112" width="66" height="22" rx="3" fill="#3d2c1a" stroke="#120c07" stroke-width="3"/>')
    # desk and computer
    b.append(glow(820, 510, 150, "#ffcf85", .22))
    b.append('<path d="M792 560 L1118 560 L1136 600 L776 600 Z" fill="url(#wood)" stroke="#1b1109" stroke-width="5"/>')
    b.append('<path d="M776 600 L1136 600 L1128 706 L784 706 Z" fill="#2e1e11" stroke="#100b07" stroke-width="4"/>')
    b.append('<rect x="818" y="618" width="120" height="72" rx="4" fill="#3a2716" stroke="#150d07" stroke-width="4"/>')
    b.append('<rect x="854" y="618" width="46" height="34" rx="3" fill="#c49b5c" opacity=".7"/>')
    # desk lamp
    b.append('<ellipse cx="820" cy="556" rx="26" ry="6" fill="#b08a55"/>')
    b.append('<line x1="820" y1="550" x2="820" y2="486" stroke="#d5b374" stroke-width="5"/>')
    b.append('<path d="M786 486 Q820 448 854 486 Z" fill="#d8b16b" stroke="#3a2a16" stroke-width="4"/>')
    b.append('<path d="M790 488 L850 488 L960 650 L690 650 Z" fill="url(#lampCone)" opacity=".4"/>')
    # CRT computer
    b.append('<rect x="902" y="386" width="170" height="148" rx="10" fill="#2e3532" stroke="#0a0d0c" stroke-width="6"/>')
    b.append('<rect x="920" y="404" width="134" height="96" rx="6" fill="#0d1b1a" stroke="#4d5c56" stroke-width="3"/>')
    b.append('<rect x="932" y="452" width="92" height="8" rx="4" fill="#8ab8a7" opacity=".75"/>')
    b.append('<rect x="932" y="468" width="62" height="6" rx="3" fill="#6f9689" opacity=".55"/>')
    b.append('<rect x="944" y="534" width="88" height="26" fill="#232a27" stroke="#0b0e0d" stroke-width="4"/>')
    b.append('<rect x="900" y="560" width="178" height="20" rx="6" fill="#1e2623" stroke="#0b0e0d" stroke-width="3"/>')
    b.append('<rect x="884" y="566" width="160" height="18" rx="4" fill="#1c2421" stroke="#070a09" stroke-width="3"/>')
    # playing cards on the desk
    b.append('<rect x="804" y="566" width="86" height="58" rx="3" fill="#d9cfb8" stroke="#4b3d2a" stroke-width="3" transform="rotate(-5 804 566)"/>')
    for dx, dy, suit in [(0, 0, "♠"), (18, 4, "♥"), (36, 8, "♣"), (10, 20, "♦"), (28, 24, "♠"), (46, 28, "♥"), (0, 40, "♦"), (18, 44, "♣"), (36, 48, "♠")]:
        b.append(f'<rect x="{812 + dx}" y="{574 + dy}" width="22" height="16" rx="2" fill="#f1e9d6" stroke="#7a6a52" stroke-width="1.5" transform="rotate(-5 804 566)"/>')
        b.append(f'<text x="{823 + dx}" y="{582 + dy}" text-anchor="middle" font-family="serif" font-size="9" fill="#a43a33" transform="rotate(-5 804 566)">{suit}</text>')
    # instant noodle bowl
    b.append('<ellipse cx="1070" cy="580" rx="38" ry="8" fill="#0c0a07" opacity=".4"/>')
    b.append('<path d="M1042 548 L1098 548 L1090 580 Q1070 588 1050 580 Z" fill="#d9cfb9" stroke="#2d261c" stroke-width="3"/>')
    b.append('<ellipse cx="1070" cy="548" rx="28" ry="7" fill="#a8894f"/>')
    b.append('<path d="M1056 528 q-8 12 0 20 M1072 526 q-8 12 0 20" fill="none" stroke="#e3d4bb" stroke-width="3" opacity=".45" stroke-linecap="round"/>')
    # open drawer with wallet and coins
    b.append('<rect x="962" y="646" width="128" height="58" rx="4" fill="#1d130b" stroke="#0c0805" stroke-width="4"/>')
    b.append('<path d="M962 654 L1080 650 L1104 706 L984 712 Z" fill="#4a321d" stroke="#120b06" stroke-width="4"/>')
    b.append('<rect x="1002" y="660" width="58" height="34" rx="5" fill="#6b4e33" stroke="#1c1108" stroke-width="3" transform="rotate(-6 1002 660)"/>')
    b.append('<circle cx="1018" cy="675" r="4" fill="#c9a35e"/>')
    b.append('<circle cx="1068" cy="690" r="5" fill="#d2b36c"/><circle cx="1082" cy="694" r="4" fill="#c6a35d"/><circle cx="1054" cy="696" r="4" fill="#d8bc7a"/>')
    # bed
    b.append('<rect x="1176" y="498" width="38" height="272" rx="3" fill="#3b2a19" stroke="#0f0a06" stroke-width="4"/>')
    b.append('<path d="M1204 552 L1588 552 L1588 742 L1204 742 Z" fill="url(#bed)" stroke="#0b1011" stroke-width="6"/>')
    b.append('<path d="M1210 588 Q1380 566 1588 596 L1588 668 Q1380 650 1210 672 Z" fill="#4d6365" opacity=".8"/>')
    b.append('<path d="M1210 664 Q1380 648 1588 676 L1588 734 Q1380 720 1210 732 Z" fill="#2b3f44" opacity=".9"/>')
    b.append('<rect x="1178" y="530" width="96" height="82" rx="18" fill="url(#pillow)" stroke="#463f31" stroke-width="4" transform="rotate(-4 1178 530)"/>')
    b.append('<path d="M1198 566 Q1222 556 1248 564" fill="none" stroke="#9a907a" stroke-width="3" opacity=".6"/>')
    b.append('<path d="M1220 740 L1220 780 M1558 740 L1558 780" stroke="#0b0b08" stroke-width="8"/>')
    # washbasin on a stool near the bed
    b.append('<rect x="1088" y="642" width="104" height="10" rx="4" fill="#4c3a24" stroke="#17100a" stroke-width="3"/>')
    b.append('<path d="M1106 652 L1078 724 M1162 652 L1190 724" stroke="#3a2a18" stroke-width="7"/>')
    b.append('<ellipse cx="1132" cy="636" rx="54" ry="14" fill="#c9c2ae" stroke="#4a4335" stroke-width="4"/>')
    b.append('<ellipse cx="1132" cy="632" rx="42" ry="9" fill="#6f8a86" opacity=".65"/>')
    b.append('<path d="M1132 622 q-6 -22 12 -28" fill="none" stroke="#8d9a91" stroke-width="4" stroke-linecap="round"/>')
    # cleaning traces and mop on the floor
    b.append('<ellipse cx="760" cy="806" rx="150" ry="28" fill="#1a110b" opacity=".55"/>')
    b.append('<ellipse cx="620" cy="800" rx="54" ry="14" fill="#2c1c13" opacity=".6"/>')
    b.append('<ellipse cx="820" cy="838" rx="70" ry="18" fill="#2b1a12" opacity=".55"/>')
    b.append('<path d="M604 700 L624 696 L645 790 L620 794 Z" fill="#4f3b25" stroke="#150e08" stroke-width="3"/>')
    b.append('<path d="M622 789 L676 832 L662 846 L608 802 Z" fill="#b8ae95" stroke="#4a4132" stroke-width="3"/>')
    b.append('<path d="M648 806 L690 842" stroke="#8b5c45" stroke-width="5" opacity=".6"/>')
    # wrapping paper and tape roll, left foreground
    b.append('<rect x="84" y="772" width="160" height="16" rx="3" fill="#4a3620" stroke="#130d08" stroke-width="3"/>')
    b.append('<path d="M96 788 L230 788 L246 852 L84 858 Z" fill="#d2c6ae" stroke="#4a3d2b" stroke-width="3" opacity=".92"/>')
    b.append('<path d="M106 800 L218 800 M98 818 L236 816 M108 838 L224 836" stroke="#6e5e47" stroke-width="2" opacity=".55"/>')
    b.append('<circle cx="150" cy="784" r="26" fill="#bda77e" stroke="#4c3e2a" stroke-width="4"/>')
    b.append('<circle cx="150" cy="784" r="12" fill="#8a6b35" stroke="#3b2c16" stroke-width="3"/>')
    b.append('<path d="M198 770 L228 762 L240 786 L210 794 Z" fill="#ccc9c3" stroke="#3d3c39" stroke-width="3"/>')
    b.append('<path d="M272 776 q26 -20 48 2 l-8 54 q-20 12 -38 -4 z" fill="#bbb7ad" stroke="#3b3833" stroke-width="3" opacity=".85"/>')
    # stone hammer under the bed
    b.append('<rect x="1400" y="770" width="92" height="50" rx="4" fill="#3c2e1e" stroke="#120c07" stroke-width="3"/>')
    b.append('<line x1="1412" y1="804" x2="1478" y2="780" stroke="#d0b57e" stroke-width="9" stroke-linecap="round"/>')
    b.append('<rect x="1458" y="764" width="42" height="22" rx="4" fill="#6f716e" stroke="#1b1e1d" stroke-width="3" transform="rotate(-24 1458 764)"/>')
    # evidence markers
    for x, y, n in [(300, 760, "5"), (680, 840, "6"), (1180, 790, "7")]:
        b.append(f'<path d="M{x} {y} l9 16 h-18 z" fill="#e2c15f" stroke="#2a2110" stroke-width="2"/><text x="{x}" y="{y + 13}" text-anchor="middle" font-family="Consolas, monospace" font-size="10" fill="#2a2110">{n}</text>')
    # cool window light and dust
    b.append('<path d="M1060 360 L1400 360 L1320 760 L820 760 Z" fill="#b7cbc5" opacity=".04"/>')
    rng2 = random.Random(317)
    for _ in range(26):
        x = rng2.uniform(300, 1100)
        y = rng2.uniform(380, 720)
        b.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rng2.uniform(1, 2.2):.1f}" fill="#ffe4b2" opacity="{rng2.uniform(.06, .22):.2f}"/>')
    return scene_open(
        "云南大学 6 幢 317 室",
        "夜晚的 317 宿舍现场：墙边并排四只上锁的衣柜，柜门贴着封条；右侧是窗、床铺和书桌，桌上有老式电脑、扑克牌和抽屉，左下方有胶带与报纸，床下杂物中露出锤柄，地面有清洗过的痕迹。",
        defs, "".join(b),
    )


# ---------------------------------------------------------------------------
# Scene 07: Dorm 6 duty room
# ---------------------------------------------------------------------------

def scene_dorm_duty() -> str:
    defs = "".join([
        SOFT_DEFS,
        linear("wall", (0, "#16211f"), (0.55, "#212c28"), (1, "#0f1513")),
        linear("floor", (0, "#2c2118"), (1, "#0b0907")),
        linear("deskTop", (0, "#76562f"), (0.5, "#4a331c"), (1, "#24170c")),
        linear("deskFront", (0, "#382616"), (1, "#150d07")),
        radial("nightSky", (0, "#b7c7c3"), (0.55, "#6d8587"), (1, "#1d2c2e")),
        linear("lampCone", (0, "#ffd592", 0.3), (1, "#ffd592", 0)),
    ])
    b = ["<rect width='1600' height='900' fill='url(#wall)'/>"]
    b.append('<rect x="0" y="0" width="1600" height="60" fill="#0d1412" opacity=".7"/>')
    b.append('<line x1="0" y1="60" x2="1600" y2="60" stroke="#334741" stroke-width="2" opacity=".55"/>')
    for x in range(0, 1600, 200):
        b.append(f'<line x1="{x}" y1="62" x2="{x}" y2="700" stroke="#0a100e" stroke-width="2" opacity=".3"/>')
    b.append('<path d="M0 700 L1600 700 L1600 900 L0 900 Z" fill="url(#floor)"/>')
    for y in (740, 790, 850):
        b.append(f'<line x1="0" y1="{y}" x2="1600" y2="{y}" stroke="#4a3a2a" stroke-width="2" opacity=".36"/>')
    # building door with 6 plaque on the left
    b.append('<rect x="70" y="120" width="290" height="590" fill="#0c1210" stroke="#2d3d36" stroke-width="8"/>')
    b.append('<rect x="92" y="142" width="246" height="546" fill="#131a17" stroke="#3d4a43" stroke-width="4"/>')
    b.append('<rect x="112" y="176" width="206" height="260" fill="url(#nightSky)" opacity=".75"/>')
    b.append('<path d="M112 436 L112 360 L154 360 L154 320 L206 320 L206 390 L252 390 L252 348 L300 348 L300 436 Z" fill="#172827"/>')
    b.append('<rect x="180" y="90" width="84" height="44" rx="4" fill="#15201d" stroke="#8a7750" stroke-width="3"/>')
    b.append('<text x="222" y="121" text-anchor="middle" font-family="Consolas, monospace" font-size="27" fill="#d8b877">6</text>')
    b.append('<circle cx="314" cy="440" r="7" fill="#c59b5c"/>')
    # desk
    b.append(glow(720, 470, 190, "#ffcf85", .22))
    b.append('<path d="M390 540 L1150 540 L1180 592 L360 592 Z" fill="url(#deskTop)" stroke="#180f08" stroke-width="6"/>')
    b.append('<path d="M360 592 L1180 592 L1168 726 L372 726 Z" fill="url(#deskFront)" stroke="#100b07" stroke-width="5"/>')
    for x, w in [(414, 190), (628, 190), (842, 190), (1056, 96)]:
        b.append(f'<rect x="{x}" y="628" width="{w}" height="74" rx="4" fill="#322214" stroke="#140d07" stroke-width="4"/>')
        b.append(f'<rect x="{x + w / 2 - 24}" y="658" width="48" height="8" rx="4" fill="#b68b4f"/>')
    # desk lamp
    b.append('<ellipse cx="640" cy="538" rx="26" ry="6" fill="#b08a55"/>')
    b.append('<line x1="640" y1="532" x2="640" y2="452" stroke="#d5b374" stroke-width="5"/>')
    b.append('<path d="M602 452 Q640 410 678 452 Z" fill="#d8b16b" stroke="#3a2a16" stroke-width="4"/>')
    b.append('<path d="M606 454 L674 454 L820 610 L520 610 Z" fill="url(#lampCone)" opacity=".38"/>')
    # open register book
    b.append('<path d="M470 566 L620 552 L640 622 L486 638 Z" fill="#d8ccb2" stroke="#4a3b27" stroke-width="4"/>')
    b.append('<path d="M620 552 L770 566 L756 638 L640 622 Z" fill="#e3d8bf" stroke="#4a3b27" stroke-width="4"/>')
    b.append('<path d="M620 552 L640 622" stroke="#7a6547" stroke-width="3"/>')
    for k in range(4):
        b.append(f'<line x1="494" y1="{572 + k * 14}" x2="604" y2="{562 + k * 14}" stroke="#7b6a52" stroke-width="2" opacity=".55"/>')
        b.append(f'<line x1="654" y1="{564 + k * 14}" x2="746" y2="{574 + k * 14}" stroke="#7b6a52" stroke-width="2" opacity=".55"/>')
    b.append('<line x1="548" y1="636" x2="560" y2="592" stroke="#c6a35d" stroke-width="4" stroke-linecap="round"/>')
    # telephone and alarm log
    b.append('<rect x="806" y="552" width="150" height="34" rx="4" fill="#c8bda6" stroke="#3d3325" stroke-width="3" transform="rotate(2 806 552)"/>')
    b.append('<rect x="826" y="520" width="168" height="46" rx="8" fill="#2c3431" stroke="#0a0d0c" stroke-width="4"/>')
    b.append('<rect x="844" y="502" width="130" height="24" rx="9" fill="#1d2422" stroke="#0a0d0c" stroke-width="3"/>')
    b.append('<circle cx="858" cy="514" r="5" fill="#a68b55"/><circle cx="880" cy="514" r="5" fill="#a68b55"/><circle cx="902" cy="514" r="5" fill="#a68b55"/>')
    b.append('<path d="M1002 546 q30 30 0 58" fill="none" stroke="#1a1e1d" stroke-width="4" stroke-dasharray="4 5" opacity=".7"/>')
    # thermos and mug
    b.append('<rect x="1084" y="486" width="34" height="70" rx="8" fill="#7a4d3d" stroke="#1a0f0b" stroke-width="3"/>')
    b.append('<rect x="1092" y="474" width="18" height="14" rx="3" fill="#c9b389"/>')
    b.append('<path d="M1116 504 q22 16 2 34" fill="none" stroke="#8e5e4c" stroke-width="5"/>')
    b.append('<ellipse cx="760" cy="566" rx="28" ry="7" fill="#0b0806" opacity=".35"/>')
    b.append('<path d="M738 536 L782 534 L776 564 Q760 572 744 564 Z" fill="#d7cdb8" stroke="#2d261e" stroke-width="3"/>')
    # key board on the right wall
    b.append('<rect x="1210" y="150" width="300" height="260" rx="6" fill="#2d2115" stroke="#100b07" stroke-width="5"/>')
    b.append('<rect x="1226" y="166" width="268" height="228" rx="3" fill="#3d2d1b" stroke="#5e4428" stroke-width="2"/>')
    b.append('<text x="1360" y="196" text-anchor="middle" font-family="Noto Serif SC, SimSun, serif" font-size="16" fill="#d2b783" letter-spacing="4">317 室备用钥匙</text>')
    for x in (1260, 1360, 1460):
        b.append(f'<circle cx="{x}" cy="232" r="7" fill="#b49a6a"/>')
        b.append(f'<line x1="{x}" y1="236" x2="{x}" y2="268" stroke="#d2c29d" stroke-width="3"/>')
        b.append(f'<rect x="{x - 10}" y="266" width="20" height="30" rx="4" fill="#c8b48d" stroke="#3a2d1a" stroke-width="2"/>')
        b.append(f'<circle cx="{x}" cy="290" r="3" fill="#3a2d1a"/>')
    b.append('<rect x="1248" y="308" width="82" height="44" rx="3" fill="#d8c9a8" stroke="#5a4a33" stroke-width="3"/>')
    b.append('<text x="1289" y="326" text-anchor="middle" font-family="Noto Serif SC, SimSun, serif" font-size="12" fill="#4a3a24">317</text>')
    b.append('<text x="1289" y="342" text-anchor="middle" font-family="Noto Serif SC, SimSun, serif" font-size="10" fill="#4a3a24">备用</text>')
    # wall notice / fire safety poster
    b.append('<g transform="rotate(-1 1230 536)"><rect x="1180" y="470" width="142" height="150" rx="4" fill="#d8cdb2" stroke="#3a2d1d" stroke-width="4"/><rect x="1180" y="470" width="142" height="30" fill="#7b2f2c"/><text x="1251" y="491" text-anchor="middle" font-family="Noto Serif SC, SimSun, serif" font-size="13" fill="#f3e7cf">值班须知</text><line x1="1196" y1="522" x2="1306" y2="522" stroke="#9d8b6d" stroke-width="2"/><line x1="1196" y1="544" x2="1306" y2="544" stroke="#9d8b6d" stroke-width="2"/><line x1="1196" y1="566" x2="1306" y2="566" stroke="#9d8b6d" stroke-width="2"/><line x1="1196" y1="588" x2="1294" y2="588" stroke="#9d8b6d" stroke-width="2"/></g>')
    # chair
    b.append('<path d="M474 700 L494 700 L520 884 L500 884 Z" fill="#1b1410"/>')
    b.append('<path d="M548 700 L568 700 L542 884 L522 884 Z" fill="#1b1410"/>')
    b.append('<rect x="458" y="676" width="128" height="30" rx="8" fill="#3b2c1d" stroke="#0e0906" stroke-width="4"/>')
    b.append('<path d="M470 676 Q506 588 564 676" fill="none" stroke="#33251a" stroke-width="12"/>')
    # chair back / foreground silhouette
    b.append('<path d="M0 900 L0 820 Q60 806 106 900 Z" fill="#080d0c"/>')
    # dust
    rng2 = random.Random(606)
    for _ in range(24):
        x = rng2.uniform(420, 1220)
        y = rng2.uniform(360, 720)
        b.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rng2.uniform(1, 2.2):.1f}" fill="#ffe4b2" opacity="{rng2.uniform(.06, .22):.2f}"/>')
    return scene_open(
        "6 幢宿舍楼值班室",
        "宿舍楼一楼的值班室：左边是通往楼外的门，门上挂着 6 幢的门牌；中间的长桌上摊着值班登记本、老式电话和报警记录，台灯亮着暖光；右侧墙上挂着 317 室的备用钥匙和值班须知。",
        defs, "".join(b),
    )


# ---------------------------------------------------------------------------
# Portraits
# ---------------------------------------------------------------------------

def portrait_open(slug: str, name: str, desc: str, defs: str, body: str) -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 560" width="480" height="560" role="img" aria-labelledby="title">
  <title id="title">{name}</title>
  <desc>{desc}</desc>
  <defs>{defs}</defs>
  {body}
</svg>
'''


def make_portrait(
    slug: str,
    name: str,
    desc: str,
    *,
    bg_top: str,
    bg_bottom: str,
    accent: str,
    skin: str,
    skin_shadow: str,
    hair: str,
    hair_light: str,
    hair_style: str,
    outfit: str,
    outfit_dark: str,
    shirt: str,
    neckwear: str | None = None,
    neckwear_color: str = "#d7aa5f",
    glasses: str | None = None,
    glasses_color: str = "rgba(232,196,120,.85)",
    earrings: bool = False,
    apron: bool = False,
    badge: bool = False,
    earpiece: bool = False,
    mustache: bool = False,
    stubble: bool = False,
    lip_color: str = "#9d5f55",
    eye_color: str = "#2a2620",
    skin_marks: bool = False,
    expression: str = "calm",
) -> tuple[str, str]:
    pid = slug
    defs = f'''
    <linearGradient id="bg-{pid}" x1="0" y1="0" x2="0.7" y2="1">
      <stop offset="0" stop-color="{bg_top}"/><stop offset="1" stop-color="{bg_bottom}"/>
    </linearGradient>
    <linearGradient id="skin-{pid}" x1="0.2" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="{skin}"/><stop offset="1" stop-color="{skin_shadow}"/>
    </linearGradient>
    <linearGradient id="outfit-{pid}" x1="0" y1="0" x2="0.8" y2="1">
      <stop offset="0" stop-color="{outfit}"/><stop offset="1" stop-color="{outfit_dark}"/>
    </linearGradient>
    <radialGradient id="halo-{pid}" cx="0.5" cy="0.45" r="0.55">
      <stop offset="0" stop-color="{accent}" stop-opacity=".34"/>
      <stop offset="0.72" stop-color="{accent}" stop-opacity=".1"/>
      <stop offset="1" stop-color="{accent}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="dots-{pid}" width="16" height="16" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1" fill="#fff" opacity=".35"/>
    </pattern>
    '''
    b = []
    # background
    b.append(f'<rect width="480" height="560" fill="url(#bg-{pid})"/>')
    b.append(f'<rect width="480" height="560" fill="url(#dots-{pid})" opacity=".12"/>')
    b.append(f'<circle cx="240" cy="240" r="235" fill="url(#halo-{pid})"/>')
    b.append(f'<circle cx="240" cy="238" r="166" fill="none" stroke="{accent}" stroke-opacity=".32" stroke-width="1.5"/>')
    b.append(f'<circle cx="240" cy="238" r="190" fill="none" stroke="{accent}" stroke-opacity=".16" stroke-width="1" stroke-dasharray="2 9"/>')
    # geometric accent
    b.append(f'<path d="M0 388 L480 300 L480 330 L0 424 Z" fill="{accent}" opacity=".07"/>')
    b.append(f'<path d="M0 430 L480 346 L480 352 L0 438 Z" fill="{accent}" opacity=".05"/>')
    # shoulders / body
    b.append(f'<path d="M42 560 C54 474 128 432 198 410 L282 410 C352 432 426 474 438 560 Z" fill="url(#outfit-{pid})"/>')
    b.append(f'<path d="M198 410 L240 468 L282 410 Q260 430 240 432 Q220 430 198 410 Z" fill="{outfit_dark}"/>')
    # shirt / collar
    b.append(f'<path d="M198 408 L240 470 L282 408 L262 404 L240 444 L218 404 Z" fill="{shirt}"/>')
    if neckwear == "tie":
        b.append(f'<path d="M240 440 L226 458 L236 474 L240 542 L252 474 L262 456 L248 440 Z" fill="{neckwear_color}"/>')
        b.append(f'<path d="M226 458 L262 456 L260 480 L228 480 Z" fill="{outfit}" opacity=".5"/>')
    elif neckwear == "scarf":
        b.append(f'<path d="M192 386 Q240 430 288 386 L304 430 Q276 466 240 458 Q204 466 176 430 Z" fill="{neckwear_color}"/>')
        b.append(f'<path d="M236 454 L268 470 L258 538 L230 520 Z" fill="{neckwear_color}" opacity=".85"/>')
        b.append(f'<path d="M204 420 Q240 444 282 416" fill="none" stroke="#000" stroke-opacity=".14" stroke-width="4"/>')
    elif neckwear == "highneck":
        b.append(f'<path d="M188 392 Q240 424 292 392 L290 438 Q240 470 190 438 Z" fill="{shirt}"/>')
    elif neckwear == "apron":
        pass
    # neck
    b.append(f'<path d="M214 324 L214 406 Q240 432 266 406 L266 324 Z" fill="url(#skin-{pid})"/>')
    b.append(f'<path d="M214 350 Q240 380 266 350 L266 406 Q240 430 214 406 Z" fill="#000" opacity=".08"/>')
    # outfit details drawn over shoulders
    if apron:
        b.append(f'<path d="M168 430 L188 424 L196 560 L116 560 Q130 488 168 430 Z" fill="#d9cfb6" opacity=".92"/>')
        b.append(f'<path d="M312 430 L292 424 L284 560 L364 560 Q350 488 312 430 Z" fill="#d9cfb6" opacity=".92"/>')
        b.append(f'<path d="M196 410 L188 560 M284 410 L292 560" stroke="#b3a687" stroke-width="5" opacity=".8"/>')
        b.append(f'<path d="M292 500 q30 22 46 6 q-22 4 -34 -16 Z" fill="#3f5d83" opacity=".55"/>')
        b.append(f'<path d="M116 506 q24 -8 36 8" fill="none" stroke="#7e6d52" stroke-width="3" opacity=".4"/>')
    # lapels for suit/blazer
    if not apron and neckwear != "scarf":
        b.append(f'<path d="M198 410 L172 444 L214 492 L198 430 Z" fill="{outfit_dark}" opacity=".7"/>')
        b.append(f'<path d="M282 410 L308 444 L266 492 L282 430 Z" fill="{outfit_dark}" opacity=".7"/>')
    if neckwear == "tie":
        b.append(f'<path d="M322 486 L342 482 L346 500 L326 506 Z" fill="{neckwear_color}" opacity=".9"/>')
        b.append(f'<path d="M328 486 L330 504" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>')
    if badge:
        b.append(f'<rect x="150" y="462" width="54" height="34" rx="5" fill="#d9c288" stroke="#3a2a14" stroke-width="3"/>')
        b.append(f'<circle cx="166" cy="479" r="8" fill="#314a45"/>')
        b.append(f'<path d="M162 479 l3 3 l6 -6" fill="none" stroke="#e9d6a7" stroke-width="2.5" stroke-linecap="round"/>')
        b.append(f'<line x1="180" y1="472" x2="196" y2="472" stroke="#5b492f" stroke-width="3"/>')
        b.append(f'<line x1="180" y1="482" x2="192" y2="482" stroke="#5b492f" stroke-width="3"/>')
    # hair behind head
    hs = hair_style
    if hs == "bun":
        b.append(f'<circle cx="326" cy="292" r="42" fill="{hair}"/>')
        b.append(f'<path d="M293 268 q34 -14 62 8" fill="none" stroke="{hair_light}" stroke-width="5" opacity=".5"/>')
        b.append(f'<line x1="302" y1="280" x2="380" y2="244" stroke="{accent}" stroke-width="6" stroke-linecap="round"/>')
        b.append(f'<circle cx="382" cy="243" r="8" fill="{accent}"/>')
    elif hs == "bob":
        b.append(f'<path d="M152 222 C146 128 202 102 244 104 C296 106 340 130 334 222 L338 346 C332 374 308 376 298 352 L300 238 L180 238 L182 352 C172 376 148 374 142 346 Z" fill="{hair}"/>')
        b.append(f'<path d="M158 236 q-4 70 8 112" fill="none" stroke="{hair_light}" stroke-width="4" opacity=".45"/>')
        b.append(f'<path d="M326 236 q4 70 -8 112" fill="none" stroke="{hair_light}" stroke-width="4" opacity=".35"/>')
    elif hs == "long":
        b.append(f'<path d="M150 220 C142 126 198 100 242 102 C294 104 338 130 334 220 L352 470 C350 512 324 528 304 512 L310 300 L174 300 L184 512 C160 528 134 512 132 470 Z" fill="{hair}"/>')
        b.append(f'<path d="M152 272 q-12 180 4 232" fill="none" stroke="{hair_light}" stroke-width="4" opacity=".35"/>')
        b.append(f'<path d="M330 272 q14 180 -2 232" fill="none" stroke="{hair_light}" stroke-width="4" opacity=".3"/>')
    elif hs == "swept":
        b.append(f'<path d="M158 224 C152 156 186 116 244 116 C302 116 330 160 322 224 L308 204 C300 166 272 158 230 164 C196 168 176 188 158 224 Z" fill="{hair}"/>')
        b.append(f'<path d="M164 224 L158 284 L170 280 L176 222 Z" fill="{hair}"/>')
        b.append(f'<path d="M316 224 L322 282 L310 280 L304 222 Z" fill="{hair}"/>')
        b.append(f'<path d="M208 150 q40 -28 82 -8" fill="none" stroke="{hair_light}" stroke-width="5" opacity=".45" stroke-linecap="round"/>')
    elif hs == "cap":
        b.append(f'<path d="M154 248 L150 310 L166 306 L174 236 Z" fill="{hair}"/>')
        b.append(f'<path d="M326 248 L330 310 L314 306 L306 236 Z" fill="{hair}"/>')
    elif hs == "short":
        b.append(f'<path d="M164 214 C158 158 188 128 240 124 C294 120 326 152 318 214 Q308 172 252 168 Q196 166 164 214 Z" fill="{hair}"/>')
    else:
        b.append(f'<path d="M158 224 C152 130 300 120 322 224 Z" fill="{hair}"/>')
    # ears
    b.append(f'<ellipse cx="164" cy="246" rx="15" ry="25" fill="url(#skin-{pid})"/>')
    b.append(f'<ellipse cx="316" cy="246" rx="15" ry="25" fill="url(#skin-{pid})"/>')
    b.append(f'<path d="M160 240 q8 8 2 18" fill="none" stroke="{skin_shadow}" stroke-width="3" opacity=".6"/>')
    b.append(f'<path d="M320 240 q-8 8 -2 18" fill="none" stroke="{skin_shadow}" stroke-width="3" opacity=".6"/>')
    if earrings:
        for ex in (163, 317):
            b.append(f'<circle cx="{ex}" cy="280" r="8" fill="#f2e4c7" stroke="#8c795c" stroke-width="2"/>')
            b.append(f'<circle cx="{ex-2}" cy="278" r="2.5" fill="#fff" opacity=".7"/>')
    # head
    b.append(f'<path d="M170 224 C170 154 310 154 310 224 C310 276 300 314 278 334 C262 348 252 352 240 352 C228 352 218 348 202 334 C180 314 170 276 170 224 Z" fill="url(#skin-{pid})"/>')
    # face side shading
    b.append(f'<path d="M240 160 C282 162 310 190 310 224 C310 276 300 314 278 334 C264 346 252 350 240 352 Z" fill="#000" opacity=".055"/>')
    b.append(f'<path d="M180 260 Q184 302 210 326" fill="none" stroke="{skin_shadow}" stroke-width="6" opacity=".35" stroke-linecap="round"/>')
    # hair front styles
    if hs == "bun":
        b.append(f'<path d="M164 232 C160 154 196 120 242 120 C290 120 322 152 316 232 C300 192 276 176 234 182 C200 186 178 202 164 232 Z" fill="{hair}"/>')
        b.append(f'<path d="M240 120 L236 178" stroke="{hair_light}" stroke-width="4" opacity=".45" stroke-linecap="round"/>')
        b.append(f'<path d="M166 228 q-6 36 4 62" fill="none" stroke="{hair}" stroke-width="8" stroke-linecap="round"/>')
        b.append(f'<path d="M314 228 q6 36 -4 62" fill="none" stroke="{hair}" stroke-width="8" stroke-linecap="round"/>')
    elif hs == "bob":
        b.append(f'<path d="M158 230 C158 142 202 120 242 120 C292 120 326 150 322 230 C306 196 276 184 244 186 C228 196 212 202 194 208 C180 214 170 222 158 230 Z" fill="{hair}"/>')
        b.append(f'<path d="M210 150 q28 -24 64 -14" fill="none" stroke="{hair_light}" stroke-width="5" opacity=".45" stroke-linecap="round"/>')
        b.append(f'<path d="M168 210 q8 50 0 120" fill="none" stroke="{hair}" stroke-width="9" stroke-linecap="round"/>')
        b.append(f'<path d="M312 210 q-8 50 0 120" fill="none" stroke="{hair}" stroke-width="9" stroke-linecap="round"/>')
    elif hs == "long":
        b.append(f'<path d="M160 232 C158 150 196 118 242 118 C290 118 326 148 320 232 C306 192 284 178 242 184 C208 188 180 202 160 232 Z" fill="{hair}"/>')
        b.append(f'<path d="M188 144 q40 -28 84 -6" fill="none" stroke="{hair_light}" stroke-width="5" opacity=".4" stroke-linecap="round"/>')
        b.append(f'<path d="M316 222 q14 50 10 96" fill="none" stroke="{hair}" stroke-width="8" stroke-linecap="round"/>')
        b.append(f'<path d="M164 222 q-10 48 -2 96" fill="none" stroke="{hair}" stroke-width="8" stroke-linecap="round"/>')
        b.append(f'<path d="M282 184 q-20 20 -28 36" fill="none" stroke="{hair_light}" stroke-width="3" opacity=".35" stroke-linecap="round"/>')
    elif hs == "swept":
        b.append(f'<path d="M166 228 C166 176 192 152 232 150 C278 148 308 172 314 224 C296 194 272 184 236 186 C206 188 184 200 166 228 Z" fill="{hair}"/>')
        b.append(f'<path d="M180 224 q6 -34 38 -44" fill="none" stroke="{hair_light}" stroke-width="4" opacity=".45" stroke-linecap="round"/>')
    elif hs == "cap":
        # flat cap
        b.append(f'<path d="M144 214 C142 156 194 122 248 124 C300 126 338 158 334 214 C300 198 204 198 144 214 Z" fill="#3e4038"/>')
        b.append(f'<path d="M146 212 Q232 190 334 212 Q342 224 320 228 Q232 208 146 230 Q132 222 146 212 Z" fill="#2c2e28"/>')
        b.append(f'<path d="M166 196 Q238 176 312 194" fill="none" stroke="#696b5f" stroke-width="3" opacity=".55"/>')
        b.append(f'<circle cx="240" cy="122" r="6" fill="#2a2c26"/>')
        b.append(f'<path d="M160 228 q-6 26 4 48" fill="none" stroke="{hair}" stroke-width="9" stroke-linecap="round"/>')
        b.append(f'<path d="M320 228 q6 26 -4 48" fill="none" stroke="{hair}" stroke-width="9" stroke-linecap="round"/>')
        b.append(f'<path d="M178 236 q-4 20 2 36" fill="none" stroke="{hair}" stroke-width="7" stroke-linecap="round" opacity=".85"/>')
        b.append(f'<path d="M302 236 q4 20 -2 36" fill="none" stroke="{hair}" stroke-width="7" stroke-linecap="round" opacity=".85"/>')
    elif hs == "short":
        b.append(f'<path d="M166 228 C160 176 190 146 236 144 C284 142 318 170 314 222 C296 190 262 180 228 184 C202 188 182 202 166 228 Z" fill="{hair}"/>')
        b.append(f'<path d="M184 160 q26 -20 60 -14" fill="none" stroke="{hair_light}" stroke-width="5" opacity=".4" stroke-linecap="round"/>')
    # brows (expression)
    if expression == "stern":
        brow_l = "M198 216 Q214 208 230 214"
        brow_r = "M250 214 Q266 208 282 216"
    elif expression == "soft":
        brow_l = "M197 216 Q214 202 231 213"
        brow_r = "M249 213 Q266 202 283 216"
    elif expression == "worried":
        brow_l = "M197 216 Q212 204 230 216"
        brow_r = "M250 216 Q268 204 283 216"
    else:
        brow_l = "M198 214 Q214 205 230 213"
        brow_r = "M250 213 Q266 205 282 214"
    b.append(f'<path d="{brow_l}" fill="none" stroke="{hair}" stroke-width="7" stroke-linecap="round"/>')
    b.append(f'<path d="{brow_r}" fill="none" stroke="{hair}" stroke-width="7" stroke-linecap="round"/>')
    # eye whites + irises
    for ex in (214, 266):
        b.append(f'<path d="M{ex-15} 239 Q{ex} 228 {ex+15} 239 Q{ex} 249 {ex-15} 239 Z" fill="#f5ecdc"/>')
        b.append(f'<circle cx="{ex}" cy="238" r="7" fill="{eye_color}"/>')
        b.append(f'<circle cx="{ex-2}" cy="236" r="2" fill="#fff" opacity=".85"/>')
        b.append(f'<path d="M{ex-15} 239 Q{ex} 228 {ex+15} 239" fill="none" stroke="#4a3526" stroke-width="3" stroke-linecap="round"/>')
    # under-eye softness / lashes
    b.append('<path d="M200 248 q14 6 28 0 M252 248 q14 6 28 0" fill="none" stroke="#6f4f3f" stroke-width="2.5" opacity=".38" stroke-linecap="round"/>')
    # nose
    b.append(f'<path d="M240 244 Q238 266 234 278 Q238 286 246 282" fill="none" stroke="#7a5544" stroke-width="4" opacity=".55" stroke-linecap="round"/>')
    b.append('<ellipse cx="232" cy="282" rx="3" ry="2.5" fill="#5c3c30" opacity=".4"/>')
    # cheeks
    b.append('<ellipse cx="196" cy="272" rx="18" ry="10" fill="#c16a5c" opacity=".16"/>')
    b.append('<ellipse cx="284" cy="272" rx="18" ry="10" fill="#c16a5c" opacity=".16"/>')
    if skin_marks:
        for sx, sy in [(202, 258), (208, 268), (276, 256), (280, 268), (258, 266)]:
            b.append(f'<circle cx="{sx}" cy="{sy}" r="1.8" fill="#8c5a43" opacity=".4"/>')
    # mustache / stubble
    if mustache:
        b.append(f'<path d="M218 296 Q230 286 240 292 Q252 286 264 296 Q250 300 240 296 Q230 300 218 296 Z" fill="{hair}" opacity=".9"/>')
    if stubble:
        b.append(f'<path d="M202 312 Q220 342 240 344 Q262 342 280 312 Q274 334 240 350 Q206 334 202 312 Z" fill="{hair}" opacity=".22"/>')
    # mouth
    if expression in ("smile", "calm", "soft"):
        if expression == "smile":
            mouth = "M222 307 Q240 322 260 305"
        else:
            mouth = "M223 307 Q240 314 258 306"
    elif expression == "worried":
        mouth = "M224 312 Q240 306 257 312"
    else:
        mouth = "M223 309 Q240 312 258 307"
    b.append(f'<path d="{mouth}" fill="none" stroke="{lip_color}" stroke-width="5" stroke-linecap="round"/>')
    b.append(f'<path d="M231 319 Q240 323 250 319" fill="none" stroke="{skin_shadow}" stroke-width="3" opacity=".45" stroke-linecap="round"/>')
    # glasses
    if glasses == "round":
        for ex in (214, 266):
            b.append(f'<circle cx="{ex}" cy="240" r="24" fill="#fff" fill-opacity=".05" stroke="{glasses_color}" stroke-width="3.5"/>')
            b.append(f'<path d="M{ex-8} 228 q8 -6 16 -1" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="2.5" stroke-linecap="round"/>')
        b.append(f'<path d="M238 239 Q240 234 242 239" fill="none" stroke="{glasses_color}" stroke-width="3.5"/>')
        b.append(f'<path d="M190 236 L172 232 M290 236 L308 232" fill="none" stroke="{glasses_color}" stroke-width="3.5"/>')
    elif glasses == "rect":
        for ex in (214, 266):
            b.append(f'<rect x="{ex-23}" y="225" width="46" height="30" rx="5" fill="#fff" fill-opacity=".05" stroke="{glasses_color}" stroke-width="3.5"/>')
            b.append(f'<path d="M{ex-12} 232 l12 0" stroke="#fff" stroke-opacity=".35" stroke-width="2.5" stroke-linecap="round"/>')
        b.append(f'<path d="M237 238 L243 238 M190 238 L172 236 M290 238 L308 236" fill="none" stroke="{glasses_color}" stroke-width="3.5"/>')
    # earpiece
    if earpiece:
        b.append('<path d="M318 250 Q328 270 306 286" fill="none" stroke="#191c1b" stroke-width="6" stroke-linecap="round"/>')
        b.append('<circle cx="323" cy="256" r="7" fill="#252b29" stroke="#8d9a94" stroke-width="2"/>')
        b.append('<path d="M316 282 q-4 24 8 42" fill="none" stroke="#c9c2b1" stroke-width="2.5" opacity=".7" stroke-linecap="round"/>')
    # soft neck shadow / highlight
    b.append(f'<path d="M206 396 Q240 422 274 396" fill="none" stroke="#000" stroke-opacity=".16" stroke-width="10"/>')
    b.append(f'<path d="M186 200 Q196 172 220 162" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="10" stroke-linecap="round"/>')
    # bottom fade
    b.append(f'<rect x="0" y="500" width="480" height="60" fill="url(#bg-{pid})" opacity=".2"/>')
    return slug, portrait_open(slug, name, desc, defs, "".join(b))


def build_portraits() -> None:
    portraits = [
        make_portrait(
            "lin-du", "林渡", "雾港警署刑侦警员林渡的半身插画：短发，深蓝风衣，灰色围巾，神情温和而略带疲惫。",
            bg_top="#26383e", bg_bottom="#101b1e", accent="#c79b5d",
            skin="#d6a984", skin_shadow="#b4835f", hair="#221f1d", hair_light="#5b5148",
            hair_style="short", outfit="#2c3f4a", outfit_dark="#172731", shirt="#ddd6c3",
            neckwear="scarf", neckwear_color="#8f8b7a", expression="soft",
            lip_color="#7d5044", stubble=True, glasses=None,
        ),
        make_portrait(
            "lu-jingxing", "陆景行", "古董商陆景行的半身插画：深灰三件套西装，琥珀色口袋巾，梳得整齐的背头，细框眼镜，左袖口少一颗纽扣。",
            bg_top="#1c3a36", bg_bottom="#0b1b1a", accent="#d5a45b",
            skin="#d8ae86", skin_shadow="#b78660", hair="#211b19", hair_light="#5a4a3e",
            hair_style="swept", outfit="#343b3c", outfit_dark="#1e2425", shirt="#e8e1d2",
            neckwear="tie", neckwear_color="#b9863f", glasses="rect", glasses_color="#d5b271",
            expression="smile", lip_color="#835046", mustache=False,
        ),
        make_portrait(
            "shen-zhiwei", "沈知微", "钟表修复师沈知微的半身插画：低发髻配黄铜发簪，圆框眼镜，深绿工装外套和浅色围裙，神情安静。",
            bg_top="#31443b", bg_bottom="#131f1b", accent="#cba95e",
            skin="#e2bb95", skin_shadow="#c2916c", hair="#2a211d", hair_light="#655147",
            hair_style="bun", outfit="#3b4a40", outfit_dark="#22302a", shirt="#cbbf9f",
            neckwear="apron", glasses="round", glasses_color="#d7b36b",
            expression="calm", lip_color="#995d52", apron=True,
        ),
        make_portrait(
            "zhou-bonian", "周伯年", "老守钟人周伯年的半身插画：灰白鬓角，旧毡帽，棕色开衫，米色围巾，脸上有岁月的纹路。",
            bg_top="#31413d", bg_bottom="#131d1b", accent="#c19d62",
            skin="#cfa27d", skin_shadow="#a97b59", hair="#8d8c84", hair_light="#cecbc0",
            hair_style="cap", outfit="#5d4834", outfit_dark="#35271b", shirt="#cbbf9f",
            neckwear="scarf", neckwear_color="#b8a789", expression="soft",
            lip_color="#7e503f", stubble=True, glasses=None,
        ),
        make_portrait(
            "gu-qinghe", "顾清和", "策展人顾清和的半身插画：利落的黑色短发，珍珠耳钉，深酒红西装，黑色高领内搭，神情从容。",
            bg_top="#2e2a32", bg_bottom="#141316", accent="#c1896d",
            skin="#e3b996", skin_shadow="#c0906d", hair="#191718", hair_light="#5a4e52",
            hair_style="bob", outfit="#5e2d32", outfit_dark="#36171b", shirt="#1d1c20",
            neckwear="highneck", earrings=True, expression="smile", lip_color="#9e4d4d",
            glasses=None,
        ),
        make_portrait(
            "su-wan", "苏晚", "美术馆修复师苏晚的半身插画：长发低低束起，碎发垂在脸侧，浅色衬衫外罩亚麻围裙，围裙上沾着蓝色颜料，神情有些紧张。",
            bg_top="#2a3a38", bg_bottom="#111b1a", accent="#c5a166",
            skin="#e7c2a2", skin_shadow="#c69777", hair="#31241f", hair_light="#695146",
            hair_style="long", outfit="#b7ae9a", outfit_dark="#7f7765", shirt="#e2d9c4",
            neckwear="apron", apron=True, expression="worried", lip_color="#a06055",
            glasses=None, skin_marks=True, eye_color="#3a2d25",
        ),
        make_portrait(
            "he-zhiyuan", "贺知远", "安保队长贺知远的半身插画：短寸头，厚实的脸，深蓝色安保制服，胸前铜色证件，戴对讲耳麦，神情认真。",
            bg_top="#25353a", bg_bottom="#101b1d", accent="#bd9c66",
            skin="#cfa17b", skin_shadow="#a87958", hair="#2d2b28", hair_light="#6f6960",
            hair_style="short", outfit="#243d45", outfit_dark="#12252b", shirt="#cdd0c6",
            neckwear="tie", neckwear_color="#566e6d", badge=True, earpiece=True,
            expression="calm", lip_color="#83564a", mustache=True, glasses=None,
        ),
        make_portrait(
            "qin-xiao", "覃骁", "317 室住宿生覃骁的半身插画：短黑发，清瘦的脸，深色夹克，神情沉默，眼神避开镜头。",
            bg_top="#253235", bg_bottom="#10181a", accent="#b59b6a",
            skin="#d2a37c", skin_shadow="#ab7c59", hair="#1e1a18", hair_light="#5a5047",
            hair_style="short", outfit="#3a474c", outfit_dark="#1b2529", shirt="#d6d0c0",
            neckwear="highneck", expression="stern", lip_color="#7a4e43", glasses=None,
        ),
        make_portrait(
            "tongxue-a", "同学A", "316 室学生同学A的半身插画：圆框眼镜，浅色连帽衫，神情紧张，像是刚发现什么。",
            bg_top="#2c3a36", bg_bottom="#121d1a", accent="#c3a469",
            skin="#e2b992", skin_shadow="#bd8f6b", hair="#2b211b", hair_light="#6a5242",
            hair_style="swept", outfit="#4a4a3a", outfit_dark="#2a2a21", shirt="#d7d0bc",
            neckwear="highneck", glasses="round", glasses_color="#cdb27a",
            expression="worried", lip_color="#96584f",
        ),
        make_portrait(
            "tongxue-b", "同学B", "覃骁同班同学同学B的半身插画：短发，深色卫衣，低着头，神情紧张。",
            bg_top="#2a3236", bg_bottom="#11181b", accent="#b89762",
            skin="#d3a87f", skin_shadow="#ae8160", hair="#241f1c", hair_light="#615349",
            hair_style="short", outfit="#3d3a35", outfit_dark="#22201d", shirt="#bcb5a6",
            neckwear="highneck", expression="worried", lip_color="#855347",
            glasses=None,
        ),
    ]
    for slug, svg in portraits:
        (PORTRAITS / f"{slug}.svg").write_text(svg, encoding="utf-8")


def main() -> None:
    scenes = {
        "clocktower-alley.svg": scene_clocktower_alley(),
        "clocktower-workshop.svg": scene_clocktower_workshop(),
        "gallery-night.svg": scene_gallery_night(),
        "restoration-lab.svg": scene_restoration_lab(),
        "archive-office.svg": scene_archive_office(),
        "dorm317.svg": scene_dorm317(),
        "dorm-duty.svg": scene_dorm_duty(),
    }
    for name, svg in scenes.items():
        (SCENES / name).write_text(svg, encoding="utf-8")

    # portraits are built explicitly in build_portraits (the tuple list returns svg strings)
    build_portraits()
    print(f"Built {len(scenes)} scenes and {len(list(PORTRAITS.glob('*.svg')))} portraits.")


if __name__ == "__main__":
    main()
