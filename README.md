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

The sidebar has three groups: **Home** (Today, Inbox, Calendar), **School**
(Classes & clubs, At Trudeau, School map) and **Study** (Study Hub, Focus,
Recap). **Updates** appears under Home only when two messages disagree. Your
class and club lists start folded. On a phone, the bottom bar shows Today,
Inbox, Calendar and Study, and everything else is under More.

- **Today** groups your seven-day picker, schedule and progress together. Tap a circle to mark something done. Choose **Show free time** on a day with timed events to plan around them. Below the schedule, you'll see up to three upcoming items or recent messages. The school map shortcut opens the next recognized event location for the selected day. With no scheduled items in the next seven days, a first-day guide offers directions to four school landmarks.
- **School map** opens with the main entrance selected. Pick another starting point or destination by name, room number or by tapping the plan. You can also type a room number into the main search or choose Directions on an item with a recognized location.
- **Inbox** groups messages by day. Filter by source or switch between Active, History (done and dismissed) and Filtered. Common email subjects are simplified locally for scanning. Search using either version and open a message to read its original subject and full synced text. Use **J** and **K** to move between messages.
- **Calendar** is the one calendar: your assignments, events and deadlines, the **Trudeau & YRDSB** school calendars (days off in green, exams in red, other school events in blue) and your Google Calendar. Each is a chip at the top that switches it on or off.
- **At Trudeau** (`/horizon`) has four tabs: In school, Beyond school, From your inbox and Saved. In school is described below. Beyond school is a curated directory of 29 official links (7 from TSAC's Externals page) checked on December 18–19, 2026, covering York Region, the GTA, Ontario and Canada. Filter by area and category, search by interest or sort by published deadlines. Check each provider for current openings, fees and eligibility. This directory has no live vacancy feed. Update entries and dates in `frontend/src/lib/discover.ts`.
- **Saved** bookmarks are kept in this browser per account. Once you bookmark a listing, choose **Similar to saved** in Beyond school to rank other listings by category and area. This uses only your bookmarks. **From messages** keeps the opportunities detected in your inbox and school posts.
- **Classes & clubs** groups Classroom courses, teams, clubs and school news. Select a group in the sidebar to expand or collapse it. The existing `/spaces` links still work.
- **Focus**: a study timer (15/3, 25/5, 50/10 or **Custom**: 5–180 minutes of focus and 1–60 of break) that can start on any item, with your focus minutes and day streak. Play brown noise, pink noise or rain, made in the browser, or **add your own music**: audio files are kept in this browser's IndexedDB (`frontend/src/lib/music.ts`), never uploaded, up to 30 tracks of 60 MB each, played in order on repeat. Delete my data clears them too.
- **Marks**: on each class page, your marks as teachers return them in Classroom, your average (points earned over points available), and work that's handed in, late or missing. Axiom reads only your own submissions, read-only, and updates them on every sync. A new mark also shows up as a win in that week's recap. If your school blocks this, assignments still sync without marks.
- **Recap**: your week, Monday to Sunday: what you finished, focus time per day, deadlines met or missed, your focus streak and best streak, the most active classes and clubs, and a look at next week. Wins are only shown when they're true. Axiom notes the day you mark something done; items finished before that was added aren't counted.

Offers ("shifts available, let me know if you're interested", "I need a sub for my shift") are listed under At Trudeau → From your inbox, not put on your timeline or calendar: they're options, not plans. Email dates and times are read only from the new message, never from the quoted thread underneath. Dates are understood month-first or day-first ("December 28", "Monday, 28 Dec").

Announcement slides acted out as a skit ("A: So, Ziggy from Mars…") are read for the real event inside: Axiom keeps the sentence with a date, place or link and drops the jokes. A skit with no event in it is filtered like junk mail.
- **Updates**: when two messages give different details for the same thing (a deadline extended by email, say), Axiom shows both and you choose. Nothing changes until you do, and every change can be undone.

Today flags events on the same day whose explicit start and end times overlap.

The look is dark and soft: Obsidian and Midnight surfaces, rounded cards, Plus Jakarta Sans, and an Iris accent. Amber marks deadlines, Jade light days and Rose heavy days. Motion is gentle and turns off when the system asks for reduced motion.

### Try the indoor map

Sign in, open [School map](http://localhost:5173/map) or press `9`, and search for `213` in **To**. Compare the stairs by 104 and 110A. Select a step to focus the plan on that part of the route. The stair step switches floors. Swap the endpoints to see the way back. On a phone, the Map tab opens the plan and More contains search and the other tools.

The 3D map opens on the PETHS exterior, or directly on a route when opened from an event. **Entrance** takes you closer to the front doors. Choose **Floor 1** or **Floor 2** to open that floor alone. Drag to rotate, right-drag to pan, pinch or scroll to zoom and use **Reset** to reframe. The six gold stair symbols mark the same connections on both floors and the exterior. Roof markers indicate approximate indoor stairs, separate from the Main, Music and West doors. Tap a roof symbol to see its landing, then tap the stair symbol inside to switch floors. The active route highlights the stair to use. On a phone, tap a wing label to zoom in. Select **2D** for the flat plan. Both maps share your selected floor, endpoints, route and step. The line stops at the stairs and continues on the next floor. The location dot uses the floor you select manually.

**Model sources and limits**

- [YRDSB lists Pierre Elliott Trudeau High School](https://www2.yrdsb.ca/school-profiles/pierre-elliott-trudeau-hs) at 90 Bur Oak Avenue, Markham. The 46 exterior vertices in frontend/src/lib/peths.ts come from [York Region Building Footprint](https://www.arcgis.com/home/item.html?id=1142c5a1212a47d48ad5e57ac296399d), building ID 224899, retrieved December 18, 2026. The source record says 2014. The polygon was projected into local metres, aligned to the long walls and rounded to centimetres. The resulting area is within 0.1% of the source polygon. That comparison checks the conversion only. Later building changes may be missing.
- Contains public sector information made available under The Regional Municipality of York's Open Data Licence.
- [Front elevation photos](https://www.canbridge.com/school/view-1314.html) and [entrance photo](https://commons.wikimedia.org/wiki/File:Pierre_elliott_trudeau_high_School_front_entrance_markham_ontario.JPG) informed the masonry, windows and tiled corridor. Textures and geometry are drawn locally. No remote assets are fetched while using the map. Roof details, elevations, landscaping, furniture and door placement are illustrative.
- The indoor cutaways use the supplied school plans separately from the exterior outline. They are schematic. No surveyed 3D model or verified indoor positioning data was available. The 3D viewer loads on demand and has a 2D fallback for devices without WebGL.

**Walk with camera** opens a full-screen phone view under the route options. Tap **Check location** at PETHS. The app checks the phone’s reading against the York Region building outline before asking for the camera or motion sensors. A clearly off-site reading shows “You must be at school.” Uncertain signals and blocked permissions have separate retry instructions. You can still plan and read routes on the map from anywhere. Once PETHS is confirmed, weak or missing GPS inside the building doesn't end the walk: the phone keeps the last good reading, shows **GPS weak · using steps**, and keeps asking for a fresh one. Only a confident off-site reading or blocked permission stops it.

- **Scan room sign** works at the start or mid-walk. Stand still, put just the number inside the frame and tap **Read sign**. Check the proposed door and floor, then confirm to recalculate from that door. You can also enter a known room number or landmark. A scan of your destination still requires confirmation.
- The scanner loads Tesseract.js, its WebAssembly core and English data from this app on demand. It reads one cropped image locally. It accepts a single known room number with a recognition score of at least 55. Camera images, position readings and scanned numbers are never uploaded or saved. The original route choices are in the walk URL.
- **Front camera** pauses guidance. **Back camera** resumes it. The walking circle shows estimated progress from the confirmed start. Motion sensors estimate the heading and steps (about 0.7 m each). Use the buttons to confirm turns, stairs, floor changes and arrival. The app never infers a floor from GPS. If camera access fails, the map, typed room checks and manual controls still work after the location check.
- Keep your eyes on the hallway and follow posted signs. Stop before scanning. Walking distance uses a rough scale of 6.72 plan units per metre. Both signs and step estimates need testing inside PETHS.

To try it on a phone, run `npm run dev:phone` in `frontend` alongside the normal servers, then open the **Network** address it prints, for example `https://192.168.x.x:5174/walk?from=Main%20entrance&to=213`, on a phone on the same Wi-Fi. Camera and motion sensors only work on secure pages, so this mode uses a self-signed certificate: accept the warning once. It is reachable only on your local network. On the dev server (`npm run dev` or `dev:phone`), the walk's first screen also offers **Developer preview: try it away from school**, which skips the location check and is labelled as a preview. It can't be turned on in a production build.

The two floor plans in `frontend/src/lib/school.ts` are a draft transcription of the supplied photos. The displayed corridors also define the graph in `frontend/src/lib/directions.ts`. The browser computes the shortest path in drawing units and looks for a second path, using a different stairwell on trips between floors. Walks on the same floor stay on that floor. Search and routing run locally and work without enabling location.

Before a student pilot, walk the routes with school staff to confirm doors, room numbers, restricted areas and the six assumed stair connections. The photos give no reliable scale, walking times, accessible routes or connections to portables. Follow posted signs and staff directions. The map is included in the frontend bundle, so confirm permission to distribute the plan before hosting it publicly.

Run `npm test` in `frontend` to check map connectivity, floor transitions, alternate routes and room lookup. These tests verify the drawing and routing logic only.

### Optional device location

Choose **Use my location** on the map and allow browser access on HTTPS or localhost. Location is optional for planning and required for live walking. The map and walk both stop tracking when hidden or closed. Live walking stops if location is lost. Check again and confirm your starting door before continuing.

The initial position uses the first geographic vertex and wall angle of York Region building 224899. This maps a reading to the building and then approximately to the photographed plan. A fresh reading must be within the outline or its 5 m doorway allowance and report accuracy within 25 m. When the uncertainty radius overlaps the boundary, an outside reading gets a retry prompt. Readings expire after 30 seconds. These are tuning choices for a pilot, not proof of presence.

The blue ring shows reported horizontal uncertainty. It cannot account for errors in the plan. Choose the floor manually. Optional **Adjust map alignment** lets you mark the main entrance and then the west entrance in one map visit. Alternatively, set `VITE_SCHOOL_ENTRANCES` in `frontend/.env.local` to four comma-separated decimal degrees in the order `mainLatitude,mainLongitude,westLatitude,westLongitude` using surveyed public entrances and restart Vite. This public configuration changes map alignment only. The school check always uses the building outline.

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

Calendar is part of the normal Google sign-in, so new students have it from
the start. Students who signed in before Calendar was added, or unticked it on
Google's screen, see **Show Google Calendar · sign in once more**; signing in
again asks only for the new permission. Each stored token keeps the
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

### School life on Today

Today shows what's happening at school, worked out from posts Axiom already
has (`frontend/src/lib/schoolLife.ts`), with AI analysis or without it:

- **Applications open** sits at the top of Today: TSAC, executive, president,
  Prime Minister, grade rep and ambassador calls. A post counts when it names
  such a role and asks students to apply, run or be nominated. It shows until
  its deadline passes. A post without a deadline shows for three weeks, marked
  "No deadline found · check the post".
- **At PETHS** lists the next seven days of spirit days, food sales, shows and
  games. Morning slides and TSAC posts count; a club's own meeting stays on the
  club's page, but a club's bake sale is for everyone. One slide can announce
  several days ("TODAY is WINTER GEAR WEDNESDAY! … TOMORROW is JERSEY THURSDAY
  so dress in sports gear!"), so each named theme day is dated from when the
  slide was posted, with what to wear. Posts with no findable date aren't shown.
  **School news** opens the School page under Classes & clubs.

### At Trudeau

The **In school** tab is for a student who knows nothing about the school
yet. It reads two public sources through the server (`backend/school_feed.py`):

- **TSAC's club list** (the JSON behind https://www.tsac.ca/clubs): all clubs
  for this school year with meeting day, room, the club's Classroom join code,
  Instagram, email and whether it's open. Student club leaders' names are left
  out. Clubs are grouped (Competitions, STEM & health, Arts & media…) and
  competition clubs get a plain explanation ("What is DECA?"), in
  `frontend/src/lib/trudeau.ts`.
- **The school's public Google Calendar** and the YRDSB secondary calendar,
  both linked from https://trudeau-hs.yrdsb.ca/calendar: exams, PA days, games,
  shows, trips, TSAC events and Course Selection Evening. Days that repeat
  ("Exams" Monday to Friday) are joined into one entry.

The server keeps a copy of each for 6 hours and falls back to the last copy if
a site is down. Endpoints: `GET /school/clubs` and `GET /school/events?start=&end=`
(signed in). The same school dates are a layer in Calendar and appear on
Today's At PETHS card, so there is one calendar, not two. The tab also shows how to run for TSAC and the school teams, from
tsac.ca and the school's Athletics page, checked December 19, 2026.

### Study Hub

**Study Hub** (key `0`) works without AI. At the top, **Today** shows:

- a daily goal ring (20 cards) and one button that reviews every due card,
  mixed across classes, which helps recall more than one subject at a time;
- a **streak**: days in a row with at least one card answered, with this week's
  days. Not studying yet today doesn't break it until the day is over;
- the **exam countdown** from the school calendar, and how ready each class is
  (each card counts by its box, new 0% to mastered 100%).

Below that is a deck for each Classroom class
plus **Personal**. The subject and grade come from the Ontario course code in
the class name (`ENG2D1-3` is Grade 10 English), or from words like "Chemistry".
Each deck has five tabs:

- **Practise**: rounds of up to 20 cards, cards due today first. Three modes:
  **Flip** (say it, then mark Got it / Not yet), **Multiple choice** (the other
  options are answers from your own deck, so it needs 4 cards) and **Type it**
  (forgives case, accents, punctuation, "the/a" and one typo in longer answers,
  with an **I was right** button when the check is too strict). A missed card
  comes back once at the end of the round. Keys: Space flips, 1 and 2 answer,
  1–4 pick a choice, Enter goes on. Three right in a row shows a streak counter,
  and the end of a round lists the cards you missed with **Practise the N missed**.
  **Match** is a timed game: pair 6 terms with their answers, with 1 second
  added for a wrong pair. Best times are kept in this browser per deck. It
  doesn't change when cards come back.
- **Cards**: write cards one at a time, or paste a list with one card per line
  (`term - meaning`, `term: meaning`, `term = meaning` or a tab, as copied from
  a spreadsheet). Edit or delete any card.
- **Test plan**: for each upcoming test from Classroom, or one you type in, it
  suggests short sessions 7, 4, 2 and 1 days before and can add them to your
  schedule as tasks (`Study: Unit 3 test`). Nothing is added until you press it.
  When the school calendar has exams coming, each class also gets an exam plan
  counted back from the first day of exams.
- **Class posts**: that class's Classroom posts, newest first.
- **Resources**: free links for the subject and six study tips.

Cards are stored on the server per account (`backend/cards.py`, table
`study_cards`), with a count of cards answered per day for the streak
(table `study_days`, `GET /study/activity?since=`). Delete my data removes both. Scheduling is a Leitner system:
a right answer moves the card up a box (due again in 1, 3, 7, 14, then 30 days),
a wrong one sends it back to box 1 for tomorrow. Dates are the student's own
local dates, sent by the browser.

`POST /study/quiz` (`backend/study.py`, AI practice quizzes from Claude) is kept
for later but the page doesn't use it yet.

Every resource link was checked to load on December 19, 2026 (Khan Academy,
OpenStax, PhET, Desmos, Purdue OWL, IDÉLLO, TVO Learn, the Ontario curriculum).
Publisher textbooks such as Nelson are copyrighted, so the page points students
to their teacher for the online edition instead of copying or linking them.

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
