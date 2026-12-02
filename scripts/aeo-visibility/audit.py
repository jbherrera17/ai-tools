#!/usr/bin/env python3
"""Compatibility entry point for the read-only visibility audit CLI."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from api.lib.aeo_core import AUDITOR, audit, main, robot_rules, robots_allows, reviewed_prompts, safe_url

if __name__ == "__main__":
    main()
