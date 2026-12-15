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
