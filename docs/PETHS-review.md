# Requesting a review at Pierre Elliott Trudeau High School

The project is awaiting review. This is a proposed route for a student developer. The school can tell you who may submit and which forms to use.

## First contact

1. Write a short email to the principal (a draft is kept outside this repository). Attach [the one-page summary](PETHS-one-page.md) and send it to the [PETHS office](https://trudeau-hs.yrdsb.ca/) for the principal. Leave out the HTML file, account details, student work, screenshots of your own account and any link to the live app.
2. Ask who can sponsor the request and which review method is permitted. [YRDSB Policy and Procedure 194](https://www2.yrdsb.ca/PP194-AppropriateUseOfTechnology) addresses approval for digital tools on the Board network. Ask before running code on school devices or networks. The [Board’s digital tools notice](https://www2.yrdsb.ca/digital-tools-and-why-we-use-them) explains privacy and security considerations.
3. If invited, show the [sample screenshot](../output/Axiom-Study-Example.png) first. If authorized, open the standalone preview locally using the agreed method. From the repository root, `npm --prefix frontend run review` rebuilds `output/Axiom-Study-Preview.html` after installing the frontend dependencies. It is a single HTML file with embedded JavaScript. It has no login, live school content, API calls, outgoing links, analytics or app storage. Use example topics only. Close the tab after the demonstration.
4. Ask for written decisions covering the exact file or version, permitted devices and distribution, participant group, supervision, accessibility and alternatives, any family notices or consent, support contact and end date. If they decline or request changes, keep the project private and follow their guidance.

## Ten-minute demonstration

- **Two minutes** — Describe the gap between seeing an assignment and knowing what to practise. Show the sample Grade 10 quiz.
- **Four minutes** — Try the factoring question, reveal the steps, then change the subject to English and search for poetry. Ask a teacher to check one explanation against their course and flag any confusing wording.
- **Four minutes** — Ask whether a staff member could submit this version for review. A possible trial is one supervised, optional session using offline exercises with a paper alternative. No names, surveys, grades, tracking or sign-ins. Ask what the school needs before deciding. Do not recruit students at this stage.

## Separate review for the connected app

An offline preview decision covers only the agreed version. Prepare the following for staff and Board reviewers before proposing any live student accounts.

| Area | Current behaviour and questions to resolve |
| --- | --- |
| Google | `backend/google_auth.py` requests identity, email, profile, read-only Classroom courses, announcements and own coursework, read-only Gmail, and read-only calendar list and events. Provide the client ID, exact requested scopes, redirect hosts and reasons. Consider a study-only version with no Google access. Ask the Workspace administrator about [student access controls](https://support.google.com/edu/classroom/answer/15163043?hl=en). Review [Google's Gmail scope requirements](https://developers.google.com/workspace/gmail/api/auth/scopes) for verification and possible security assessment. |
| Server and deletion | The server stores account details, encrypted Google tokens, session hashes, messages and derived tasks, study cards and review activity. Calendar events are read live. Document hosting, data location, administrator access, encryption, retention limits, logs, backups, breach response and deletion. Test account isolation, revocation and deletion with fictitious data. Review the current privacy page and name a responsible operator. |
| Public preview | The static version on Netlify has no sign-in or server and connects to no Google service. Tasks, cards, focus history and settings stay in the browser's `localStorage`. School feeds show as off, not empty. A notice on every page says it's a student preview and not made or approved by PETHS or YRDSB. The host receives IP addresses and keeps access logs. Being online is not permission to use it at school. |
| External services | External processing is off for every account until the student turns it on, separately for Study Hub, sync analysis and Student Voice checks. The server enforces these choices. Check the runtime configuration, including the Claude CLI, and disable unapproved processing and quiz endpoints. The font is served with the app. Document other third parties, including linked resources. Ask staff to check accessible alternatives, licensing and curriculum fit. See [YRDSB educator AI guidance](https://www2.yrdsb.ca/student-support/artificial-intelligence/educator-ai-guidelines). |
| School map | Obtain permission to distribute floor plans and verify routes with staff. Phone camera, location and motion use separate permissions. Readings are processed locally. New walking links keep route endpoints in the URL fragment, which isn't sent to the server but stays in history and copied links. The map says routes are approximate and haven't been checked on site. If 3D can't start, the map switches to 2D, keeps the route and offers a retry. GPS cannot guarantee a precise indoor position. Review availability of a non-camera alternative. |
| Release | Obtain separate decisions about the reviewed features, school and family permissions, accessibility and Google administration. Limit access to approved users and use the agreed end date. Never use a personal account to get around a school restriction. |
