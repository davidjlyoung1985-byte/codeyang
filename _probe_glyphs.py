# -*- coding: utf-8 -*-
"""检查候选 Unicode 字符在 SimSun / SimHei 中是否有字形。"""
import os
from reportlab.pdfbase.ttfonts import TTFontFile

F = r"C:\Windows\Fonts"
song = TTFontFile(os.path.join(F, "simsun.ttc"), subfontIndex=0).charToGlyph
hei = TTFontFile(os.path.join(F, "simhei.ttf")).charToGlyph

cands = {
    "sup2": "\u00b2", "sup3": "\u00b3", "sup4": "\u2074", "supn": "\u207f",
    "sub0": "\u2080", "sub1": "\u2081", "sub2": "\u2082", "sub3": "\u2083",
    "subx": "\u2093", "prime": "\u2032", "minus": "\u2212", "arrow": "\u2192",
    "rsquo": "\u2033", "cdot": "\u00b7", "times": "\u00d7", "approx": "\u2248",
    "leq": "\u2264", "geq": "\u2265", "sqrt": "\u221a", "Delta": "\u0394",
    "gamma": "\u03b3", "beta": "\u03b2", "tau": "\u03c4", "mu": "\u03bc",
    "ne": "\u2260", "pm": "\u00b1", "bullet": "\u2022", "nequiv": "\u2261",
    "implies": "\u21d2", "approx2": "\u223c", "infty": "\u221e", "angstrom": "\u00c5",
    "frac12": "\u00bd", "emdash": "\u2014", "ensp": "\u2002", "quo": "\u201c",
}
print("%-9s %-4s %-5s %-5s" % ("name", "char", "song", "hei"))
for k, v in cands.items():
    print("%-9s U+%04X %-5s %-5s" % (k, ord(v), ord(v) in song, ord(v) in hei))
