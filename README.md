# ai-frontend-to-backend

[![Deploy on Back4app](https://img.shields.io/badge/Deploy%20on-Back4app-1568B8?style=for-the-badge&logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0iI2ZmZiIgZD0iTTEyIDJMMiA3djEwbDEwIDUgMTAtNVY3eiIvPjwvc3ZnPg==)](https://www.back4app.com/signup?utm_source=github&utm_medium=repo&utm_campaign=ai-frontend-to-backend)

**An AI built your front end and it "works". What is missing, and what does adding a real backend change?** Example Dog Walking is a dog-walking booking site generated in one prompt (`before/`). It keeps accounts and bookings in the visitor's browser. `after/` is the same site after a second prompt connected it to a [Back4app](https://www.back4app.com/) backend through the Back4app backend MCP server. `probe/` holds the checks we ran on both, from the outside.

Measured on December 15, 2026. Before: the owner, signing in on a second device, saw **0** of the customer's bookings; a customer became "owner" by editing one word in browser storage; the owner's password was inside the site's JavaScript. After: the owner saw the booking from another device, the same edit was refused, the password was gone from the bundle, and the live backend passed **38 of 39** outside checks. **15 of 22** source files did not change.

> **Read the article:** [How to Add a Backend to an AI-Generated Frontend](https://www.back4app.com/blog/add-a-backend-to-an-ai-generated-frontend?utm_source=github&utm_medium=repo&utm_campaign=ai-frontend-to-backend)

## Before and after

| Check | `before/` | `after/` |
|---|---|---|
| Customer books a walk, then the owner signs in on another device | owner sees 0 bookings | owner sees 1 |
| Customer asks for every booking | refused | refused |
| Customer edits `role` to `owner` in browser storage, asks again | returned 1 | refused |
| What the site keeps in the browser | users, bookings, session | a session token |
| Owner password inside the built JavaScript | 1 occurrence | 0 |
| Where the "owner only" rule runs | in the visitor's browser | on the server |

The one failing outside check after the change is an app setting, not the generated code: any client can still create a new table, and the Free plan does not let you switch that off (App Settings → Advanced Options → Client Class Creation).

## What changed in the code

| File | Before → after |
|---|---|
| `src/lib/api.ts` (the site's one door to its data) | 285 → 232 lines, rewritten to call the backend |
| `src/lib/demo.ts` (the built-in owner login) | deleted |
| `src/pages/Login.tsx`, `src/components/Layout.tsx`, `src/styles.css` | the "fill in the owner login" box and the preview bar removed |
| `src/lib/config.ts` | added: server URL, application id, JavaScript key |
| `cloud/main.js` | added: 206 lines of server-side rules, five functions |
| `src/lib/api.test.ts`, `src/App.test.tsx` | edited: the tests run against an in-memory stand-in for the backend |
| `src/test/fakeBackend.ts`, `scripts/check-backend.mjs` | added: that stand-in, and the session's own check |
| The six other screens | unchanged |

In all: 15 of the 22 source files unchanged, 6 edited, 1 deleted, 4 added.

## What is in here

- `AGENTS.md` — the short version for an AI agent: what needs a person, the commands, the success criteria, what to do when a step fails, how to clean up.
- `PROMPTS.md` — the two prompts and how the sessions were run.
- `before/` — the generated front end, untouched: Vite, React, TypeScript. `before/RUN-LOG.md` is its session's log.
- `after/` — the same project with the backend: `cloud/main.js`, the rewritten `src/lib/api.ts`, and the session's own check `scripts/check-backend.mjs` (62 passed, 1 failed on its last run). `after/RUN-LOG.md` lists every MCP tool call and every error.
- `probe/before-probe.test.ts`, `probe/after-probe.test.ts` — the two-device probe: two separate browser storages, the site's own data layer. The outputs are next to them.
- `probe/probe.mjs` — 39 checks against the live backend over plain HTTPS with the JavaScript key and user sessions; it also counts the owner login and the master key inside the built site. `probe/output-2026-12-15.txt` is the run.
- `probe/cleanup.mjs` — deletes what the probes created. The only probe file that sends the master key.

## Deploy your own

1. [Create a Back4app account](https://www.back4app.com/signup?utm_source=github&utm_medium=repo&utm_campaign=ai-frontend-to-backend) and a backend app (Dashboard → New App → Build your Backend).
2. Copy `after/.env.example` to `after/.env` and fill in the keys from App Settings → Security & Keys. `.env` is git-ignored.
3. Create the `Booking` table, close `_User`, `_Role` and `_Session`, create the owner account and the `owner` role. `after/RUN-LOG.md` has each request under "What is left to do".
4. Deploy `after/cloud/main.js` as Cloud Code: through the MCP server's `deploy_cloud_code_files`, or Dashboard → Cloud Code → Upload → Deploy.
5. Prove it is live with a request, not with the deploy message:

```bash
curl -s -X POST https://parseapi.back4app.com/functions/me -H "X-Parse-Application-Id: $B4A_APP_ID" -H "X-Parse-JavaScript-Key: $B4A_JS_KEY" -H "Content-Type: application/json" -d '{}'
```

`{"code":209,"error":"Please log in to continue."}` means the code is live. `{"code":141,...}` means it is not.

6. Build the site with your app's two public values, then run the outside probe and clean up after it (the owner login goes in `after/.credentials.local.json`, see the example file):

```bash
cd after && npm ci && VITE_PARSE_APP_ID=$B4A_APP_ID VITE_PARSE_JS_KEY=$B4A_JS_KEY npm run build
```

```bash
node probe/probe.mjs --env after/.env --credentials after/.credentials.local.json --dist after/dist
```

```bash
node probe/cleanup.mjs --env after/.env
```

`AGENTS.md` has the exact command for the two-device probe and the success criteria. In short: copy the test into the project's `src/lib/` folder and run it with Vitest: `before-probe.test.ts` into `before/`, `after-probe.test.ts` into `after/` (the second one needs `OWNER_CREDENTIALS` and `LEFTOVERS` set to file paths, and the two public values in `src/lib/config.ts`).

## Limits

- The site is not hosted anywhere. Both versions were opened in a real browser only for the article's three screenshots; everything else was tested from code.
- No email verification, password reset or rate limiting is set up. The owner account uses a placeholder email.
- The probe was run from one machine in Europe against an app hosted in USA East; `listMyBookings` took a median of 423 ms over 20 calls.

MIT licensed.
