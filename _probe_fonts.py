# -*- coding: utf-8 -*-
"""验证 <b> / <sub> / <super> 实际解析成的字体名与字号。"""
import os
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle

F = r"C:\Windows\Fonts"
pdfmetrics.registerFont(TTFont("Song", os.path.join(F, "simsun.ttc"), subfontIndex=0))
pdfmetrics.registerFont(TTFont("Hei", os.path.join(F, "simhei.ttf")))

st = ParagraphStyle("fml", fontName="Song", fontSize=12, leading=20)

samples = [
    "plain 中文 γ = 1 / √(1 - β<super>2</super>)",
    "<b>bold 中文 γ = 1 / √(1 - β<super>2</super>)</b>",
    "sub u<sub>x</sub> super c<super>2</super>",
]
for s in samples:
    p = Paragraph(s, st)
    p.wrap(470, 800)
    print("TEXT:", s)
    for ln in p.blPara.lines:
        frags = getattr(ln, "words", None) or getattr(ln, "frags", None)
        for fr in frags:
            fn = getattr(fr, "fontName", None)
            if fn is None and isinstance(fr, tuple):
                fn = fr[0]
            print("   frag font=%s size=%s" % (fn, getattr(fr, "fontSize", "?")))
    print()
