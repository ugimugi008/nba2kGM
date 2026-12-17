import math, sys
import numpy as np
import cairocffi as cairo
from PIL import Image, ImageFilter

W, H = 1376, 768
rng = np.random.default_rng(11)

# ---------- camera (world: X across, Y up, Z away from viewer; feet) ----------
cam = np.array([25.0, 40.5, -92.2]); target = np.array([25.0, 0.0, 28.5])
fwd = target - cam; fwd /= np.linalg.norm(fwd)
right = np.cross([0, 1, 0], fwd); right /= np.linalg.norm(right)
up = np.cross(fwd, right)
F = 1762.0; CX, CY = W / 2, 495.0
def P(x, y, z):
    v = np.array([x, y, z], float) - cam
    xc, yc, zc = v @ right, v @ up, v @ fwd
    return (CX + F * xc / zc, CY - F * yc / zc)

surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
c = cairo.Context(surf)
c.set_antialias(cairo.ANTIALIAS_BEST)

def poly(pts, close=True):
    c.move_to(*pts[0])
    for p in pts[1:]: c.line_to(*p)
    if close: c.close_path()

def ground_poly(pts3):  # list of (x,z) on ground
    poly([P(x, 0, z) for x, z in pts3])

def curve(fn, n=80):
    pts = [fn(i / n) for i in range(n + 1)]
    c.move_to(*pts[0])
    for p in pts[1:]: c.line_to(*p)

# ---------- sky ----------
g = cairo.LinearGradient(0, 0, 0, H * 0.55)
g.add_color_stop_rgb(0, 0.03, 0.04, 0.09)
g.add_color_stop_rgb(0.6, 0.09, 0.08, 0.17)
g.add_color_stop_rgb(1, 0.32, 0.17, 0.16)
c.set_source(g); c.paint()

# ---------- skyline ----------
hz = P(25, 0, 106)[1]  # buildings stand behind the far fence
for layer, (tone, hmin, hmax, lit) in enumerate(((0.065, 120, 250, 0.10), (0.042, 40, 170, 0.16))):
    x = -10.0
    while x < W + 10:
        w = rng.integers(50, 140); h = rng.integers(hmin, hmax) * (1.35 if rng.random() < 0.12 else 1)
        top = hz - h
        c.set_source_rgb(tone, tone + 0.006, tone + 0.03); c.rectangle(x, top, w, h + 2); c.fill()
        for wy in np.arange(top + 10, hz - 8, 12):
            for wx in np.arange(x + 6, x + w - 8, 10):
                if rng.random() < lit:
                    warm = rng.random() < 0.7
                    c.set_source_rgba(1.0, 0.78 if warm else 0.9, 0.45 if warm else 0.95, rng.uniform(0.2, 0.6) * (0.6 if layer == 0 else 1))
                    c.rectangle(wx, wy, 3.5, 5); c.fill()
        x += w + rng.integers(-10, 4)
# warm city haze at street level
hg = cairo.LinearGradient(0, hz - 90, 0, hz)
hg.add_color_stop_rgba(0, 0.9, 0.45, 0.25, 0); hg.add_color_stop_rgba(1, 0.9, 0.45, 0.25, 0.16)
c.set_source(hg); c.rectangle(0, hz - 90, W, 90); c.fill()

# ---------- ground ----------
ground = [(-80, -60), (130, -60), (130, 108), (-80, 108)]
ground_poly(ground); c.set_source_rgb(0.20, 0.20, 0.215); c.fill()

# court paint: outer teal, playing area green, keys terracotta
ground_poly([(-6, -6), (56, -6), (56, 100), (-6, 100)]); c.set_source_rgb(0.13, 0.30, 0.29); c.fill()
ground_poly([(0, 0), (50, 0), (50, 94), (0, 94)]); c.set_source_rgb(0.16, 0.42, 0.33); c.fill()
for z0, z1 in ((0, 19), (75, 94)):
    ground_poly([(17, z0), (33, z0), (33, z1), (17, z1)]); c.set_source_rgb(0.63, 0.24, 0.18); c.fill()
# center circle fill
c.new_path(); curve(lambda t: P(25 + 6 * math.cos(2 * math.pi * t), 0, 47 + 6 * math.sin(2 * math.pi * t)))
c.close_path(); c.set_source_rgb(0.63, 0.24, 0.18); c.fill()

# lines
def lines_white(width=2.2, a=0.85):
    c.set_source_rgba(0.93, 0.92, 0.86, a); c.set_line_width(width); c.stroke()
ground_poly([(0, 0), (50, 0), (50, 94), (0, 94)]); lines_white(2.6)
c.move_to(*P(0, 0, 47)); c.line_to(*P(50, 0, 47)); lines_white()
c.new_path(); curve(lambda t: P(25 + 6 * math.cos(2 * math.pi * t), 0, 47 + 6 * math.sin(2 * math.pi * t))); lines_white()
for far in (True, False):
    zb = 0 if far else 94; s = 1 if far else -1
    ground_poly([(17, zb), (33, zb), (33, zb + s * 19), (17, zb + s * 19)]); lines_white()
    c.new_path(); curve(lambda t: P(25 + 6 * math.cos(math.pi * t), 0, zb + s * 19 + s * 6 * math.sin(math.pi * t))); lines_white()
    # three-point line
    rz = zb + s * 5.25
    a0 = math.asin(1 / 1)  # placeholder
    c.move_to(*P(3, 0, zb)); c.line_to(*P(3, 0, zb + s * 14))
    c.new_path()
    c.move_to(*P(3, 0, zb)); c.line_to(*P(3, 0, zb + s * 14)); lines_white()
    c.move_to(*P(47, 0, zb)); c.line_to(*P(47, 0, zb + s * 14)); lines_white()
    ang = math.acos(22 / 23.75)
    c.new_path(); curve(lambda t: P(25 - 23.75 * math.cos(ang + (math.pi - 2 * ang) * t), 0, rz + s * 23.75 * math.sin(ang + (math.pi - 2 * ang) * t))); lines_white()

base = np.frombuffer(surf.get_data(), np.uint8).reshape(H, W, 4).copy()

# ---------- texture: asphalt grain + cracks + wear ----------
yy, xx = np.mgrid[0:H, 0:W]
gmask = yy > hz - 1
noise = rng.normal(0, 1, (H, W)).astype(np.float32)
fine = np.array(Image.fromarray(((noise * 22) + 128).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6)), np.float32) - 128
blot = np.array(Image.fromarray(((rng.normal(0, 1, (H // 8, W // 8)) * 40) + 128).clip(0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(6)), np.float32) - 128
shade = 1 + (fine * 0.006 + blot * 0.0035)
img = base[..., :3].astype(np.float32)  # BGRA in cairo memory
img[gmask] *= shade[gmask, None]

# floodlight pools
pool_pts = [P(4, 0, 22), P(46, 0, 22), P(6, 0, 74), P(44, 0, 74)]
light = np.full((H, W), 0.55, np.float32)
for (px, py) in pool_pts:
    d2 = ((xx - px) / 520) ** 2 + ((yy - py) / 230) ** 2
    light += 0.42 * np.exp(-d2 * 2.2)
img[gmask] *= np.minimum(light, 1.25)[gmask, None]
img = img.clip(0, 255)
base[..., :3] = img.astype(np.uint8)
surf2 = cairo.ImageSurface.create_for_data(bytearray(base.tobytes()), cairo.FORMAT_ARGB32, W, H)
c = cairo.Context(surf2); c.set_antialias(cairo.ANTIALIAS_BEST)

# cracks
for _ in range(26):
    x0, z0 = rng.uniform(-4, 54), rng.uniform(-4, 98)
    pts = [(x0, z0)]
    ang = rng.uniform(0, 2 * math.pi)
    for _ in range(rng.integers(5, 14)):
        ang += rng.normal(0, 0.6); l = rng.uniform(0.6, 2.2)
        x0 += math.cos(ang) * l; z0 += math.sin(ang) * l; pts.append((x0, z0))
    c.new_path(); poly([P(x, 0, z) for x, z in pts], close=False)
    c.set_source_rgba(0.04, 0.04, 0.05, 0.55); c.set_line_width(1.1); c.stroke()

# ---------- fences (chain link) ----------
def fence_panel(x0, z0, x1, z1, h=14, alpha=0.32):
    n = int(max(abs(x1 - x0), abs(z1 - z0)) / 1.2)
    for i in range(n + 1):
        t = i / n; x = x0 + (x1 - x0) * t; z = z0 + (z1 - z0) * t
        for k in range(-int(h / 1.2), int(h / 1.2) + 1):
            # diagonals: from (t, 0) going up while moving one cell
            pass
    # mesh as two families of diagonals in the panel plane
    L = math.hypot(x1 - x0, z1 - z0); step = 1.1
    for s in np.arange(-h, L + h, step):
        for sign in (1, -1):
            a0, a1 = s, s + sign * h
            ta = max(0, min(L, a0)); tb = max(0, min(L, a1))
            # clip the diagonal from (a0,0) to (a1,h) to 0..L
            if (a0 < 0 and a1 < 0) or (a0 > L and a1 > L): continue
            def pt(a, y):
                return P(x0 + (x1 - x0) * a / L, y, z0 + (z1 - z0) * a / L)
            ya = 0 if 0 <= a0 <= L else h * ((0 if a0 < 0 else L) - a0) / (a1 - a0)
            yb = h if 0 <= a1 <= L else h * ((0 if a1 < 0 else L) - a0) / (a1 - a0)
            c.move_to(*pt(max(0, min(L, a0)), ya)); c.line_to(*pt(max(0, min(L, a1)), yb))
    c.set_source_rgba(0.62, 0.66, 0.70, alpha); c.set_line_width(0.6); c.stroke()
    # posts and top rail
    for t in np.linspace(0, 1, max(2, int(L / 10) + 1)):
        x = x0 + (x1 - x0) * t; z = z0 + (z1 - z0) * t
        c.move_to(*P(x, 0, z)); c.line_to(*P(x, h, z))
    c.move_to(*P(x0, h, z0)); c.line_to(*P(x1, h, z1))
    c.set_source_rgba(0.55, 0.58, 0.62, 0.85); c.set_line_width(2.0); c.stroke()

fence_panel(-14, 106, 64, 106, alpha=0.38)
fence_panel(-14, -30, -14, 106, alpha=0.24)
fence_panel(64, -30, 64, 106, alpha=0.24)

# ---------- light poles ----------
for (x, z) in ((-10, 20), (60, 20), (-10, 74), (60, 74)):
    c.move_to(*P(x, 0, z)); c.line_to(*P(x, 26, z))
    c.set_source_rgb(0.30, 0.31, 0.34); c.set_line_width(5 if z < 50 else 3.5); c.stroke()
    lx, ly = P(x, 26, z)
    for r, a in ((90, 0.10), (45, 0.22), (18, 0.6), (7, 1.0)):
        rg = cairo.RadialGradient(lx, ly, 0, lx, ly, r)
        rg.add_color_stop_rgba(0, 1, 0.93, 0.75, a); rg.add_color_stop_rgba(1, 1, 0.85, 0.6, 0)
        c.set_source(rg); c.arc(lx, ly, r, 0, 2 * math.pi); c.fill()

# ---------- hoops (pole, fan backboard, rim, chain net) ----------
def hoop(zb, s):
    FAR = zb > 50
    zpole = zb - s * 4.5
    c.move_to(*P(25, 0, zpole)); c.line_to(*P(25, 10.5, zpole)); c.line_to(*P(25, 10.5, zb + s * 0.2))
    c.set_source_rgb(0.22, 0.24, 0.27); c.set_line_width(9 if not FAR else 4); c.stroke()
    bz = zb + s * 0.4
    # fan backboard
    pts = [P(25 + 3.6 * math.cos(math.pi * t), 10.6 + 2.6 * math.sin(math.pi * t), bz) for t in np.linspace(0, 1, 30)]
    pts = [P(22, 9.6, bz), P(22, 10.6, bz)] + pts[::-1][1:] + [P(28, 10.6, bz), P(28, 9.6, bz)]
    pts = [P(25 - 3.6, 9.4, bz)] + [P(25 + 3.6 * math.cos(math.pi - math.pi * t), 10.4 + 2.8 * math.sin(math.pi * t), bz) for t in np.linspace(0, 1, 30)] + [P(25 + 3.6, 9.4, bz)]
    poly(pts); c.set_source_rgba(0.82, 0.80, 0.74, 0.95); c.fill_preserve()
    c.set_source_rgb(0.35, 0.35, 0.36); c.set_line_width(1.5 if FAR else 3); c.stroke()
    poly([P(24.2, 10.0, bz), P(25.8, 10.0, bz), P(25.8, 11.1, bz), P(24.2, 11.1, bz)])
    c.set_source_rgb(0.75, 0.25, 0.15); c.set_line_width(1 if FAR else 2.5); c.stroke()
    # rim
    rz = zb + s * 5.25 - s * 4.0 + s * 0.0
    rz = bz + s * 1.3
    c.new_path(); curve(lambda t: P(25 + 0.75 * math.cos(2 * math.pi * t), 10, rz + 0.75 * math.sin(2 * math.pi * t)), 40)
    c.close_path(); c.set_source_rgb(0.85, 0.35, 0.12); c.set_line_width(1.5 if FAR else 4); c.stroke()
    # chain net: strands from rim down and inward
    for k in range(12):
        a = 2 * math.pi * k / 12
        x0, z0 = 25 + 0.75 * math.cos(a), rz + 0.75 * math.sin(a)
        x1, z1 = 25 + 0.45 * math.cos(a + 0.5), rz + 0.45 * math.sin(a + 0.5)
        c.move_to(*P(x0, 10, z0)); c.line_to(*P(x1, 8.4, z1))
    c.set_source_rgba(0.78, 0.80, 0.82, 0.8); c.set_line_width(0.7 if FAR else 1.8); c.stroke()

hoop(0, 1)
hoop(94, -1)

# ---------- vignette ----------
vg = cairo.RadialGradient(W / 2, H * 0.55, H * 0.25, W / 2, H * 0.55, W * 0.75)
vg.add_color_stop_rgba(0, 0, 0, 0, 0); vg.add_color_stop_rgba(1, 0, 0, 0, 0.7)
c.set_source(vg); c.paint()

arr = np.frombuffer(surf2.get_data(), np.uint8).reshape(H, W, 4)
Image.fromarray(arr[..., [2, 1, 0]]).save(sys.argv[1], quality=86)
print('ok')
