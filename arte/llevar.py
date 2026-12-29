"""Pasa las capas a webp, a ia/escena: python llevar.py SENTADOS BAILE ia/escena"""
import sys
from pathlib import Path
from PIL import Image
a, b, s = map(Path, sys.argv[1:4])
s.mkdir(parents=True, exist_ok=True)
for n in ("orion", "chatgpt", "gemini", "claude", "local", "atras", "delante", "llama"):
    Image.open(a / f"{n}.png").save(s / f"{n}.webp", quality=90, alpha_quality=92, method=6)
for n in (f"{q}_{v}" for q in ("orion", "chatgpt", "gemini", "claude", "local") for v in ("fr", "tf", "la", "tb", "ba")):
    Image.open(b / f"{n}.png").save(s / f"b_{n}.webp", quality=86, alpha_quality=90, method=6)
(s / "baile.json").write_text((b / "baile.json").read_text())
