#!/usr/bin/env python3
"""Export public catalog metadata from a local synergi-skills checkout."""

import argparse
import json
import re
import subprocess
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
REPOSITORY = "https://github.com/jbherrera17/synergi-skills"


def build_catalog(source: Path) -> dict:
    revision = subprocess.check_output(
        ["git", "-C", str(source), "rev-parse", "HEAD"], text=True
    ).strip()
    skills = []
    # The repository contract is one SKILL.md per top-level skill folder.
    # Shared references, frameworks and _archive are not callable skills.
    for path in sorted(source.glob("*/SKILL.md")):
        if path.parent.name.startswith((".", "_")):
            continue
        text = path.read_text(encoding="utf-8")
        match = re.match(r"\A---\s*\n(.*?)\n---\s*(?:\n|$)", text, re.S)
        if not match:
            raise ValueError(f"Missing frontmatter: {path}")
        frontmatter = match.group(1)
        # Some source descriptions contain unquoted ': ' or '#'. Treat
        # single-line descriptions as literal text, as the repo validator does.
        frontmatter = re.sub(
            r"^description: (.+)$",
            lambda m: m[0] if m[1][0] in "\"'|>" else "description: " + json.dumps(m[1]),
            frontmatter, flags=re.M,
        )
        meta = yaml.safe_load(frontmatter)
        slug = path.parent.name
        if meta.get("name") != slug or not meta.get("description"):
            raise ValueError(f"Invalid skill metadata: {path}")
        extra = meta.get("metadata") or {}
        relative = path.relative_to(source).as_posix()
        skills.append({
            "slug": slug,
            "name": meta["name"],
            "description": meta["description"],
            "department": slug.split("-", 1)[0] if "-" in slug else "general",
            "category": "skill",
            "current_version": str(meta.get("version", extra.get("version", ""))),
            "status": extra.get("status", ""),
            "source_type": "synergi-skills",
            "file_path": relative,
            "upstream_url": f"{REPOSITORY}/blob/{revision}/{relative}",
            "keywords": [str(extra[k]) for k in ("framework", "phase", "module") if extra.get(k)],
        })
    if not skills:
        raise ValueError(f"No skills found in {source}")
    return {"repository": REPOSITORY, "revision": revision, "count": len(skills), "skills": skills}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=ROOT.parent / "synergi-skills")
    parser.add_argument("--output", type=Path, default=ROOT / "public/data/synergi-skills.json")
    args = parser.parse_args()
    catalog = build_catalog(args.source.resolve())
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Exported {catalog['count']} skills at {catalog['revision'][:7]} to {args.output}")
