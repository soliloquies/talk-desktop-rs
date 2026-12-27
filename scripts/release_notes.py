"""Select exactly one release section from the cumulative Markdown changelog."""
import re
import sys
from pathlib import Path

HEADER = re.compile(r"^##[ \t]+v(\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?)(?=[ \t]|$)", re.M)

def extract(changelog: str, version: str) -> str:
    if not re.fullmatch(r"\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?", version):
        raise ValueError("Invalid release version")
    headings = list(HEADER.finditer(changelog))
    matches = [i for i, h in enumerate(headings) if h.group(1) == version]
    if len(matches) != 1:
        raise ValueError(f"Expected exactly one changelog section for v{version}")
    i = matches[0]
    end = headings[i + 1].start() if i + 1 < len(headings) else len(changelog)
    section = changelog[headings[i].start():end].strip()
    if "\n" not in section:
        raise ValueError(f"Empty changelog section for v{version}")
    return section + "\n"

if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit("Usage: release_notes.py VERSION CHANGELOG OUTPUT")
    version, source, output = sys.argv[1:]
    Path(output).write_text(extract(Path(source).read_text(encoding="utf-8"), version), encoding="utf-8")

