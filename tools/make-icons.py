"""生成 App 图标 PNG（192 / 512 / 180 / maskable-512）。需要 Pillow。"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets"
SIZE = 1024


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(size, top_left, bottom_right):
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x / size + y / size) / 2
            px[x, y] = lerp(top_left, bottom_right, t)
    return img


def rounded_mask(size, radius):
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def draw_art(canvas, scale=1.0, offset=0):
    """在 1024 画布上画台阶与星星；scale<1 用于 maskable 安全区。"""
    d = ImageDraw.Draw(canvas)
    # 抬升渐变上的高光圆
    d.ellipse((680, 60, 940, 320), fill=(255, 255, 255, 40))
    steps = [
        (240, 572, 144, 212),
        (440, 452, 144, 332),
        (640, 320, 144, 464),
    ]
    for x, y, w, h in steps:
        if scale != 1.0:
            cx, cy = offset + (x + w / 2) * scale, offset + (y + h / 2) * scale
            w, h = w * scale, h * scale
            x, y = cx - w / 2, cy - h / 2
        d.rounded_rectangle((x, y, x + w, y + h), radius=int(52 * scale), fill=(255, 255, 255, 255))
    # 星星
    cx, cy, r = offset + 512 * scale, offset + 192 * scale, 74 * scale
    points = []
    import math

    for i in range(10):
        angle = -math.pi / 2 + i * math.pi / 5
        rad = r if i % 2 == 0 else r * 0.45
        points.append((cx + rad * math.cos(angle), cy + rad * math.sin(angle)))
    d.polygon(points, fill=(255, 243, 191, 255))


def make(size, maskable=False):
    base = gradient(SIZE, (18, 184, 134), (99, 230, 190)).convert("RGBA")
    layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    if maskable:
        draw_art(layer, scale=0.72, offset=SIZE * 0.14)
    else:
        draw_art(layer)
    base.alpha_composite(layer)
    if not maskable:
        base.putalpha(rounded_mask(SIZE, 224))
    return base.resize((size, size), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    targets = [
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-180.png", 180, False),
        ("icon-maskable-512.png", 512, True),
    ]
    for name, size, maskable in targets:
        make(size, maskable).save(OUT / name)
        print("wrote", OUT / name)


if __name__ == "__main__":
    main()
