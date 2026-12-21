# PETHS Bulletin · From deadlines to a study plan

A student has swim practice until five, a quiz tomorrow and an essay due Thursday.
The useful question is whether they can keep Wednesday free. A list of due dates
leaves them to work that out by hand.

## A one-minute walkthrough

Open the [local demo](http://localhost:5173/plan-demo) after starting Vite.
This route uses a fixed fictional week, with no account requests or writes.
Use it for screenshots and presentations.

1. Notice how the quiz session starts at 5:05 PM, five minutes after practice.
2. Tap Wednesday. The essay moves earlier and all five sessions still fit.
3. In **Adjust hours & subjects**, lower the daily maximum to one. The planner flags the shortfall. Two available days cannot hold three sessions before Thursday.
4. Restore the limit to two. Skip the first time and watch the schedule adjust. Reset the sample week.

For a private test, open **Today → Plan study time**. Review conflicts before
saving. Sessions appear in the app’s schedule and calendar. Edit them like
personal events. The planner never writes to a connected Google calendar.

## Engineering decisions

- [Time windows](../frontend/src/lib/studyPlanner.ts) combine regular bells, known days off, timed items and the Google events loaded by Today, including hidden calendars. A missing end time defaults to one hour. All-day and untimed entries prompt a check. Classroom UTC deadlines are converted to local dates and times. A date without a clock means finishing by the previous evening.
- **Student control** comes from editing the hours, daily cap and session counts. A larger task starts with two sessions, most others with one. These counts are adjustable starting points. A student can skip a slot, keep a day free or opt out of a task. Saved sessions count toward the daily limit.
- **Allocation** processes earlier deadlines first. It uses the first available slot on each eligible day, preferring different days for repeated practice, then lighter days. The planner reports unplaced sessions explicitly.
- [Persistence](../backend/tasks.py) checks assignment ownership, changed deadline data, submission status, spacing and collisions with existing personal events before [one transaction](../backend/main.py). Each session retains its original assignment ID. An unchanged sequential retry reuses matching events.

### Why deadline order works

For fixed 25-minute sessions, cap each day at its earliest available slots.
Every request can use a prefix of the resulting time-ordered slots. A later
deadline can use every slot an earlier deadline can use. If an optimal solution
uses the planner’s chosen slot for a later request, swap that request into the
earlier request’s old slot. If the earlier request was unscheduled, replace the
later one. The number placed stays the same. Repeat for the remaining requests.

This argument concerns the number of sessions placed in the available slots.
It assumes all work can begin immediately. Different session lengths, prerequisites
or a requirement to finish a whole project as one unit would change the problem.

### What was checked

The [frontend tests](../frontend/src/lib/studyPlanner.test.ts) compare the allocator
against an independent recursive search for every combination of three requests
with five possible deadline cutoffs and four slots with 16 availability patterns.
Across all 2,000 cases, the tests check the maximum number placed, deadline
compliance and unique slot use. Other tests cover calendar conflicts, breaks,
days off, local time conversion and daily limits.

The [API tests](../tests/test_tasks.py) check account isolation, rejected batches,
edits, time validation and retry behaviour. Run the focused checks from the repo root.

```bash
(cd frontend && npx vitest run src/lib/studyPlanner.test.ts)
PYTHONPATH=. .venv/bin/python -m pytest -q tests/test_tasks.py
```

Google events reflect the last fetch. Saving checks personal events again but
does not re-fetch Google or detect every change from another device. Special
bell schedules and travel time require a student check. The planner assumes the
device clock follows the school's local time.

## Evidence to collect in a pilot

Follow the [school review process](PETHS-review.md) first. Use the same fictional
week for everyone. Ask volunteers to keep Wednesday free, spot the shortfall
at one session a day and fix it. Record aggregate completion counts, median time
and missed conflicts. Switch the order of manual planning and using the planner
across participants. Keep names, inboxes, grades and location out of the results.
Report the sample size and failures alongside any improvements.

## Résumé wording

- Built a React and FastAPI study planner that schedules around classes and calendar conflicts, handles UTC deadlines and saves reviewed study sessions in a single database transaction.
- Validated a deadline-first scheduler against exhaustive search across 2,000 small scheduling cases, checking feasibility and the maximum number of sessions placed.

Use only the parts you can demonstrate and explain. Add adoption or time savings
once you have measured them.
