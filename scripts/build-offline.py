"""Build the standalone editor from the hosted source files."""

import hashlib
import json
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
source = root / "src"
html = (source / "index.html").read_text(encoding="utf-8")


# A saved copy needs an absolute link to get a newer build.
html = html.replace(
    'href="../KaTeX%20Editor.html" download="KaTeX Editor.html">Download offline editor',
    'href="https://stephengzy123.github.io/katex-browser-editor/download.html" '
    'target="_blank" rel="noopener">Get the latest offline editor',
)


def inline_asset(match):
    stylesheet, script = match.groups()
    tag = "style" if stylesheet else "script"
    content = (source / (stylesheet or script)).read_text(encoding="utf-8")
    return f"<{tag}>{content}</{tag}>"


standalone = re.sub(
    r'<link rel="stylesheet" href="([^"]+)">|<script src="([^"]+)"></script>',
    inline_asset,
    html,
)
checker = (source / "offline-update.js").read_text(encoding="utf-8")
standalone = standalone.replace(
    "</h1>",
    '</h1><p id="editor-update" role="status" hidden>'
    '<span id="update-message">A new editor version is available.</span> '
    '<button id="update-now">Update now</button> '
    '<button id="download-update">Download copy</button> '
    '<button id="update-later">Later</button></p>',
    1,
).replace(
    "</body>",
    f'<script data-build="BUILD_VERSION" data-digest="BUILD_DIGEST">{checker}</script></body>',
    1,
)

# Increment only when the bundled editor changes.
manifest = root / "version.json"
previous = json.loads(manifest.read_text()) if manifest.exists() else {}
digest = hashlib.sha256(standalone.encode()).hexdigest()
version = previous.get("version", 0)
if previous.get("digest") != digest:
    version += 1
    manifest.write_text(json.dumps({"version": version, "digest": digest}) + "\n")
standalone = standalone.replace('data-build="BUILD_VERSION" data-digest="BUILD_DIGEST"', f'data-build="{version}" data-digest="{digest}"', 1)
(root / "KaTeX Editor.html").write_text(standalone, encoding="utf-8")
