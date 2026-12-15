"""Render the mark's PNG and ICO files from the SVGs in this folder (headless Chrome via Playwright, then Pillow).

    python render_png.py

Writes app-icon-512.png, app-icon-192.png, apple-touch-icon.png (180), favicon-32.png, favicon-16.png, favicon.ico,
og-lockup.png (1200x630 share card: lockup on first light).
"""
import os
import pathlib

from PIL import Image
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent

JOBS = [  # svg, out, size
    ("app-icon.svg", "app-icon-512.png", 512),
    ("app-icon.svg", "app-icon-192.png", 192),
    ("app-icon.svg", "apple-touch-icon.png", 180),
    ("favicon.svg", "favicon-32.png", 32),
    ("favicon-16.svg", "favicon-16.png", 16),
]


def page_for(svg_name, size):
    src = (HERE / svg_name).read_text(encoding="utf-8")
    return (f"<!doctype html><html><body style='margin:0;background:transparent'>"
            f"<div style='width:{size}px;height:{size}px'>{src.replace('<svg ', f'<svg width=\"{size}\" height=\"{size}\" ', 1)}</div>"
            f"</body></html>")


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome")
        for svg_name, out, size in JOBS:
            pg = b.new_page(viewport={"width": size, "height": size}, device_scale_factor=1)
            pg.set_content(page_for(svg_name, size))
            pg.screenshot(path=str(HERE / out), omit_background=True, clip={"x": 0, "y": 0, "width": size, "height": size})
            pg.close()
            print("wrote", out)
        # share card
        lock = (HERE / "lockup.svg").read_text(encoding="utf-8").replace("<svg ", "<svg height=\"150\" ", 1)
        pg = b.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
        pg.set_content("<!doctype html><body style='margin:0;width:1200px;height:630px;background:#F6F6FF;display:grid;"
                       f"place-items:center'>{lock}</body>")
        pg.screenshot(path=str(HERE / "og-lockup.png"))
        print("wrote og-lockup.png")
        b.close()
    ico = [Image.open(HERE / "favicon-16.png"), Image.open(HERE / "favicon-32.png")]
    ico[1].save(HERE / "favicon.ico", sizes=[(16, 16), (32, 32)], append_images=[ico[0]])
    print("wrote favicon.ico")


if __name__ == "__main__":
    os.chdir(HERE)
    main()
