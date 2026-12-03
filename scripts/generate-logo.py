# Fonts (OFL): https://github.com/google/fonts/tree/main/ofl/fraunces and /ofl/inter — save as Fraunces.ttf / Inter.ttf
# Requires: pip install fonttools. Run: python scripts/generate-logo.py public <fonts_dir>, then rsvg-convert the PNGs.
"""HusoPizza logo generator v2. Usage: python gen2.py <public_dir> <fonts_dir>"""
import math, os, random, sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

OUT, FONTS = sys.argv[1], sys.argv[2]

# ---------- palette ----------
RED, RED_HI, RED_LO = "#B93424", "#CF4630", "#8E2418"
CRUST_LO, CRUST_MID, CRUST_HI = "#C9822F", "#E7A955", "#F7D08A"
CHAR = "#5A2E17"
SAUCE, SAUCE_LO = "#E8542F", "#C23A22"
MOZZ, MOZZ_SH = "#FFF9EE", "#F1DFC2"
BASIL, BASIL_HI, BASIL_VEIN = "#2F6B33", "#4E9A47", "#7DBE6E"
INK, INK_SOFT, CREAM = "#2A1810", "#8A6A55", "#FAF6F0"


def P(x, y): return f"{x:.1f},{y:.1f}"


def polar(cx, cy, r, deg):
    a = math.radians(deg)
    return cx + r * math.cos(a), cy + r * math.sin(a)


def blob(cx, cy, r, seed, amp=0.08, n=12):
    """Smooth irregular closed shape (Catmull-Rom -> cubic Bézier)."""
    rnd = random.Random(seed)
    ph = [rnd.uniform(0, 6.28) for _ in range(3)]
    pts = []
    for i in range(n):
        t = i / n * 2 * math.pi
        k = 1 + amp * (math.sin(2 * t + ph[0]) * .5 + math.sin(3 * t + ph[1]) * .35 + math.sin(5 * t + ph[2]) * .15)
        pts.append((cx + r * k * math.cos(t), cy + r * k * math.sin(t)))
    d = f"M{P(*pts[0])}"
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f" C{P(*c1)} {P(*c2)} {P(*p2)}"
    return d + "Z"


def wedge(cx, cy, r, a0, a1):
    return f"M{P(cx, cy)} L{P(*polar(cx, cy, r, a0))} A{r:.1f},{r:.1f} 0 0 1 {P(*polar(cx, cy, r, a1))}Z"


def leaf(x, y, rot, s, uid):
    return (f'<g transform="translate({x:.1f},{y:.1f}) rotate({rot}) scale({s:.3f})">'
            f'<path d="M-30,0 C-18,-19 12,-21 30,0 C12,21 -18,19 -30,0Z" fill="url(#basil{uid})"/>'
            f'<path d="M-26,0 C-8,-1 12,-1 27,0" fill="none" stroke="{BASIL_VEIN}" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>'
            f'<path d="M-8,0 L2,-9 M6,0 L15,-7 M-6,0 L3,8 M8,0 L16,6" stroke="{BASIL_VEIN}" stroke-width="1.4" stroke-linecap="round" opacity=".55"/>'
            f'</g>')


def pizza_body(cx, cy, R, uid, simple=False):
    s = R / 170
    rnd = random.Random(7)
    g = [f'<path d="{blob(cx, cy, R, 1, .018, 16)}" fill="url(#crust{uid})"/>']
    # leopard char on the cornicione
    for i in range(14 if simple else 34):
        a = i * 360 / 34 + rnd.uniform(-5, 5)
        rr = R - rnd.uniform(9, 24) * s
        x, y = polar(cx, cy, rr, a)
        big = simple or rnd.random() < .35
        g.append(f'<path d="{blob(x, y, (rnd.uniform(4, 7) if big else rnd.uniform(1.8, 3.2)) * s, i + 50, .3, 7)}" '
                 f'fill="{CHAR}" opacity="{rnd.uniform(.45, .8):.2f}"/>')
    g.append(f'<path d="{blob(cx, cy, R - 30 * s, 3, .035, 14)}" fill="{SAUCE_LO}"/>')
    g.append(f'<path d="{blob(cx, cy, R - 33 * s, 3, .035, 14)}" fill="url(#sauce{uid})"/>')
    # torn mozzarella
    mozz = [(-55, 80, 30), (190, 78, 34), (110, 88, 30), (25, 72, 26)] if simple else [(-55, 80, 27), (190, 78, 30), (115, 88, 26), (25, 72, 23), (250, 40, 20), (75, 35, 17)]
    for k, (a, r, sz) in enumerate(mozz):
        x, y = polar(cx, cy, r * s, a)
        g.append(f'<path d="{blob(x + 1.5 * s, y + 2.5 * s, sz * s, 100 + k, .22, 9)}" fill="{MOZZ_SH}"/>')
        g.append(f'<path d="{blob(x, y, sz * s, 100 + k, .22, 9)}" fill="{MOZZ}"/>')
    leaves = [(222, 108, 35), (60, 100, 150)] if simple else [(222, 108, 35), (60, 100, 150), (8, 98, 95), (150, 55, -25)]
    for a, r, rot in leaves:
        x, y = polar(cx, cy, r * s, a)
        g.append(leaf(x, y, rot, s * (1.15 if simple else .95), uid))
    # olive-oil sheen
    g.append(f'<ellipse cx="{cx - 40 * s:.1f}" cy="{cy - 45 * s:.1f}" rx="{60 * s:.1f}" ry="{34 * s:.1f}" '
             f'transform="rotate(-30 {cx - 40 * s:.1f} {cy - 45 * s:.1f})" fill="#fff" opacity=".10"/>')
    return "\n".join(g)


def pizza(cx, cy, R, bg_fill, uid, simple=False):
    s = R / 170
    a0, a1 = -80, -28
    mid = math.radians((a0 + a1) / 2)
    off = (52 if simple else 56) * s
    dx, dy = off * math.cos(mid), off * math.sin(mid)
    body = pizza_body(cx, cy, R, uid, simple)
    tip = (cx + dx, cy + dy)
    # cheese strands between pie centre and lifted slice tip
    strands = []
    for i, (sag, w, op) in enumerate([] if simple else [(14, 6, 1), (5, 3.6, .95), (24, 2.8, .9)]):
        ox, oy = (i - 1) * 5 * s, (i - 1) * 3 * s
        x0, y0 = cx + 22 * s * math.cos(mid) + ox, cy + 22 * s * math.sin(mid) + oy + 10 * s
        x1, y1 = tip[0] + 18 * s * math.cos(mid) + ox * .6, tip[1] + 18 * s * math.sin(mid) + 6 * s
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2 + sag * s
        strands.append(f'<path d="M{P(x0, y0)} Q{P(mx, my)} {P(x1, y1)}" fill="none" stroke="{MOZZ}" '
                       f'stroke-width="{w * s:.1f}" stroke-linecap="round" opacity="{op}"/>')
    return f'''<defs>
  <radialGradient id="crust{uid}" cx="{cx}" cy="{cy}" r="{R}" gradientUnits="userSpaceOnUse">
    <stop offset=".72" stop-color="{CRUST_HI}"/><stop offset=".86" stop-color="{CRUST_MID}"/><stop offset="1" stop-color="{CRUST_LO}"/>
  </radialGradient>
  <radialGradient id="sauce{uid}" cx="{cx - 30 * s}" cy="{cy - 30 * s}" r="{R}" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#F26B3F"/><stop offset="1" stop-color="{SAUCE}"/>
  </radialGradient>
  <linearGradient id="basil{uid}" x1="0" y1="-1" x2="0" y2="1" gradientUnits="objectBoundingBox">
    <stop offset="0" stop-color="{BASIL_HI}"/><stop offset="1" stop-color="{BASIL}"/>
  </linearGradient>
  <clipPath id="slice{uid}"><path d="{wedge(cx, cy, R + 4, a0, a1)}"/></clipPath>
  <mask id="hole{uid}"><rect x="-1000" y="-1000" width="3000" height="3000" fill="#fff"/>
    <path d="{wedge(cx, cy, R + 6, a0, a1)}" fill="#000" stroke="#000" stroke-width="{3 * s:.1f}" stroke-linejoin="round"/></mask>
  <filter id="soft{uid}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="{9 * s:.1f}"/></filter>
</defs>
<ellipse cx="{cx + 6 * s:.1f}" cy="{cy + 16 * s:.1f}" rx="{R:.1f}" ry="{R * .97:.1f}" fill="#000" opacity=".22" filter="url(#soft{uid})"/>
<g mask="url(#hole{uid})">
{body}
</g>
<path d="{wedge(cx, cy, R * .98, a0 + 3, a1 - 3)}" transform="translate({dx * .55:.1f},{dy * .55 + 14 * s:.1f})" fill="#000" opacity=".25" filter="url(#soft{uid})"/>
{chr(10).join(strands)}
<g transform="translate({dx:.1f},{dy:.1f})"><g clip-path="url(#slice{uid})">
{body}
</g></g>'''


def icon(scale=1.0, rx=112, uid="a", simple=False):
    R = (176 if simple else 164) * scale
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<defs><radialGradient id="bg{uid}" cx="150" cy="110" r="520" gradientUnits="userSpaceOnUse">
  <stop offset="0" stop-color="{RED_HI}"/><stop offset=".55" stop-color="{RED}"/><stop offset="1" stop-color="{RED_LO}"/></radialGradient></defs>
<rect width="512" height="512" rx="{rx}" fill="url(#bg{uid})"/>
{pizza(240 if simple else 244, 276 if simple else 274, R, RED, uid, simple)}
</svg>
'''


# ---------- outlined text ----------
def load(path, axes):
    f = TTFont(path)
    return instancer.instantiateVariableFont(f, axes)


def text_path(font, text, x, y, size, tracking=0):
    gs = font.getGlyphSet()
    cmap = font.getBestCmap()
    hmtx = font["hmtx"]
    upm = font["head"].unitsPerEm
    k = size / upm
    pen = SVGPathPen(gs)
    cx = x
    for ch in text:
        if ch == " ":
            cx += hmtx[cmap[32]][0] * k + tracking
            continue
        gname = cmap[ord(ch)]
        tp = TransformPen(pen, (k, 0, 0, -k, cx, y))
        gs[gname].draw(tp)
        cx += hmtx[gname][0] * k + tracking
    return pen.getCommands(), cx - tracking


def wordmark(dark=False):
    fr = load(os.path.join(FONTS, "Fraunces.ttf"), {"wght": 760, "opsz": 96, "SOFT": 100, "WONK": 0})
    it = load(os.path.join(FONTS, "Inter.ttf"), {"wght": 650, "opsz": 14})
    huso, x1 = text_path(fr, "Huso", 214, 128, 104, -1.5)
    piz, x2 = text_path(fr, "Pizza", x1 + 2, 128, 104, -1.5)
    tag, x3 = text_path(it, "TEIG · GARE · BACKPLAN", 218, 170, 20, 5.2)
    w = math.ceil(max(x2, x3) + 24)
    ink = CREAM if dark else INK
    sub = "#C9AE98" if dark else INK_SOFT
    pz = "#EE6A4C" if dark else RED
    body = icon(uid="w").split("\n", 1)[1].rsplit("</svg>", 1)[0]
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} 200" width="{w}" height="200">
<g transform="translate(20,20) scale(0.3125)">{body}</g>
<path d="{huso}" fill="{ink}"/>
<path d="{piz}" fill="{pz}"/>
<path d="{tag}" fill="{sub}"/>
</svg>
'''


os.makedirs(os.path.join(OUT, "icons"), exist_ok=True)
open(os.path.join(OUT, "favicon.svg"), "w").write(icon(simple=True, uid="f"))
open(os.path.join(OUT, "icon.svg"), "w").write(icon())
open(os.path.join(OUT, "icon-maskable.svg"), "w").write(icon(scale=.8, rx=0, uid="m"))
open(os.path.join(OUT, "logo.svg"), "w").write(wordmark())
open(os.path.join(OUT, "logo-dark.svg"), "w").write(wordmark(dark=True))
