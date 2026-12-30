# -*- coding: utf-8 -*-
"""找出真正的页面内容流，统计每个字体资源被用了多少次。"""
import os, re, zlib

pdf = os.path.join(os.environ["USERPROFILE"], "Desktop", "\u72ed\u4e49\u76f8\u5bf9\u8bba\u63a8\u5bfc\u8fc7\u7a0b.pdf")
data = open(pdf, "rb").read()

# 对象表
objs = dict(re.findall(rb"(\d+) 0 obj\s*(.*?)\s*endobj", data, re.S))

# 每个页面的 /Contents
pages = [n for n, b in objs.items() if b"/Type /Page" in b and b"/Type /Pages" not in b]
print("page objects:", [p.decode() for p in pages])

# 字体资源: /Font << /F1 5 0 R ... >>
fontres = {}
for n, b in objs.items():
    m = re.search(rb"/Font\s*<<(.*?)>>", b, re.S)
    if m:
        for f, ref in re.findall(rb"/(\w+)\s+(\d+) 0 R", m.group(1)):
            bn = re.search(rb"/BaseFont\s*/([^\s/\]]+)", objs.get(ref.decode(), b""))
            fontres[f.decode()] = bn.group(1).decode("latin-1") if bn else "?"
print("font resources:", fontres)

total = {}
for p in pages:
    b = objs[p]
    cm = re.search(rb"/Contents\s+(\d+) 0 R", b)
    if not cm:
        continue
    body = objs.get(cm.group(1).decode(), b"")
    sm = re.search(rb"stream\r?\n(.*?)\r?\nendstream", body, re.S)
    if not sm:
        continue
    raw = sm.group(1)
    try:
        d = zlib.decompress(raw)
    except Exception:
        d = raw
    for f, sz in re.findall(rb"/(\w+)\s+([0-9.]+)\s+Tf", d):
        k = (f.decode(), sz.decode())
        total[k] = total.get(k, 0) + 1

for (f, sz), n in sorted(total.items()):
    print("  %-4s %-5s x%-4d -> %s" % (f, sz, n, fontres.get(f, "?")))
