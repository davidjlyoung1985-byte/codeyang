# -*- coding: utf-8 -*-
"""检查 make_sr_pdf.py 中每条公式/正文的行宽是否超出版心。"""
import io, re, os
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

F = r"C:\Windows\Fonts"
pdfmetrics.registerFont(TTFont("Song", os.path.join(F, "simsun.ttc"), subfontIndex=0))
pdfmetrics.registerFont(TTFont("Hei", os.path.join(F, "simhei.ttf")))

src = io.open(r"C:\Users\Ehua\codeyang\make_sr_pdf.py", encoding="utf-8").read()
avail = (210 - 44) * 2.8346
print("avail width pt", round(avail, 1))

pat = re.compile(r'^\s*F\("(?P<t>.*)"\),?\s*$')
n = 0
for line in src.split("\n"):
    m = pat.match(line)
    if not m:
        continue
    n += 1
    t = m.group("t")
    t = re.sub(r"</?(sub|super|b|i)>", "", t)
    t = t.replace("&#160;", " ")
    w = pdfmetrics.stringWidth(t, "Song", 12)
    flag = "OVER" if w > avail else "    "
    print(flag, round(w, 1), repr(t[:70]))
print("F lines checked:", n)
