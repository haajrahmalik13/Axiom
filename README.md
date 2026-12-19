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

Pages:

- **Today** groups your seven-day picker, schedule and progress together. Tap a circle to mark something done. Choose **Show free time** on a day with timed events to plan around them. Below the schedule, you'll see up to three upcoming items or recent messages. The school map shortcut opens the next recognized event location for the selected day. With no scheduled items in the next seven days, a first-day guide offers directions to four school landmarks.
- **School map** opens with the main entrance selected. Pick another starting point or destination by name, room number or by tapping the plan. You can also type a room number into the main search or choose Directions on an item with a recognized location.
- **Inbox** groups messages by day. Filter by source or switch between Active, History (done and dismissed) and Filtered. Common email subjects are simplified locally for scanning. Search using either version and open a message to read its original subject and full synced text. Use **J** and **K** to move between messages.
- **Calendar** shows your assignments, events and deadlines.
- **Opportunities** includes Discover, From messages and Saved. Discover is a curated directory of 22 official links checked on December 18, 2026, covering York Region, the GTA, Ontario and Canada. Filter by area and category, search by interest or sort by published deadlines. Check each provider for current openings, fees and eligibility. This directory has no live vacancy feed. Update entries and dates in `frontend/src/lib/discover.ts`.
- **Saved** bookmarks are kept in this browser per account. Once you bookmark a listing, choose **Similar to saved** in Discover to rank other listings by category and area. This uses only your bookmarks. **From messages** keeps the opportunities detected in your inbox and school posts.
- **Classes & clubs** groups Classroom courses, teams, clubs and school news. Select a group in the sidebar to expand or collapse it. The existing `/spaces` links still work.
- **Focus**: a study timer (15/3, 25/5, 50/10 or **Custom**: 5–180 minutes of focus and 1–60 of break) that can start on any item, with your focus minutes and day streak. Play brown noise, pink noise or rain, made in the browser, or **add your own music**: audio files are kept in this browser's IndexedDB (`frontend/src/lib/music.ts`), never uploaded, up to 30 tracks of 60 MB each, played in order on repeat. Delete my data clears them too.
- **Marks**: on each class page, your marks as teachers return them in Classroom, your average (points earned over points available), and work that's handed in, late or missing. Axiom reads only your own submissions, read-only, and updates them on every sync. A new mark also shows up as a win in that week's recap. If your school blocks this, assignments still sync without marks.
- **Recap**: your week, Monday to Sunday: what you finished, focus time per day, deadlines met or missed, your focus streak and best streak, the most active classes and clubs, and a look at next week. Wins are only shown when they're true. Axiom notes the day you mark something done; items finished before that was added aren't counted.

Offers ("shifts available, let me know if you're interested", "I need a sub for my shift") are listed under Opportunities, not put on your timeline or calendar: they're options, not plans. Email dates and times are read only from the new message, never from the quoted thread underneath. Dates are understood month-first or day-first ("December 28", "Monday, 28 Dec").

Announcement slides acted out as a skit ("A: So, Ziggy from Mars…") are read for the real event inside: Axiom keeps the sentence with a date, place or link and drops the jokes. A skit with no event in it is filtered like junk mail.
- **Updates**: when two messages give different details for the same thing (a deadline extended by email, say), Axiom shows both and you choose. Nothing changes until you do, and every change can be undone.

Today flags events on the same day whose explicit start and end times overlap.

The look is dark and soft: Obsidian and Midnight surfaces, rounded cards, Plus Jakarta Sans, and an Iris accent. Amber marks deadlines, Jade light days and Rose heavy days. Motion is gentle and turns off when the system asks for reduced motion.

### Try the indoor map

Sign in, open [School map](http://localhost:5173/map) or press `9`, and search for `213` in **To**. Compare the stairs by 104 and 110A. Select a step to focus the plan on that part of the route. The stair step switches floors. Swap the endpoints to see the way back. On a phone, the Map tab opens the plan and More contains search and the other tools.

The map opens in 3D. Drag horizontally at 100% zoom or use the rotation buttons. Pinch, scroll the mouse wheel or use the buttons to zoom up to 5×. Drag to pan while zoomed. Shift-drag rotates the model while zoomed. Select **2D** for a flat plan. Both views share the floor, route, selected step and destinations. The room heights and wall shapes are illustrative. The 3D model uses an orthographic projection in `frontend/src/lib/projection.ts` to place the rooms, route and labels in the same coordinate system.

The two floor plans in `frontend/src/lib/school.ts` are a draft transcription of the supplied photos. The displayed corridors also define the graph in `frontend/src/lib/directions.ts`. The browser computes the shortest path in drawing units and looks for a second path, using a different stairwell on trips between floors. Walks on the same floor stay on that floor. Search and routing run locally and work without enabling location.

Before a student pilot, walk the routes with school staff to confirm doors, room numbers, restricted areas and the six assumed stair connections. The photos give no reliable scale, walking times, accessible routes or connections to portables. Follow posted signs and staff directions. The map is included in the frontend bundle, so confirm permission to distribute the plan before hosting it publicly.

Run `npm test` in `frontend` to check map connectivity, floor transitions, alternate routes and room lookup. These tests verify the drawing and routing logic only.

### Optional device location

Choose **Use my location** on the map and allow browser access on HTTPS or localhost. Live readings, reported accuracy and calibration stay on the device. They are never sent to the server or written to browser storage. **Stop location**, leaving the map and hiding the page stop the watch. Manual alignment lasts until cleared or until the map unmounts.

The photos contain no geographic reference. To align them, mark the main entrance while standing there, then move to the west entrance and mark it. Alternatively configure `VITE_SCHOOL_ENTRANCES` in `frontend/.env.local` as four comma-separated decimal degrees in the order `mainLatitude,mainLongitude,westLatitude,westLongitude`, using surveyed public entrance coordinates. Restart Vite after changing this value. Vite exposes these coordinates in the client bundle.

This is an approximate alignment of a schematic. The blue ring represents device-reported horizontal accuracy and cannot account for errors in the drawing or reference points. Readings older than 30 seconds, outside the drawing or reporting accuracy worse than 25 metres do not produce a pin. Select the floor and route start yourself. The browser cannot reliably identify a classroom, stairwell or storey. Validate on site before a pilot.

## Connect Google (one-time setup)

Axiom reads Classroom and Gmail through Google's APIs, which needs a Google
Cloud project of your own. Access is read-only: Axiom never changes anything.

1. Go to https://console.cloud.google.com and create a project (e.g. "Axiom").
2. **APIs & Services → Library**: enable **Google Classroom API**, **Gmail API** and
   **Google Calendar API**.
3. **APIs & Services → OAuth consent screen** (Google Auth Platform):
   - User type: **External**. Fill in app name and your email.
   - Under **Audience → Test users**, add the Google account of every student who
     will use Axiom (up to 100). Anyone not on the list is turned away by Google.
   - Leave the app in **Testing**. No verification is needed for test users.
4. **Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized redirect URI: `http://localhost:8000/auth/google/callback`
5. Download the client JSON and save it as `credentials.json` in the project
   root (next to this README). It is gitignored. Never commit it.

Then open http://localhost:5173 and choose **Continue with Google**.

### Google Calendar

The Calendar page shows the student's own Google Calendar beside school
deadlines and their own plans, read-only (`calendar.calendarlist.readonly` and
`calendar.events.readonly`). `GET /google-calendar?start=&end=&offset=` reads the
six weeks on screen live from Google (`backend/google_calendar.py`). Nothing is
stored. Cancelled and declined events are left out, and so are Classroom's
per-class calendars, whose due dates Axiom already has. Chips above the month
switch each calendar on or off (kept in the browser).

Students who signed in before Calendar was added see **Connect Google Calendar**;
signing in again asks only for the new permission. Each stored token keeps the
scopes Google actually granted, so a refresh never asks for one the student
unticked, which would otherwise sign them out of everything. If the API isn't
enabled in the Google Cloud project, the page says so.

Add something on a day with **+** in its corner, by double-clicking it, or with
**Add to this day**.

### Several students

Each student signs in with their own Google account and sees only their own
items, statuses and Updates decisions. How it works:

- Google's signed ID token says who signed in; that account id owns every row
  (`user_id` on `announcements` and `reconciliation_decisions`).
- The browser keeps a random session cookie (http-only, 30 days). The database
  stores only its SHA-256 hash.
- Each student's Google token is encrypted (Fernet) with a key from
  `AXIOM_SECRET_KEY` or `database/secret.key` (created on first run, gitignored).
- **Sign out** is in the account dialog (your name at the bottom of the sidebar),
  under More on a phone, and in search (⌘K).

Data saved before sign-in existed is unclaimed until the Google account that
`token.json` belongs to signs in; then it moves to that account and `token.json`
is deleted.

### Notes

- **School accounts:** many school districts block third-party apps from
  Classroom or Gmail. If sign-in says the app is blocked, your school admin has
  restricted it. A personal account that joined the classes still works.
- In Testing mode Google expires the sign-in after 7 days; sign in again when
  Sync says Google access expired.
- Gmail import takes the last 30 days, skipping Promotions and Social. Change it
  with the `AXIOM_GMAIL_QUERY` environment variable (Gmail search syntax).

### Running a small pilot

Before inviting other students:

1. **Invite list.** Set `AXIOM_ALLOWED_EMAILS` for the backend, comma-separated
   (`ana@gmail.com,ben@gmail.com`, or `@example.org` for a whole domain). Anyone
   else is turned away after Google sign-in, nothing of theirs is kept, and the
   access Google just granted is revoked. Taking someone off the list ends their
   sessions on their next request. Unset means anyone may sign in, which is only
   for your own computer. Also add each tester under **Audience → Test users** in
   Google Cloud: Google's list and this one must both include them.
2. **Privacy page.** `/privacy` says what Axiom reads, keeps and how to delete it.
   It's readable signed out, and Google's consent screen asks for its address.
   Keep it true: when the code starts reading or keeping something new, update
   `frontend/src/views/Privacy.tsx`. It promises that whoever runs Axiom doesn't
   read students' messages, so don't browse the database.
3. **Delete my data.** In the account dialog (your name at the bottom of the
   sidebar, or More → Account & privacy on a phone). `DELETE /account` erases the
   student's items, tasks, statuses, focus sessions, Updates decisions and
   sign-ins, then revokes Axiom's Google access. Data goes first, so if Google
   can't be reached the data is still gone.
4. **Contact and feedback** (frontend, in `frontend/.env.local`):
   `VITE_CONTACT_EMAIL` adds a Questions section to the privacy page, and
   `VITE_FEEDBACK_URL` (a form link or `mailto:`) adds **Send feedback** to the
   account dialog. Without them, neither appears.

In Testing mode Google ends each tester's sign-in after 7 days. Axiom then shows
**Reconnect** in the sidebar, and their data stays.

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
| `GET /auth/status` | Who is signed in, and whether their Google access still works |
| `POST /auth/signout` | End this browser's session |
| `POST /sync` | Import and analyze new Classroom and Gmail items |
| `POST /reanalyze?everything=` | Run AI analysis on stored items |
| `GET /announcements?priority=&source=&include_noise=` | Analyzed items, most urgent first |
| `GET/DELETE /announcements/{id}` | Read or delete one item |
| `PATCH /announcements/{id}/priority` | Override priority |
