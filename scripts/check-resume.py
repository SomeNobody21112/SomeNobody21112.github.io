"""Check that the public PDF preserves the one-page résumé source."""

from difflib import unified_diff
from html.parser import HTMLParser
from pathlib import Path
import re
from subprocess import check_output


class ResumeSource(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_body = False
        self.text = []
        self.links = set()

    def handle_starttag(self, tag, attrs):
        if tag == "body":
            self.in_body = True
        if self.in_body and tag == "a":
            self.links.add(dict(attrs)["href"])

    def handle_endtag(self, tag):
        if tag == "body":
            self.in_body = False

    def handle_data(self, data):
        if self.in_body:
            self.text.append(data)


def words(text):
    return re.findall(r"\w+", text)


def main():
    assets = Path(__file__).resolve().parents[1] / "assets"
    pdf = assets / "resume.pdf"
    source = ResumeSource()
    source.feed((assets / "resume.html").read_text(encoding="utf-8"))

    metadata = check_output(["pdfinfo", str(pdf)], text=True)
    if not re.search(r"^Pages:\s+1$", metadata, re.MULTILINE):
        raise SystemExit("The résumé PDF must fit on one page.")
    if not re.search(r"^Tagged:\s+yes$", metadata, re.MULTILINE):
        raise SystemExit("The résumé PDF must be tagged.")

    expected = words("".join(source.text))
    extracted = words(check_output(["pdftotext", str(pdf), "-"], text=True))
    if expected != extracted:
        review = unified_diff(expected, extracted, fromfile="HTML", tofile="PDF")
        raise SystemExit("The PDF text differs from the HTML source.\n" + "\n".join(review))

    annotations = check_output(["pdfinfo", "-url", str(pdf)], text=True)
    links = {line.split(maxsplit=2)[2] for line in annotations.splitlines()[1:]}
    if source.links != links:
        raise SystemExit(f"PDF links differ from the HTML source: {source.links ^ links}")

    print(f"Résumé passed: one tagged page, complete text in order, {len(links)} clickable links.")


if __name__ == "__main__":
    main()
