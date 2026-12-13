"""Validate the local demo, its relative links and the embedded movie before packaging."""
from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[2]
folder = root / "finals"
bundle = root / "离岸48小时-决赛预览包.zip"
files = sorted(p for p in folder.rglob("*") if p.is_file() and not p.name.startswith((".", "~")))
allowed = {".html", ".pptx", ".png", ".pdf", ".md", ".txt", ".mp4", ".docx"}


def check_link(page, link):
    if not link or link.startswith(("https:", "http:", "mailto:", "data:", "blob:", "#")):
        return
    path = unquote(urlsplit(link).path)
    if not path:
        return
    target = (page.parent / path).resolve()
    if target not in files:
        raise ValueError(f"Missing local link in {page.name}: {link[:140]}")


class Links(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in ("href", "src"):
                check_link(self.page, value)


def package():
    checker = root / "ops/tools/check_doc_consistency.py"
    if checker.is_file() and (root / "app/dist/build-stats.json").is_file():
        subprocess.run([sys.executable, "-B", "-X", "utf8", str(checker)], check=True)
    for p in files:
        if p.suffix.lower() not in allowed or not p.resolve().is_relative_to(folder):
            raise ValueError(f"Unexpected file {p}, keep participant records separate")
        if p.suffix == ".html":
            parser = Links()
            parser.page = p
            parser.feed(p.read_text(encoding="utf-8-sig"))
            parser.close()
        elif p.suffix == ".md":
            for href in re.findall(r"\]\(([^)]+)\)", p.read_text(encoding="utf-8-sig")):
                check_link(p, href)
    with ZipFile(folder / "离岸48小时.pptx") as ppt:
        slides = [n for n in ppt.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)]
        assert len(slides) == 9 and all(b"<p:timing" in ppt.read(n) for n in slides)
        assert ppt.read("ppt/media/media2.mp4") == (folder / "01_视频与投屏/Offshore48.mp4").read_bytes()
        assert ppt.read("ppt/media/image10.png") == (folder / "03_图册与船票/航海明信片.png").read_bytes()
    with TemporaryDirectory(dir=root) as tmp:
        out = Path(tmp) / bundle.name
        entries = {"离岸48小时/" + p.relative_to(folder).as_posix(): p for p in files}
        with ZipFile(out, "w", ZIP_DEFLATED, compresslevel=4) as z:
            for name, p in entries.items():
                z.write(p, name)
        with ZipFile(out) as z:
            assert z.testzip() is None
            for name, p in entries.items():
                assert z.read(name) == p.read_bytes(), f"File changed during packaging: {name}"
        out.replace(bundle)
    print(f"Packaged {len(entries)} files ({bundle.stat().st_size:,} bytes).")


if __name__ == "__main__":
    package()
