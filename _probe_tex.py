import os, shutil, sys

for b in ["pdflatex", "xelatex", "lualatex", "tectonic", "latexmk", "pandoc", "miktex"]:
    print(b, "->", shutil.which(b))

cands = [
    r"C:\texlive",
    r"C:\Program Files\MiKTeX",
    r"C:\Program Files (x86)\MiKTeX",
    os.path.expandvars(r"%LOCALAPPDATA%\Programs\MiKTeX"),
    os.path.expandvars(r"%APPDATA%\MiKTeX"),
    r"C:\Program Files\texlive",
]
for p in cands:
    print(p, os.path.exists(p))
