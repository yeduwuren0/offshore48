"""Subset Noto Serif SC (variable, OFL) to the CJK characters the app uses.
Usage: python -B subset_cjk.py chars.txt out.woff2 [wght]"""
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset
chars, out = open(sys.argv[1], encoding="utf-8").read(), sys.argv[2]
wght = float(sys.argv[3]) if len(sys.argv) > 3 else 600
font = TTFont(sys.argv[4] if len(sys.argv) > 4 else r"C:\Windows\Fonts\NotoSerifSC-VF.ttf")
font = instancer.instantiateVariableFont(font, {"wght": wght})
opts = subset.Options()
opts.flavor = "woff2"
opts.layout_features = ["kern", "palt", "vert"]
opts.name_IDs = ["*"]
opts.notdef_outline = True
sub = subset.Subsetter(opts)
sub.populate(text=chars)
sub.subset(font)
font.flavor = "woff2"
font.save(out)
print("subset", len(set(chars)), "chars ->", out)
