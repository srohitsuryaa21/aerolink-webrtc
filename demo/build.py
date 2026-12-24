"""Assemble the demo from the app's own interface. Usage: python demo/build.py OUTPUT_FOLDER"""
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
out = Path(sys.argv[1])
shutil.copytree(ROOT / "wwwroot", out, dirs_exist_ok=True)
page = out / "index.html"
html = page.read_text(encoding="utf-8")


def swap(old, new):
    global html
    if old not in html:
        raise SystemExit(f"The page changed: {old!r} not found")
    html = html.replace(old, new)


shutil.copy(ROOT / "demo" / "signal.js", out)
swap('<script type="module" src="stream.js"></script>', '<script src="signal.js"></script>\n<script type="module" src="stream.js"></script>')
swap('<span class="subtitle">Wind farm monitoring</span>', '<span class="subtitle">Live demo · runs between tabs of this browser · <a href="https://github.com/srohitsuryaa21/aerolink-webrtc" style="color:inherit">Code</a></span>')

page.write_text(html, encoding="utf-8")
