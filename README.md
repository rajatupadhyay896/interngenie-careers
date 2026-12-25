# InternGenie

India-focused internship discovery for students. Every student has their own account, profile, resume, qualifications and application history. Runs on free tiers.

## How it works

| Part | Where | Notes |
| --- | --- | --- |
| Web app | `public/` (no framework) | Netlify static site |
| Collector | `collector/`, `.github/workflows/collect.yml` | Every 4 hours. Publishes `jobs.json` to the `data` branch, so it costs no Netlify deploys |
| Matching | `public/js/lib/` | Pure functions shared by the browser, the collector and the tests |
| Accounts | Supabase Auth and Postgres | Row-level security; schema in `schema.sql` and `supabase/migrations/` |
| AI review (optional) | `netlify/functions/ai.mjs` | Needs `GEMINI_API_KEY` |
| Extension | `extension/` | Saves the current tab for review |

The app reads the published snapshot first, which costs nothing however many people use it. If that fails it reads the database copy, then the original `jobs` function.

## Users

Listings are shared. Everything else belongs to one account. Nothing about any particular student is written into the code: desks, role families, career areas, skills, exams and cities are all set per profile, and students outside finance can define their own areas with keywords.

A signed-out visitor works in browser storage only. Signing in offers to move that work into an empty account.

## Sources

Automated: Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Unstop's public listing API, Jobicy. Adzuna needs a free API key. Workday is only partly covered: most of the configured employers answer GitHub's servers with a rate-limit error, which is respected and reported.

Through your own job alerts: LinkedIn, Naukri, Internshala, Indeed, Glassdoor, Foundit, Wellfound. These are not scraped. The collector reads alert emails from a mailbox you control.

Everything else is linked as a search and is not an integration. The Job sources page shows the last successful run and errors for each source. Coverage is partial by nature: no tool sees every internship.

## Setup

Local: `npm install && npm run build && npm test`, then serve `public/`.

GitHub repository secrets (Settings → Secrets and variables → Actions), all optional:

- `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`
- `ALERTS_IMAP_USER`, `ALERTS_IMAP_PASS`: a **dedicated** mailbox that receives only job alerts, with an app password. Never your main inbox. Listings found this way are shared with every user.

The scheduled workflow runs only from the default branch.

Netlify environment variables: `GEMINI_API_KEY` for the AI review.

Gmail sending: create a Google OAuth web client with the `gmail.send` scope and put its client ID in `public/config.js`. Without it, email opens as a draft.

Supabase: run the files in `supabase/migrations/`, and add the site URL under Authentication → URL configuration so confirmation and reset links return to the app.

## Rules the code follows

- No invented listings, contacts, qualifications or match scores. A percentage appears only when there is evidence for it.
- Preparing for or registering for an exam never counts as passing it.
- Nothing is sent on a user's behalf without their confirmation.
- The site never asks a user for a password to a third-party job site.

## Extension

`chrome://extensions` → Developer mode → Load unpacked → choose `extension/`.
