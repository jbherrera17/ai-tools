"""Verify the shared Google owner cookie for the Python registry handlers."""

import base64
import json
import os
import time
from urllib.parse import unquote

import requests


def owner_session_expiry(headers, *, write=False):
    """Mirror api/lib/digest/auth.ts. Only trust claims after Supabase verifies the token."""
    origin = os.getenv('DAILY_DIGEST_APP_ORIGIN', '')
    url = os.getenv('SUPABASE_URL', '').rstrip('/')
    key = os.getenv('SUPABASE_PUBLISHABLE_KEY') or os.getenv('SUPABASE_ANON_KEY')
    owner = os.getenv('DAILY_DIGEST_OWNER_AUTH_ID')
    email = os.getenv('DAILY_DIGEST_OWNER_EMAIL', '').strip().lower()
    if (os.getenv('DAILY_DIGEST_AUTH_MODE') != 'google' or not owner or not email or not key
            or not origin.startswith('https://') or not url.startswith('https://')
            or (write and headers.get('Origin') != origin)):
        return None

    cookies = [part.strip().partition('=')[2] for part in headers.get('Cookie', '').split(';')
               if part.strip().startswith('__Host-digest_session=')]
    if len(cookies) != 1:
        return None
    token = unquote(cookies[0])
    if len(token) > 3800 or token.count('.') != 2 or not token.isprintable():
        return None
    try:
        response = requests.get(url + '/auth/v1/user', timeout=8, allow_redirects=False,
                                headers={'apikey': key, 'Authorization': 'Bearer ' + token})
        if response.status_code != 200:
            return None
        user = response.json()
        if (user.get('id') != owner or not user.get('email_confirmed_at')
                or user.get('email', '').lower() != email):
            return None
        for identity in user.get('identities', []):
            data = identity.get('identity_data') or {}
            if (identity.get('provider') == 'google' and data.get('email_verified') is True
                    and data.get('email', '').lower() == email):
                break
        else:
            return None
        claims = json.loads(base64.urlsafe_b64decode(token.split('.')[1] + '==='))
        expiry = claims.get('exp')
        if (claims.get('iss') == url + '/auth/v1' and claims.get('sub') == owner
                and claims.get('aud') == 'authenticated' and isinstance(expiry, int)
                and expiry > time.time() and any(a.get('method') == 'oauth' for a in claims.get('amr', []))):
            return expiry
    except (requests.RequestException, ValueError, TypeError, AttributeError):
        return None
    return None
