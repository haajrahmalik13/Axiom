# Axiom

All your school announcements, assignments and opportunities from Google
Classroom and Gmail, in one place, sorted by what matters.

## Run it

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn backend.main:app --reload
```

The API runs at http://localhost:8000 (interactive docs at `/docs`).

Run the tests with `pytest`.

## Connect Google (one-time setup)

Axiom reads Classroom and Gmail through Google's APIs, which needs a Google
Cloud project of your own. Access is read-only: Axiom never changes anything.

1. Go to https://console.cloud.google.com and create a project (e.g. "Axiom").
2. **APIs & Services → Library**: enable **Google Classroom API** and **Gmail API**.
3. **APIs & Services → OAuth consent screen** (Google Auth Platform):
   - User type: **External**. Fill in app name and your email.
   - Under **Audience → Test users**, add the Google account(s) you will sign in with.
   - Leave the app in **Testing**. No verification is needed for test users.
4. **Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized redirect URI: `http://localhost:8000/auth/google/callback`
5. Download the client JSON and save it as `credentials.json` in the project
   root (next to this README). It is gitignored. Never commit it.

Then, with the server running:

1. Open http://localhost:8000/auth/google/login and approve access.
2. Import everything:
   ```bash
   curl -X POST http://localhost:8000/sync
   ```
3. See the results at http://localhost:8000/announcements.

Your sign-in is stored in `token.json` (gitignored). `POST /auth/google/disconnect`
removes it.

### Notes

- **School accounts:** many school districts block third-party apps from
  Classroom or Gmail. If sign-in says the app is blocked, your school admin has
  restricted it. A personal account that joined the classes still works.
- In Testing mode Google expires the sign-in after 7 days; sign in again when
  `/sync` returns 401.
- Gmail import takes the last 30 days, skipping Promotions and Social. Change it
  with the `AXIOM_GMAIL_QUERY` environment variable (Gmail search syntax).

## API

| Endpoint | What it does |
|---|---|
| `GET /auth/google/login` | Start Google sign-in |
| `GET /auth/status` | Whether Google is connected |
| `POST /sync` | Import new Classroom and Gmail items |
| `GET /announcements?priority=&source=` | List analyzed items |
| `GET/DELETE /announcements/{id}` | Read or delete one item |
| `PATCH /announcements/{id}/priority` | Override priority |
