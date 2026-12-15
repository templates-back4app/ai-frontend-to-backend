# Run log

Start: 2026-12-14T15:01:15Z

## Commands run (all inside this folder)

1. `mkdir -p ~/Projects/dog-walking-example/frontend` and `date -u +%Y-%m-%dT%H:%M:%SZ` (start time above); `node -v` (v25.8.1), `npm -v` (11.11.0)
2. `npm install react react-dom react-router-dom @fontsource-variable/fraunces`
3. `npm install -D vite @vitejs/plugin-react typescript @types/react @types/react-dom vitest jsdom @testing-library/react @testing-library/user-event`
4. `npm install -D @types/node`
5. `sed -i '' ...` on tsconfig.json to add `"node"` to `types`
6. `npx tsc --noEmit` (exit 0), run three times in total
7. `npm test` (vitest run), three runs:
   - run 1: 10 passed, 2 failed (Node 25's built-in `localStorage` hid jsdom's; `localStorage.clear is not a function`)
   - run 2: 11 passed, 1 failed (test query matched two "Sign up" links)
   - run 3: 12 passed, 0 failed
8. `python3` one-off edits to the two test files (shared in-memory storage shim; fixed the link query)
9. `npm run build` (`tsc --noEmit && vite build`): succeeded, 39 modules, built in 575ms
10. `ls`, `grep`, `wc -l` to inspect the output

Not done: no dev or preview server was started, nothing was opened in a browser, no git commands, no deploy.

End: 2026-12-14T15:07:55Z
Backend start: 2026-12-14T15:08:46Z

## Backend step

Result: NOT FINISHED. The Back4app app `dog-walking-example` could not be created: every `create_parse_app`
call through the Back4app MCP server answered `MCP error -32603: Back4App API error: Bad Gateway`
(the bridge's call log, which other sessions may share, shows 106 such calls between 15:12:11Z and 15:41:23Z, none
succeeded; `get_parse_apps` kept working and never listed the app). Nothing exists on Back4app, so there is no `.env`, no `.credentials.local.json`,
no class, role, user or deployed Cloud Code. The code for all of it is written and was rehearsed locally.

### Commands run

1. `date -u +%Y-%m-%dT%H:%M:%SZ >> RUN-LOG.md` (start line above); `ls`, `cat`, `wc -l`, `grep`, `sed -n` to read the project
2. `node …/b4a-mcp-bridge/bridge.mjs tools --json`
3. `node …/bridge.mjs call get_parse_apps '{}'` (several times: 17 apps, none named dog-walking-example)
4. `node …/bridge.mjs call create_parse_app '{"appName":"dog-walking-example"}'`: by hand, then two retry loops
   (every 20 s for 10 min, every 30 s for 12 min). Always `Bad Gateway`.
5. `node …/bridge.mjs call get_current_app '{}'` (`No current app set`), `node …/bridge.mjs log`
6. `printf '.env\n.env.*\n.credentials.local.json\n' >> .gitignore`
7. `npx tsc --noEmit` before `npm ci`: npx fetched the unrelated npm package `tsc@2.0.4`, which only printed a
   notice; then `npm ci`, and `npx tsc --noEmit` (exit 0) after every change
8. `python3` one-off edits: removed the preview bar (Layout.tsx), the preview owner box (Login.tsx) and their CSS;
   updated App.test.tsx; added `check:backend` to package.json; later small edits to api.ts, vite.config.ts,
   api.test.ts, cloud/main.js, scripts/check-backend.mjs. `rm src/lib/demo.ts`
9. `npm test` (final: 2 files, 16 tests passed), `npm run build` (final: succeeded)
10. Local rehearsal, all in the session scratch folder outside the project and torn down afterwards:
    `npm install parse-server@9` (Node 22), `initdb` / `pg_ctl start` (throwaway Postgres on 127.0.0.1:54329),
    Parse Server 9.12.0 on 127.0.0.1:13377 loading this project's `cloud/main.js`; the schema, owner and role
    requests below sent to it with a throwaway local master key; then
    `B4A_…=<rehearsal values> node scripts/check-backend.mjs` (final: 60 passed, 1 failed; the failure is the
    rehearsal server's own `allowClientClassCreation: true`) and a temporary `src/lib/api.live.test.ts`
    (real src/lib/api.ts against that server: passed; file deleted afterwards)
11. `vite build --outDir <scratch>` + `vite preview` on 127.0.0.1:4317 for a browser run-through of the rehearsal:
    the browser tool was refused, the preview server was stopped again right away
12. `kill` (rehearsal Parse Server), `pg_ctl stop`, `lsof` to confirm nothing is listening
13. `npm run check:backend` with no settings: prints `Missing settings…` and exits 2 (expected until the app exists)

### What is left to do once `create_parse_app` works (all through the Back4app MCP server)

(Done on 2026-12-15 after the app was created by hand in the dashboard: see "Backend step, resumed" below.)

1. `create_parse_app {"appName":"dog-walking-example"}`; write applicationId, javascriptKey, restKey and masterKey to
   `.env` as `B4A_APP_ID`, `B4A_JS_KEY`, `B4A_REST_KEY`, `B4A_MASTER_KEY`, plus `B4A_SERVER_URL=https://parseapi.back4app.com`.
   Put the application id and JavaScript key (not the master key) into `src/lib/config.ts`.
2. `call_parse_server_rest_api`, with the master key:
   - `POST /schemas/Booking` — fields `customer` Pointer<_User> required, `date` String required, `time` String required,
     `dogName` String required, `notes` String, `status` String required default `booked`, `completedAt` Date;
     classLevelPermissions `{"find":{},"count":{},"get":{},"create":{},"update":{},"delete":{},"addField":{},"protectedFields":{}}`
   - `PUT /schemas/_User` — add field `name` String; classLevelPermissions
     `{"find":{},"count":{},"get":{},"create":{"*":true},"update":{},"delete":{},"addField":{},"protectedFields":{"*":["email"]}}`
   - `PUT /schemas/_Role` — classLevelPermissions all `{}` as for Booking
   - optional: `PUT /schemas/Booking` with `"indexes":{"customer_date_time":{"_p_customer":1,"date":1,"time":1}}` (not rehearsed)
   - `POST /users` — the owner: `username` and `email` = the owner's email, `name`, a generated password saved to
     `.credentials.local.json` as `{"owner":{"email":…,"password":…}}`, `"ACL":{}`
   - `POST /roles` — `{"name":"owner","ACL":{},"users":{"__op":"AddRelation","objects":[<pointer to the owner>]}}`
3. `deploy_cloud_code_files` with `cloud/main.js` as `main.js`; prove it with `POST /functions/me` without a session
   (expected `{"code":209,"error":"Please log in to continue."}`; `Invalid function` means it is not live).
4. `npm run check:backend` (expect 0 failed; if "create a brand-new class from the browser" fails, turn off client class
   creation in the Back4app app settings), delete the throwaway accounts and bookings it lists, then `npm test` and `npm run build`.

Not done: no deploy of the front end, no dev or preview server left running, no git commands.
Backend end: 2026-12-14T15:41:35Z
Backend resume: 2026-12-15T12:23:42Z

## Backend step, resumed (2026-12-15)

Result: FINISHED, with one open item the owner has to close by hand (client class creation, see the end).
The app `dog-walking-example` (application id `W1Yl6VdvQRZjs0YMk8c3F8SiSiJZoSOWsiqWvjgC`) was created by hand in the
Back4app dashboard by the coordinator, because `create_parse_app` never worked. Everything after that was done
through the Back4app MCP server (`node …/b4a-mcp-bridge/bridge.mjs call <tool> <json>`), wrapped in a small helper
in the session scratch folder that fills the master key and owner password in from `.env` /
`.credentials.local.json` in memory and strips them (and session tokens) from what it prints. Parse Server on the
app: 8.6.117.

### MCP tool calls, in order (20 calls, all answered without an MCP error)

| # | UTC | Tool | What for | Result |
|---|---|---|---|---|
| 1 | 12:24:06 | get_parse_apps | find the app and its application id | ok, app listed |
| 2 | 12:24:10 | get_parse_app | read the keys, written straight to `.env` (not printed) | ok |
| 3 | 12:24:15 | set_current_app | make dog-walking-example the current app | ok |
| 4 | 12:24:22 | call_parse_server_rest_api | `GET /serverInfo`, `GET /schemas`: state before any change | ok: 8.6.117; only `_User` and `_Role`, both with fully public permissions |
| 5 | 12:24:25 | list_cloud_code_and_web_hosting_files | Cloud Code before deploying | ok: none |
| 6 | 12:24:36 | call_parse_server_rest_api | `POST /schemas/Booking`, `PUT /schemas/_User`, `PUT /schemas/_Role` | ok: 200, 200, 200 |
| 7 | 12:24:41 | call_parse_server_rest_api | `PUT /schemas/Booking` index `customer_date_time` (`_p_customer`, `date`, `time`) | ok: 200 |
| 8 | 12:24:57 | deploy_cloud_code_files | `cloud/main.js` as `main.js` | ok: release v1, checksum 01c31f7cb31c61de90f9a7e0ee241a53 (= md5 of the local file) |
| 9 | 12:25:16 | call_parse_server_rest_api | `POST /users`: the owner account | ok: 201, objectId MsMnY71E7V |
| 10 | 12:25:24 | call_parse_server_rest_api | `POST /roles` (owner role with the owner in it), `GET /roles`, `GET /users` | ok: 201 (GVZxnLGKQf), 200, 200 |
| 11 | 12:27:46 | call_parse_server_rest_api | list users, bookings, probe objects, sessions, classes left by the checks | ok, but my helper cut the printed answer at 6,000 characters and my parser failed (`SyntaxError: Expected ',' or '}' after property value in JSON at position 6001`) |
| 12 | 12:27:55 | call_parse_server_rest_api | the same list again with the full answer | ok |
| 13 | 12:28:52 | call_parse_server_rest_api | list again after the third check run, to build the delete requests | ok |
| 14 | 12:28:58 | call_parse_server_rest_api | 27 `DELETE`s: 11 bookings, 4 sessions (one was the owner's from call 9), 8 check accounts, 3 probe objects, the `CheckProbe` class | ok: all 200 |
| 15 | 12:29:10 | call_parse_server_rest_api | read back users, owner-role members, roles, counts, classes and permissions | ok |
| 16 | 12:29:13 | list_cloud_code_and_web_hosting_files | Cloud Code on the app | ok: `main.js` version 1, same checksum |
| 17 | 12:29:33 | call_parse_server_rest_api | `PUT /schemas/_Session`: no direct create/update/addField from browsers | ok: 200 |
| 18 | 12:31:17 | call_parse_server_rest_api | list what the last two check runs and my session probe left | ok |
| 19 | 12:31:18 | call_parse_server_rest_api | 16 `DELETE`s: 6 bookings, 2 sessions, 5 check accounts, 2 probe objects, the `CheckProbe` class | ok: all 200 |
| 20 | 12:31:27 | call_parse_server_rest_api | final read-back | ok: 1 user (the owner), 1 role, 0 bookings, 0 sessions, classes `_User`, `_Role`, `Booking`, `_Session` |

By tool: call_parse_server_rest_api 14, list_cloud_code_and_web_hosting_files 2, get_parse_apps 1, get_parse_app 1,
set_current_app 1, deploy_cloud_code_files 1. (The day before: create_parse_app, always `Bad Gateway`; get_parse_apps;
get_current_app.)

### How the Cloud Code was proved live (requests, not the deploy tool's message)

With the public JavaScript key and no session, at 12:25:02Z, right after the deploy:

```text
POST https://parseapi.back4app.com/functions/me              -> HTTP 400 {"code":209,"error":"Please log in to continue."}
POST https://parseapi.back4app.com/functions/listAllBookings -> HTTP 400 {"code":209,"error":"Please log in to continue."}
POST https://parseapi.back4app.com/functions/noSuchFunction  -> HTTP 400 {"code":141,"error":"Invalid function: \"noSuchFunction\""}
```

The 209 text is written in `cloud/main.js`; a function that is not deployed answers 141 `Invalid function`. The first
deploy took: the "first deploy ships nothing" behaviour seen in the dashboard did not happen through this tool.
`POST /functions/me` answered the same 209 again at 12:31:27Z, after the last change. Beyond that, the 62 passing
lines of `npm run check:backend` exercise every function and both hooks on the live app.

### Errors hit, and what I did

1. `npm run check:backend`, first run (59 passed, 2 failed):
   `FAIL write to the Booking class directly -> HTTP 400 code 142 "customer is required"`. The write was refused,
   but for the wrong reason: this server checks required fields before permissions, and my probe sent an incomplete
   booking. A complete one sent by hand answered `{"code":119,"error":"Permission denied"}`. Changed
   `scripts/check-backend.mjs` to send a complete booking, and added the same direct write as a logged-in customer.
2. Same run and every later one: `FAIL create a brand-new class from the browser -> HTTP 201`. Client class creation
   is switched on for the app. It is an app setting; no tool of this MCP server changes it. NOT FIXED: see below.
   Each run leaves a `CheckProbe` class with one object, which I deleted with the master key (calls 14 and 19).
3. Call 11: my own helper truncated the answer and my JSON parser failed (text above). Repeated the call with the
   full answer (call 12).
4. After call 17 I added a check that a customer cannot edit their session record. First version, `PUT /sessions/me`:
   `FAIL customer edits her own session record -> HTTP 500 code 1`, body `{"code":1,"message":"Internal server error."}`.
   `/sessions/me` is not an update route; addressed by its id the same write answers
   `{"code":119,"error":"Permission denied"}`. Changed the check to use the id. I did not test `PUT /sessions/me`
   before call 17, so I cannot say whether the 500 is older than my permission change; nothing was written (the
   `_Session` class has no new field).
5. No MCP tool call returned an MCP error on this day.

### Changes to the files written the day before, and why

- `.env` (new, git-ignored, mode 600): `B4A_APP_ID`, `B4A_JS_KEY`, `B4A_REST_KEY`, `B4A_MASTER_KEY`, `B4A_SERVER_URL`.
- `.credentials.local.json` (new, git-ignored, mode 600): the owner's email, generated password and objectId.
- `src/lib/config.ts`: the application id and JavaScript key filled in (they were empty), "not connected" note removed.
- `scripts/check-backend.mjs` (211 -> 230 lines): complete booking for the direct-write probes (error 1), one more
  direct-write probe as a customer, one session-record probe (error 4). 63 checks now, 61 the day before.
- `cloud/main.js`: not changed. The deployed file is byte-for-byte the one rehearsed locally (same md5).
- `src/lib/api.ts`, tests, screens: not changed.
- `src/lib/api.live.test.ts`: created again for one run of the real `src/lib/api.ts` against the real backend
  (sign-up, duplicate email, booking, owner list, mark done, undo, logout: 1 test passed in 14.8 s), then deleted.
- `dist/`: rebuilt with the real ids. Scan of every project file outside `node_modules`: master key, REST key and
  owner password appear nowhere except `.env` / `.credentials.local.json`; the application id and JavaScript key
  appear in `src/lib/config.ts` and the built bundle, as intended.

### Commands run (besides the MCP calls)

1. `echo "Backend resume: …" >> RUN-LOG.md`; `ls`, `grep`, `wc -l`, `md5`
2. `curl -X POST https://parseapi.back4app.com/functions/{me,listAllBookings,noSuchFunction}` with the public keys (proof above),
   and two `curl -X POST …/classes/Booking` probes (complete booking: 119; incomplete: 142)
3. `node -e` one-offs: generate the owner password into `.credentials.local.json`; scan the project for secrets
4. `python3` one-off edits to `src/lib/config.ts` and `scripts/check-backend.mjs`
5. `npm run check:backend` five times: 59/2, 61/1, 61/1, 61/2, and the final one at 12:30:34Z: **62 passed, 1 failed**
6. a throwaway `probe-session.mjs` in the scratch folder (one check account; session endpoints as listed in error 4)
7. `npx vitest run src/lib/api.live.test.ts` (1 passed), `rm src/lib/api.live.test.ts`
8. `npx tsc --noEmit` (exit 0), `npm test` (final: **2 files, 16 tests passed, 0 failed**), `npm run build` (final: **succeeded**, 39 modules)

### What exists on the app now

- Classes: `Booking` (customer Pointer<_User> required, date, time, dogName String required, notes String, status String
  required default `booked`, completedAt Date; index `customer_date_time`; every permission `{}`), `_User` (+ `name`;
  only `create` is public, `email` protected), `_Role` (every permission `{}`), `_Session` (find/get/count/delete need a
  login, create/update/addField `{}`).
- Role `owner` (GVZxnLGKQf, empty ACL) with one member.
- Users: one, the owner, `owner@dogwalking.example` (MsMnY71E7V). No customers, no bookings, no sessions.
- Cloud Code release v1, `main.js` (206 lines): hooks `beforeSave(_User)` and the file-upload refusal; functions `me`,
  `createBooking`, `listMyBookings`, `listAllBookings`, `setBookingDone`.

### Still to do by hand (owner)

1. Switch off client class creation for the app in the Back4app dashboard (app settings; the option is named
   "Allow client class creation" or similar). Until then anyone with the site's public keys can create new, unrelated
   classes and rows in the database. It does not open bookings, accounts or the owner role. Afterwards
   `npm run check:backend` should print 63 passed, 0 failed.
2. The owner login is a placeholder email (`owner@dogwalking.example`) with a generated password in
   `.credentials.local.json`. Change the email to the real one (dashboard, `_User` row, both `username` and `email`,
   lower case) and keep the password somewhere safe. Until the email is real, a password reset is not possible.
3. Put the site online (not done here, on purpose) and try it once in a real browser: no browser was used in this step.

Not done: no deploy of the front end, no dev or preview server started on this day, no git commands.
Backend end: 2026-12-15T12:32:22Z
