"""Render the fixed Chinese vocabulary into small, normalized luminance features."""
import base64
import json
import sys
from PIL import Image, ImageDraw, ImageFont

# Noto Sans CJK SC Bold, SIL Open Font License. Only whole-label features ship.
font = ImageFont.truetype(sys.argv[1], 64, index=2)
out = {}
for name in json.load(sys.stdin):
    ink = Image.new("L", (512, 100))
    ImageDraw.Draw(ink).text((0, 0), name, font=font, fill=255)
    patch = ink.crop(ink.getbbox()).resize((len(name)*12, 12), Image.Resampling.LANCZOS)
    out[name] = base64.b64encode(patch.tobytes()).decode()
print(json.dumps(out, ensure_ascii=False, indent=2))
