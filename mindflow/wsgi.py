"""
WSGI config for MindFlow AI.

Exposes both ``application`` (standard WSGI) and ``app`` (Vercel Python runtime).
"""

import os
from pathlib import Path

from django.core.wsgi import get_wsgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'mindflow.settings')

application = get_wsgi_application()

# Initialize ephemeral /tmp SQLite tables on Vercel cold start if no external DATABASE_URL is configured
if os.getenv('VERCEL') and not os.getenv('DATABASE_URL'):
    tmp_db = Path('/tmp/db.sqlite3')
    if not tmp_db.exists():
        try:
            from django.core.management import call_command

            call_command('migrate', interactive=False, verbosity=0)
        except Exception:
            pass

app = application
