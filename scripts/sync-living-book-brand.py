"""Generate deployable brand assets from the canonical manifest; never edit brand content here."""
import argparse
import json
import re
import shutil
import subprocess
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
config = json.loads((ROOT / "brand-sources.json").read_text())
parser = argparse.ArgumentParser()
parser.add_argument("brand_checkout", type=Path)
args = parser.parse_args()
source = args.brand_checkout.resolve()
revision = subprocess.check_output(["git", "-C", str(source), "rev-parse", "HEAD"], text=True).strip()
if revision != config["revision"]:
    raise SystemExit("Brand checkout must match brand-sources.json revision; review before updating the pointer.")
brand = json.loads((source / config["manifest"]).read_text())["brands"][config["brand"]]
tokens = json.loads((source / brand["tokens"]).read_text())
output = ROOT / "public" / "living-book-assets"
output.mkdir(exist_ok=True)
shutil.copy2(source / brand["logo_transparent"], output / "synergi-logo.png")
font_root = source / brand["tokens"]
font_root = font_root.parent / tokens["typography"]["body"]["files"]
for name in ["Poppins-Regular.ttf", "Poppins-SemiBold.ttf", "OFL.txt"]:
    shutil.copy2(font_root / name, output / ("Poppins-OFL.txt" if name == "OFL.txt" else name))
# Prompt replaced Roboto for headings in the current canonical tokens.
for filename in ["Prompt-Regular.ttf", "Prompt-Bold.ttf", "OFL.txt"]:
    target = output / ("Prompt-OFL.txt" if filename == "OFL.txt" else filename)
    if not target.exists():
        url = "https://raw.githubusercontent.com/google/fonts/main/ofl/prompt/" + filename
        with urllib.request.urlopen(url, timeout=30) as response:
            target.write_bytes(response.read())
roboto = font_root.parent / "Roboto"
shutil.copy2(roboto / "Roboto-VariableFont_wdth,wght.ttf", output / "Roboto-Variable.ttf")
shutil.copy2(roboto / "OFL.txt", output / "Roboto-OFL.txt")
# Normalize only license line endings/whitespace for portable source control.
for license_file in output.glob("*-OFL.txt"):
    license_file.write_text("\n".join(line.rstrip() for line in license_file.read_text().splitlines()) + "\n")
lines = [f"/* Generated from {config['repository']} @ {revision}; do not hand-edit. */", ":root {"]
for group in ["brand", "dark", "light", "tint", "neutral"]:
    for key, value in tokens["color"][group].items():
        lines.append(f"  --color-synergi-{key}: {value['hex'] if isinstance(value, dict) else value};")
document = (source / brand["document_template"]).read_text()
for name, pattern in [("print-blue", r"deep blue[^\n]*?(#[0-9A-Fa-f]{6})"), ("print-coral", r"coral-deep[^\n]*?(#[0-9A-Fa-f]{6})")]:
    match = re.search(pattern, document)
    if not match:
        raise SystemExit("Document-template color could not be resolved: " + name)
    lines.append(f"  --color-synergi-{name}: {match.group(1)};")
lines.append("}")
(ROOT / "public/styles/living-book-brand.css").write_text("\n".join(lines) + "\n")
(output / "provenance.json").write_text(json.dumps(config, indent=2) + "\n")
print("Generated Synergi runtime assets from", revision)
