# AGENTS.md

For an AI agent (or a developer in a hurry) working in this repository. Everything here was run on
14 and 15 December 2026 against a Back4app Free-plan app with MCP server `@back4app/mcp-server-back4app` 0.1.9.
It is one run of two prompts; treat the numbers as what happened once.

## What this repository is

The same booking site twice. `before/` is a front end that was asked for without a backend, on purpose: it
keeps accounts and bookings in the browser. `after/` is that project connected to a Back4app backend
(`after/cloud/main.js`, five functions). `probe/` holds the checks. Of the 22 source files in `before/src`,
15 are unchanged in `after/`, 6 were edited and 1 was deleted; 4 files were added. `README.md` lists them.

## Doing the same to another front end

This is what the session did here, not a recipe that was tested on other projects.

1. Find where the data lives: `grep -rl "localStorage" src`. Here it was one file, `src/lib/api.ts`.
2. Keep that file's exported function names and return shapes, and replace the bodies with calls to the backend.
3. Leave the screens alone. Here six of seven did not change; the login page lost its built-in owner login.
4. Put every rule about who may see what in Cloud Code, behind a session. Close the tables to clients.
5. Decide roles on the server. Refuse any extra field at sign-up, so a request cannot claim a role.
6. Keep a fake backend for unit tests (`after/src/test/fakeBackend.ts`) and check the real one separately.

If the front end already talks to a server of its own, this repository does not apply: nothing here was
tested against that case.

## Steps that need a person

- **Creating the app.** `create_parse_app` answered `Bad Gateway` on 122 of 122 calls in our runs, and the
  dashboard form has a human check. Try it once; if it fails, ask the person to create the app
  (Dashboard → New App → Build your Backend) and tell you its name.
- **Keys.** The person copies `after/.env.example` to `after/.env` and fills it in from App Settings →
  Security & Keys. Never print `B4A_MASTER_KEY`, never commit `.env` or `.credentials.local.json`, and never
  give a secret a name that starts with `VITE_`: Vite puts those in the built site.
- **An account key for the MCP server.** It reaches every app on the account. Ask before using one, and only
  on an account with no production apps.
- **Client Class Creation.** App Settings → Advanced Options. On the Free plan the page asked for an upgrade
  before it could be switched off. Changing plan costs money: the person decides.
- **Hosting the site and a real owner email.** Not done here.

## Set up on an app that already exists

1. Create the `Booking` table, close `_User`, `_Role` and `_Session`, create the owner account and the
   `owner` role. `after/RUN-LOG.md` has each request under "What is left to do".
2. Deploy `after/cloud/main.js` as Cloud Code: the MCP tool `deploy_cloud_code_files`, or Dashboard →
   Cloud Code → Upload → Deploy.
3. Prove the code is live with a request, not with the deploy message:

```bash
curl -s -X POST https://parseapi.back4app.com/functions/me -H "X-Parse-Application-Id: $B4A_APP_ID" -H "X-Parse-JavaScript-Key: $B4A_JS_KEY" -H "Content-Type: application/json" -d '{}'
```

`{"code":209,"error":"Please log in to continue."}` means live. `{"code":141,...}` means not deployed.

4. Build the site with the app's two public values:

```bash
cd after && npm ci && VITE_PARSE_APP_ID=$B4A_APP_ID VITE_PARSE_JS_KEY=$B4A_JS_KEY npm run build
```

## Verify with ordinary sessions, never the master key

Three checks, all with the public JavaScript key and user sessions. Needs Node.js 22+. Put the owner login in
`after/.credentials.local.json` (see `after/.credentials.example.json`).

Unit tests, against the in-memory fake backend:

```bash
cd after && npm test
```

The outside probe, 39 requests and file checks against the live backend and the built site:

```bash
node probe/probe.mjs --env after/.env --credentials after/.credentials.local.json --dist after/dist
```

The two-device probe. Copy `probe/after-probe.test.ts` into `after/src/lib/` and `probe/vitest.probe.config.ts`
into `after/`, then, from `after/` and with absolute paths in place of the two placeholders:

```bash
VITE_PARSE_APP_ID=$B4A_APP_ID VITE_PARSE_JS_KEY=$B4A_JS_KEY OWNER_CREDENTIALS=<path to .credentials.local.json> LEFTOVERS=<path to probe/leftovers.json> npx vitest run --config vitest.probe.config.ts --reporter=verbose
```

Without that config the project's own test settings replace the app id with a test value and sign-up fails
with "Something went wrong."

Then delete what the probes created. This is the only script that sends the master key:

```bash
node probe/cleanup.mjs --env after/.env
```

## Success criteria

- `npm test` in `after/`: 16 passed.
- Outside probe: `38 passed, 1 failed` on a Free-plan app, the failure being
  `[anonymous] create a brand-new table by writing to it`. Any other FAIL line is a real problem.
- Two-device probe on a database with no other bookings: `"ownerOnAnotherDeviceSees": 1` and
  `"afterEditingRoleInStorage": "refused: ..."`.
- The built site contains the app id and no owner password and no master key (the probe's `[bundle]` checks).

## When something fails

| Answer | Meaning | What to do |
|---|---|---|
| `MCP error -32603: Back4App API error: Bad Gateway` on `create_parse_app` | app creation is failing | ask the person to create the app |
| `{"code":142,"error":"customer is required"}` on a direct write to `Booking` | required fields are checked before permissions | send a complete row; the real answer is code 119 |
| `{"code":142,"error":"Sign-up only takes a name, an email and a password."}` | the sign-up carried an extra field | expected: this is the server refusing `role` |
| `{"code":141,"error":"Invalid function: ..."}` | Cloud Code is not deployed | deploy, then ask again |
| `localStorage.clear is not a function` in tests on Node 25 | Node ships a partial storage of its own | use the in-memory stand-in in `src/test/memoryStorage.ts` |

## Ask first

Before using an account key, before anything on an account that holds production apps, before deleting
data other than the probes' own leftovers, and before any change that costs money.

## Clean up

Run `probe/cleanup.mjs`, ask the person to delete the account key (Account Settings → Account Keys), and
remove the server from Claude Code with `claude mcp remove back4app-backend`. The site keeps working: it
never uses the account key.

## Limits

No email verification, password reset or rate limiting is set up, the owner account uses a placeholder
email, and the site is not hosted anywhere.
