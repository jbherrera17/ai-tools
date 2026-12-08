"""Sync the deployed repository catalog without changing runtime skill content."""

import json
from datetime import datetime, timezone
from pathlib import Path

CATALOG_PATH = Path(__file__).resolve().parents[2] / 'public/data/synergi-skills.json'


def sync_repository_catalog(client, catalog_path=CATALOG_PATH):
    catalog = json.loads(catalog_path.read_text(encoding='utf-8'))
    skills = catalog['skills']
    if not skills or catalog['count'] != len(skills):
        raise ValueError('Invalid repository catalog')
    now = datetime.now(timezone.utc).isoformat()
    # Preserve the existing source key and skill IDs so governance links survive.
    source = client.table('skill_sources').upsert({
        'source_key': 'core-synergi',
        'name': 'Synergi Skills Repository',
        'type': 'core',
        'author_name': 'Synergi AI',
        'license': 'proprietary',
        'repo_url': catalog['repository'],
        'department': 'multi',
        # Stamp completion only after all skills have synced successfully.
    }, on_conflict='source_key').execute().data[0]
    rows = [{
        'skill_id': f"core-synergi/{s['slug']}",
        'slug': s['slug'],
        'name': s['name'],
        'description': s['description'],
        'department': s['department'],
        'category': 'skill',
        'source_id': source['id'],
        'source_type': 'synergi-original',
        'scope': 'domain-generic',
        'file_path': s['file_path'],
        'upstream_url': s['upstream_url'],
        'author_name': 'Synergi AI',
        'license': 'proprietary',
        'keywords': s.get('keywords', []),
        'last_checked_at': now,
    } for s in skills]
    # Intentionally omit content, content_hash, current_version, tier and persona
    # fields: this metadata snapshot cannot promote or replace runtime content.
    synced = 0
    for offset in range(0, len(rows), 50):
        result = client.table('skill_registry').upsert(
            rows[offset:offset + 50], on_conflict='skill_id'
        ).execute()
        synced += len(result.data)
    if synced != len(skills):
        raise RuntimeError('Repository sync incomplete; retry to finish syncing')
    client.table('skill_sources').update({'last_scanned_at': now}).eq('id', source['id']).execute()
    return {'sources_synced': 1, 'skills_synced': synced, 'revision': catalog['revision']}
