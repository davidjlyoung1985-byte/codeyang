# -*- coding: utf-8 -*-
"""直接看页面对象结构 + 内容流里的 Tf 标记，确认 Helvetica 是否真的被用来排字。"""
import os, re, zlib

pdf = os.path.join(os.environ["USERPROFILE"], "Desktop", "\u72ed\u4e49\u76f8\u5bf9\u8bba\u63a8\u5bfc\u8fc7\u7a0b.pdf")
data = open(pdf, "rb").read()

m = re.search(rb"3 0 obj\s*(.*?)\s*endobj", data, re.S)
print("--- obj 3 (page 1) ---")
print(m.group(1)[:600].decode("latin-1"))
print()

# 找到 /Resources 里的字体映射
allres = re.findall(rb"/Font\s*<<(.{0,400}?)>>", data, re.S)
print("font dicts found:", len(allres))
for r in allres[:3]:
    print("  ", r.decode("latin-1").replace("\n", " ")[:300])
print()

# 压缩流里的 Tf 标记
count = 0
for s in re.findall(rb"stream\r?\n(.*?)endstream", data, re.S):
    try:
        d = zlib.decompress(s)
    except Exception:
        continue
    tf = re.findall(rb"/(F\d+)\s+([0-9.]+)\s+Tf", d)
    if tf:
        from collections import Counter
        c = Counter((a.decode(), b.decode()) for a, b in tf)
        print("stream tf counts:", dict(c))
        count += 1
print("streams with Tf:", count)
