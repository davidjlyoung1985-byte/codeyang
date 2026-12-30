# -*- coding: utf-8 -*-
"""1) 验证 <b> 是否映射到 Hei 2) 解压页面流，看实际用了哪些字体。"""
import io, os, re, zlib

# ---- 1) platus 片段级检查 ----
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph

F = r"C:\Windows\Fonts"
pdfmetrics.registerFont(TTFont("Song", os.path.join(F, "simsun.ttc"), subfontIndex=0))
pdfmetrics.registerFont(TTFont("Hei", os.path.join(F, "simhei.ttf")))
pdfmetrics.registerFontFamily("Song", normal="Song", bold="Hei",
                             italic="Song", boldItalic="Hei")

st = ParagraphStyle("fml", fontName="Song", fontSize=12, leading=20)
p = Paragraph("<b>\u03b3 = 1 / \u221a(1 - \u03b2<super>2</super>)</b>", st)
p.wrap(470, 800)
lines = []
for ln in p.blPara.lines:
    frags = getattr(ln, "words", None) or getattr(ln, "frags", None)
    for fr in frags:
        lines.append("frag font=%s size=%s" % (getattr(fr, "fontName", "?"),
                                               getattr(fr, "fontSize", "?")))
print("\n".join(lines))

# ---- 2) PDF 实际字体 ----
pdf = os.path.join(os.environ["USERPROFILE"], "Desktop", "\u72ed\u4e49\u76f8\u5bf9\u8bba\u63a8\u5bfc\u8fc7\u7a0b.pdf")
data = open(pdf, "rb").read()
print("BaseFonts:", sorted({f.decode("latin-1") for f in re.findall(rb"/BaseFont\s*/([^\s/\]]+)", data)}))

# 资源字典: /F1 8 0 R  -> 对象 8 -> /BaseFont
objs = dict(re.findall(rb"(\d+) 0 obj(.*?)endobj", data, re.S))
name_map = {}
for num, body in objs.items():
    m = re.search(rb"/BaseFont\s*/([^\s/\]]+)", body)
    if m:
        name_map[num.decode()] = m.group(1).decode("latin-1")
print("font objects:", name_map)

res_refs = {}
for m in re.finditer(rb"/(F\d+)\s+(\d+) 0 R", data):
    res_refs[m.group(1).decode()] = m.group(2).decode()

used = {}
for s in re.findall(rb"stream\r?\n(.*?)endstream", data, re.S):
    try:
        d = zlib.decompress(s)
    except Exception:
        continue
    if b"Tf" not in d:
        continue
    for f, sz in re.findall(rb"/(F\d+)\s+([0-9.]+)\s+Tf", d):
        used.setdefault(f.decode(), set()).add(sz.decode())

print("used font sizes:", {k: sorted(v) for k, v in used.items()})
for k in sorted(used):
    print("  %s -> %s  sizes=%s" % (k, name_map.get(res_refs.get(k, ""), "?"), sorted(used[k])))
