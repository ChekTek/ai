---
name: test-web
description: "Test a website, web app, or web-based desktop renderer with Playwright CLI. Use for background browser interaction, UI verification, screenshots, console inspection, and network debugging."
compatibility: "Requires Node.js and the installed playwright-cli command."
---

# Test Web

Use `playwright-cli` to test the requested UI in a headless background browser.

## Setup

```bash
if ! command -v playwright-cli >/dev/null 2>&1; then
  npm install --global @playwright/cli@latest --ignore-scripts --no-audit --no-fund
fi
```

Choose the browser from, in order:

1. The user's request.
2. Project tests, documentation, configuration, or target platform.
3. Chromium by default.

Use `webkit` for an explicit WebKit, Safari, WKWebView, or WebKitGTK target.
Use `chrome` for Chromium/WebView2. Install the selected browser if needed:

```bash
playwright-cli install-browser <webkit|chromium>
```

## Inspect

1. Run `git status --short` and preserve unrelated changes.
2. Find the existing dev/test command, URL, browser configuration, and ignored
   artifact directory. Do not assume a framework or port.
3. If this is a Tauri project, read
   [references/tauri.md](references/tauri.md) before testing.
4. Reuse an existing server. Otherwise start only the web dev server, and
   record its PID and log:
   ```bash
   nohup <dev command> > <artifact-dir>/dev.log 2>&1 & echo $! > <artifact-dir>/dev.pid
   ```
   Read `dev.log` for the URL and for server errors.

## Test

Use a short project-specific session name on every command:

```bash
playwright-cli -s=<session> open <url> --browser=<chrome|webkit>
playwright-cli -s=<session> find <text>
```

Serve a local HTML file over `http://127.0.0.1`.

Do not pass `--headed` or open `playwright-cli show`. Prefer roles, test IDs,
and `find` results over CSS selectors or coordinates. A full `snapshot` of a
page with a table or long list is large: use `find` or role locators in
`run-code` instead, and take a `snapshot --depth=6` only when the page is small.

```bash
playwright-cli -s=<session> run-code --filename=<artifact-dir>/<flow>.js
```

```js
// One function expression. Do not put a semicolon after the last brace.
async (page) => {
  await page.getByRole("button", { name: "Save" }).click();
  await page.waitForTimeout(500);
  return page.evaluate(() => location.search);
}
```

Use single commands only for one-off checks.

For each flow:

1. Find the relevant elements with `find` or role locators.
2. Perform the smallest interaction sequence.
3. Verify visible text, values, and state.
4. Check failures:
   ```bash
   playwright-cli -s=<session> console error
   playwright-cli -s=<session> requests
   ```
5. Capture a screenshot when layout matters or as failure evidence. Save it in
   the ignored artifact directory. Capture it with a call that returns only
   after the file exists: `await page.screenshot({ path })` in a `run-code`
   script, or `screenshot --filename=<file> && test -f <file>`. Read it in a
   later tool call, never in the same batch: calls in one batch run in
   parallel, so the file does not exist yet.

### Screenshots you read

- Capture JPEG, not PNG: `page.screenshot({ path, type: "jpeg", quality: 80 })`.
- Read a maximum of 3.5 MB of images in one conversation.
- Pi shrinks images larger than 2000 px. Capture a taller page in parts:
  `clip: { x: 0, y, width, height: 2000 }` with `fullPage: true`.

Use `route` for HTTP mocks. Close the browser when finished:

```bash
playwright-cli -s=<session> close
```

Stop only a server that this run started. A package manager script starts
child processes, so stop the process that listens on the port and its parent,
then make sure that the port is free:

```bash
for pid in $(lsof -t -iTCP:<port> -sTCP:LISTEN); do
  kill "$pid" "$(ps -o ppid= -p "$pid")"
done
lsof -iTCP:<port> -sTCP:LISTEN || echo "port <port> is free"
```

Report the browser, URL, tested flows, failures, artifacts, and any limits of
the browser approximation.
