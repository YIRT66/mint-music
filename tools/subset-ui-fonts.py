"""用 Google Fonts 原始可变字体生成离线界面字库，需要 fonttools 和 brotli。"""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
import sys

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "output" / "typography"
target = root / "src" / "fonts"
target.mkdir(exist_ok=True)
ui = set()
for path in (root / "src").rglob("*"):
    if path.suffix in {".js", ".jsx", ".mjs", ".ts", ".tsx"}:
        ui.update(ord(ch) for ch in path.read_text(encoding="utf-8") if ord(ch) >= 0x2E80)

def export(name, split, codes):
    font = TTFont(source / (name + ".ttf"), recalcTimestamp=False)
    options = subset.Options()
    options.layout_features += ["tnum","case","zero","ss01"]
    options.hinting = True
    options.name_IDs += [13,14]
    options.notdef_outline = True
    options.recalc_timestamp = False
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=codes & set(font.getBestCmap()))
    sub.subset(font)
    font.flavor = "woff2"
    path = target / (split+".woff2")
    font.save(path)
    print(path.name, len(font.getBestCmap()), path.stat().st_size,flush=True)

latin = set(range(0x250)) | set(range(0x1E00,0x2000)) | set(range(0x2000,0x2070)) | set(range(0x20A0,0x20D0)) | {0x2212,0x2122,0x2190,0x2192,0x221E,0x2026}
# 第一包只包含界面常用字符、标点与一级汉字。曲库出现其它文字时再按需补齐。
common = set(range(0x3000,0x3040)) | set(range(0xFF01,0xFF65)) | ui
for row in range(0xB0,0xD8):
    for col in range(0xA1,0xFF):
        common.update(map(ord, bytes([row,col]).decode("gb2312","ignore")))
cjk = set(TTFont(source/"notosanssc.ttf").getBestCmap()) - latin
export("inter","inter-latin",latin)
export("notosanssc","noto-ui",common & cjk)
export("notosanssc","noto-library",cjk - common)
