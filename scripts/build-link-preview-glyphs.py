#!/usr/bin/env python3
"""Builds shell/assets/og/glyphs/*.bin for link-preview-card.js (EKODI-LINK-PREVIEW-004).

The Worker has no font engine, so the letters it may need are drawn once here: every Hangul syllable of
KS X 1001 and printable ASCII, 2 bits per pixel, each glyph deflated on its own so the Worker inflates
only the letters of one site name. Pack file = codepoint >> 8 in hex; "s" packs hold the small text.
Pack: u16 count, then per glyph u16 codepoint, u8 advance, u32 offset, u16 length, then the data.
Needs Pillow and Noto Sans CJK (fonts-noto-cjk, SIL OFL 1.1). Usage: python3 scripts/build-link-preview-glyphs.py
"""
import os, struct, zlib
from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(__file__), '..', 'shell/assets/og/glyphs')
FONTS = '/usr/share/fonts/opentype/noto/NotoSansCJK-%s.ttc'
ASCII = [chr(c) for c in range(0x20, 0x7f)] + ['·']
HANGUL = [bytes([a, b]).decode('euc_kr') for a in range(0xb0, 0xc9) for b in range(0xa1, 0xff)]


def packs(prefix, chars, weight, size, width, height):
    font = ImageFont.truetype(FONTS % weight, size, index=1)  # index 1: Korean
    groups = {}
    for ch in chars:
        img = Image.new('L', (width, height), 0)
        ImageDraw.Draw(img).text((2, height * 0.8), ch, font=font, fill=255, anchor='ls')
        px = [min(3, (v * 3 + 127) // 255) for v in img.tobytes()]
        raw = bytes(px[i] << 6 | px[i + 1] << 4 | px[i + 2] << 2 | px[i + 3] for i in range(0, len(px), 4))
        z = zlib.compressobj(9, zlib.DEFLATED, -15)
        groups.setdefault(ord(ch) >> 8, []).append((ord(ch), round(font.getlength(ch)), z.compress(raw) + z.flush()))
    for group, glyphs in groups.items():
        head, data = struct.pack('<H', len(glyphs)), b''
        for code, advance, body in glyphs:
            head += struct.pack('<HBIH', code, advance, len(data), len(body))
            data += body
        with open(os.path.join(OUT, f'{prefix}{group:02x}.bin'), 'wb') as f:
            f.write(head + data)


os.makedirs(OUT, exist_ok=True)
packs('t', ASCII + HANGUL, 'Black', 112, 120, 140)
packs('s', ASCII, 'Regular', 32, 40, 44)
