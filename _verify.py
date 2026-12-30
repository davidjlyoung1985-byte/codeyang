# -*- coding: utf-8 -*-
"""验证生成的 PDF：不再出现 Helvetica，页数正常，且 <b> 走 Hei。"""
import io, os, re, zlib

pdf = os.path.join(os.environ["USERPROFILE"], "Desktop", "狭义相对论推导过程.pdf")
data = open(pdf, "rb").read()
out = []

out.append("pdf bytes: %d" % len(data))
bases = sorted({f.decode("latin-1") for f in re.findall(rb"/BaseFont\s*/([^\s/\]]+)", data)})
out.append("BaseFonts: %s" % bases)
out.append("contains Helvetica: %s" % any("Helvetica" in b for b in bases))

n_pages = data.count(b"/Type /Page") - data.count(b"/Type /Pages")
out.append("pages: %d" % n_pages)

# 文本片段里的字体名统计（页面内容流未压缩，直接找 /F1 xx Tf）
fonts_used = {}
for m in re.finditer(rb"/(F\d+)\s+([0-9.]+)\s+Tf", data):
    fonts_used.setdefault(m.group(1).decode(), set()).add(m.group(2).decode())
out.append("font resources used in content: %s" % {k: sorted(v) for k, v in fonts_used.items()})

# 检查是否还有 <b> 遗留到渲染文本中
raw_ok = b"<b>" not in data
out.append("raw '<b>' markup leaked: %s" % (not raw_ok))

io.open(r"C:\Users\Ehua\codeyang\_verify.txt", "w", encoding="utf-8").write("\n".join(out))
print("written _verify.txt")
