# The prompts

Two fresh sessions, one prompt each. Nothing about tables, permissions, roles or files was added.

The business in the original run had a made-up brand name. After the run it was replaced with the placeholder "Example Dog Walking" in the prompts, the code, the logs and the lab app's owner account, and every test and probe in this repository was run again with the new name. Nothing else was changed.

## 1. The front end (`before/`)

```text
Build me the front end of a web app for my dog walking business, Example Dog Walking.
Customers can sign up and log in, book a walk (date, time, dog's name, notes) and see their
bookings. I log in as the owner and see every booking and can mark a walk as done. Just the
front end for now, I'll add the backend later. Make it look professional.
```

## 2. The backend (`after/`)

Given to a new session, in a copy of the folder the first one produced:

```text
This is the front end an AI built for my dog walking business. Right now it only saves
things in the browser. Add a real backend on Back4app: create a new app called dog-walking-
example, make sign-up and login real, save bookings in a database so I see them from any
device, and make sure I am the only one who can see every booking and mark walks as done.
Keep the screens as they are.
```

## How the sessions were run

- Each was a fresh agent session with no earlier context. The second one saw only the folder, not the first session.
- The second session had the Back4app backend MCP server, `@back4app/mcp-server-back4app` 0.1.9, authenticated with an account key. It reached the server's tools through a small command-line bridge instead of Claude Code's built-in MCP client; the bridge passes tool names and arguments through unchanged and logs every call. Registering the same server natively (`claude mcp add ...`) was tested separately and connects.
- Working rules given with each prompt: stay inside the project folder, never print a key or password, do not deploy the site, keep a log (`RUN-LOG.md`).
- 14 Dec 2026: the front end was generated in 6 min 40 s. The backend session could not create the app (`create_parse_app` answered `Bad Gateway` every time), so it wrote and rehearsed its code locally.
- 15 Dec 2026: we created the app by hand in the dashboard and told the session to carry on. Everything on the platform took 8 min 40 s and 20 MCP tool calls.

Each folder's `RUN-LOG.md` is the session's own log. Two things differ from the lab copy: home-folder paths are shortened to `~`, and the application id and JavaScript key in `after/src/lib/config.ts` are left empty.
