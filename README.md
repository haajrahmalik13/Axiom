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

### Student workspace

With the API running, start the web app in a second terminal.

```bash
cd frontend
npm ci
npm run dev
```

Open [the local workspace](http://localhost:5173). Run `npm test` and `npm run build` from `frontend` to check the client.

Today highlights the next item and its source, with two weeks of selectable daily agendas. Calendar has a monthly overview and a weekly agenda. Phones open on the weekly agenda. Atlas compares two, four or six weeks of estimated workload. Select a day to inspect its items and effort calculation. The optional spatial view loads on request.

Today, Calendar and Atlas flag pairs of open events on the same date with intersecting, explicit start and end times. Each warning gives the shared time and opens either original item. The planner currently detects conflicts and estimates relative effort. Generating study blocks from student availability is a later scheduling milestone.

The workspace uses a cream background, forest-green navigation and a lime primary action. Headings and familiar calendar controls follow findings on scanning and student browsing. The landscape is stored locally. [Student usability research](https://www.nngroup.com/articles/college-students-on-the-web/) · [Eye-tracking research](https://www.nngroup.com/articles/layer-cake-pattern-scanning/) · [Photograph by Luca Bravo](https://unsplash.com/photos/brown-house-near-body-of-water-zAjdgNXsMeg)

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

## AI analysis (Claude)

Each new item is read by Claude, which extracts whether it matters (school,
opportunity, personal, or noise), its type, real dates ("tomorrow" resolved),
times, place, organization and to-dos. Axiom's own rules then set the priority
(`score_priority` in `backend/ai_analysis.py`).

Sign in once (a Claude Console account, separate from claude.ai, billed per use):

```bash
brew install anthropics/tap/ant
ant auth login        # or set ANTHROPIC_API_KEY
```

Without credentials Axiom still works, using rule-based analysis only.
`POST /reanalyze` upgrades stored items to AI analysis
(`?everything=true` redoes all of them).

Settings (environment variables): `AXIOM_MODEL` (default `claude-opus-5-5`),
`AXIOM_AI_EFFORT` (default `low`).

## API

| Endpoint | What it does |
|---|---|
| `GET /auth/google/login` | Start Google sign-in |
| `GET /auth/status` | Whether Google is connected |
| `POST /sync` | Import and analyze new Classroom and Gmail items |
| `POST /reanalyze?everything=` | Run AI analysis on stored items |
| `GET /announcements?priority=&source=&include_noise=` | Analyzed items, most urgent first |
| `GET/DELETE /announcements/{id}` | Read or delete one item |
| `PATCH /announcements/{id}/priority` | Override priority |
