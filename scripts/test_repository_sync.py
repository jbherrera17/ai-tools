"""Repository sync must preserve existing runtime and governance fields."""
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'api'))
from lib.repository_sync import sync_repository_catalog


class RepositorySyncTests(unittest.TestCase):
    def client(self, incomplete=False):
        client = MagicMock()
        source, registry = MagicMock(), MagicMock()
        client.table.side_effect = lambda name: source if name == 'skill_sources' else registry
        source.upsert.return_value.execute.return_value.data = [{'id': 'existing-source'}]
        registry.upsert.side_effect = lambda rows, **kw: MagicMock(
            execute=lambda: MagicMock(data=[] if incomplete else rows))
        return client, source, registry

    def test_all_skills_keep_existing_identity_and_preserve_runtime(self):
        client, source, registry = self.client()
        result = sync_repository_catalog(client)
        self.assertEqual(result['skills_synced'], 204)
        rows = [row for call in registry.upsert.call_args_list for row in call.args[0]]
        self.assertEqual(len({row['skill_id'] for row in rows}), 204)
        for row in rows:
            self.assertEqual(row['skill_id'], 'core-synergi/' + row['slug'])
            self.assertEqual(row['source_id'], 'existing-source')
            self.assertTrue(row['upstream_url'].startswith('https://github.com/jbherrera17/synergi-skills/blob/'))
            for field in ['content', 'content_hash', 'current_version', 'tier', 'display_name', 'last_seen_at']:
                self.assertNotIn(field, row)
        source.update.assert_called_once()

    def test_incomplete_sync_does_not_stamp_success(self):
        client, source, _ = self.client(incomplete=True)
        with self.assertRaisesRegex(RuntimeError, 'incomplete'):
            sync_repository_catalog(client)
        source.update.assert_not_called()


if __name__ == '__main__':
    unittest.main()
