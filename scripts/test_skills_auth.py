"""Run with python -m unittest scripts.test_skills_auth from the repo root."""

import base64
import json
import os
import time
import unittest
from unittest.mock import patch

from api import skills
from api.admin import skills as admin
from lib.skills_auth import owner_session_expiry


ORIGIN = 'https://app.example'
ENV = dict(DAILY_DIGEST_AUTH_MODE='google', DAILY_DIGEST_APP_ORIGIN=ORIGIN,
           DAILY_DIGEST_OWNER_AUTH_ID='owner', DAILY_DIGEST_OWNER_EMAIL='owner@example.com',
           SUPABASE_URL='https://auth.example', SUPABASE_ANON_KEY='key')


def headers(**overrides):
    claims = dict(iss='https://auth.example/auth/v1', sub='owner', aud='authenticated',
                  exp=int(time.time()) + 300, amr=[{'method': 'oauth'}])
    claims.update(overrides)
    body = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip('=')
    return {'Cookie': f'__Host-digest_session=header.{body}.signature', 'Origin': ORIGIN}


@patch.dict(os.environ, ENV, clear=True)
class RegistryAccess(unittest.TestCase):
    def request(self, path, method='GET', auth=None):
        handler = skills.handler if method == 'GET' else admin.handler
        req = object.__new__(handler)
        req.path = path
        req.headers = auth or {'Authorization': 'Bearer legacy'}
        with patch.object(req, 'send_json') as send:
            getattr(req, 'do_' + method)()
            return send.call_args.args

    def test_private_endpoints(self):
        for path in ['', '/stats', '/matches', '/suggestions', '/sources',
                     '/item/dependencies', '/item/dependents']:
            self.assertEqual(self.request('/api/skills' + path)[1], 401)
        for path in ['sync', 'adopt']:
            self.assertEqual(self.request('/api/admin/skills/' + path, 'POST')[1], 401)
        self.assertEqual(self.request('/api/admin/skills/matches/id', 'PUT')[1], 401)
        self.assertEqual(self.request('/api/skills/session')[0], {'expiresAt': None})

    @patch.object(skills, 'get_skill_summary', return_value={'departments': 3})
    def test_public_summary(self, summary):
        self.assertEqual(self.request('/api/skills/summary')[0], summary.return_value)

    @patch('lib.skills_auth.requests.get')
    def test_google_owner_only(self, get):
        user = dict(id='owner', email='owner@example.com', email_confirmed_at='today',
                    identities=[dict(provider='google', identity_data=dict(
                        email='owner@example.com', email_verified=True))])
        get.return_value.status_code = 200
        get.return_value.json.return_value = user
        self.assertTrue(owner_session_expiry(headers(), write=True))
        with patch.object(skills, 'get_all_skills', return_value=[]):
            self.assertEqual(self.request('/api/skills', auth=headers())[0]['skills'], [])
        self.assertIsNone(owner_session_expiry(dict(headers(), Origin='https://other.example'), write=True))
        for invalid in [headers(exp=1), headers(amr=[]), headers(sub='other'), headers(iss='other')]:
            self.assertIsNone(owner_session_expiry(invalid))
        user['id'] = 'other'
        self.assertIsNone(owner_session_expiry(headers()))
        user['id'] = 'owner'
        get.return_value.status_code = 401
        self.assertIsNone(owner_session_expiry(headers()))
