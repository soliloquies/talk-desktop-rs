"""Generate the HTTPS-mirror updater manifest only from signed CI artifacts."""
import json, sys
from pathlib import Path
from urllib.parse import urlparse, quote
version, base, release = sys.argv[1:]
root = Path(release)
parsed = urlparse(base)
if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.query or parsed.fragment:
    raise SystemExit("Update base must be HTTPS and contain no credentials/query")
def asset(pattern):
    files = list(root.glob(pattern))
    if len(files) != 1:
        raise SystemExit(f"Expected exactly one {pattern}: {files}")
    p = files[0]
    sig = Path(str(p) + ".sig").read_text().strip()
    if not sig:
        raise SystemExit("Missing signature")
    return {"signature": sig, "url": base.rstrip("/") + "/v" + version + "/" + quote(p.name)}
mac, nsis, msi = asset("*.app.tar.gz"), asset("*.exe"), asset("*.msi")
(root / "latest.json").write_text(json.dumps({"version": version, "notes": "Talk Desktop RS signed update", "platforms": {
    "darwin-aarch64": mac, "darwin-aarch64-app": mac,
    "windows-x86_64": nsis, "windows-x86_64-nsis": nsis, "windows-x86_64-msi": msi
}}, indent=2))
