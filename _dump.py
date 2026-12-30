# -*- coding: utf-8 -*-
"""导出 PDF 页面内容流到 utf-8 文件，便于检查字体/字号。"""
import io, os, re, zlib

pdf = os.path.join(os.environ["USERPROFILE"], "Desktop", "狭义相对论推导过程.pdf")
out = r"C:\Users\Ehua\codeyang\_page1.txt"
data = open(pdf, "rb").read()
streams = re.findall(rb"stream\r?\n(.*?)endstream", data, re.S)

buf = []
buf.append("pdf bytes %d, streams %d" % (len(data), len(streams)))

# 收集 PDF 里定义的字体对象 -> 名字
fobj = re.findall(rb"/BaseFont\s*/([^\s/\]]+)", data)
buf.append("BaseFonts: %s" % sorted({f.decode("latin-1") for f in fobj}))

for i, s in enumerate(streams):
    try:
        d = zlib.decompress(s)
    except Exception:
        continue
    if b"TJ" not in d and b"Tj" not in d:
        continue
    t = d.decode("latin-1")
    buf.append("=== stream %d (%d bytes) ===" % (i, len(d)))
    buf.append("Tf ops: %d, Ts ops: %d" % (len(re.findall(r"\bTf\b", t)),
                                           len(re.findall(r"\bTs\b", t))))
    buf.append("font/size tokens: %s" % sorted(set(re.findall(r"/(F\d+)\s+([0-9.]+)\s+Tf", t))))
    buf.append("rise tokens: %s" % sorted(set(re.findall(r"([0-9.]+)\s+Ts", t))))
    buf.append(t[:1500])

io.open(out, "w", encoding="utf-8").write("\n".join(buf))
print("written", out)
