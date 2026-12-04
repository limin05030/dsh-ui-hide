# dsh-ui-hide

[![Listed on dsh-plugin.org](https://dsh-plugin.org/badges/listed.svg)](https://dsh-plugin.org/plugins/limin05030/dsh-ui-hide)

[中文](https://github.com/limin05030/dsh-ui-hide/blob/main/README.md) · [English](README.en.md)

Hide every DSH interface element with one shortcut and leave only the background; press the same shortcut again to restore it.

## Install

- In the app: **Settings → Plugins** (plugin hub), search for `dsh-ui-hide`;
- CLI: `dsh plugin --profile web add dsh-ui-hide` (the Desktop app can also install it from **Settings → Plugins**);
- Local development: point `plugin_manager` `install_bundle` at this directory (it installs a link, so edits apply after a window refresh).

After the first launch, check the shortcut in **Settings → Interface hide** (desktop default `Ctrl + Alt + H`).

## Usage

- **Hide / restore**: desktop default `Ctrl + Alt + H` (`Cmd + Alt + H` on macOS). The command is registered with
  the host shortcut service, so you can record a new combination from **Settings → Interface hide** with the
  “Change” button (Esc cancels, Backspace clears), or manage it in **Settings → General → Shortcuts** — both
  paths write the same host shortcut configuration. If the default combination conflicts with another plugin,
  registration falls back to `Ctrl + Alt + Shift + H` and then `Ctrl + Alt + J`; the effective keys are shown in
  the settings page.
- **Background only**: while hidden, `<html>` carries `data-dsh-ui-hidden` and every node under `#root` and
  `<body>` is set to `visibility: hidden`, except background layers (fixed position, negative z-index, covering
  the viewport). Layout, scroll offsets, editor contents and React state stay untouched, so the interface comes
  back exactly as it was; approvals, questions and dialogs that arrive while hidden are hidden too and appear
  normally after restoring. While hidden the whole window is a drag area by default: press anywhere and drag to
  move the window (the area steps aside while the password gate is open, so its buttons stay clickable). With
  “Click to restore” enabled the window body becomes clickable and only the top 40px stays draggable. The gate
  carries its own colors and is not affected by themes or glass effects.
- **Stay hidden after restart**: enable it in **Settings → Interface hide**. It keeps the **state you quit in**:
  hidden stays hidden on the next launch, visible starts visible. The host stores the state in
  `~/.dsh/dsh-ui-hide/state.json` (DSH Desktop binds a random loopback port on every launch, so browser storage
  is not a dependable place for it).
- **Unlock password**: set or clear it in the same settings page. Once set, the shortcut opens a centered password
  dialog instead of restoring the interface; the host verifies the password with scrypt and the browser only
  learns “set or not”. Five wrong attempts lock entry for 30 seconds with a countdown. The prompt closes itself after 30 seconds without keyboard or pointer input,
  returning to the hidden state.
- **Lockout fallback**: while hidden the plugin listens for the keyboard itself and prefers **only the shortcut you
  configured**; if that combination cannot fire (unbound, flagged as conflicting or reserved, or the shortcut
  service is not loaded), it falls back to the built-in `Ctrl + Alt + H` on desktop Windows/macOS. Web and Linux
  have no built-in default, so they temporarily enable click-to-restore instead — never a silent lockout.
- **Host-verified password**: the password is not compared in the browser; it is sent to the plugin's host half.
  If that half is unavailable (verification endpoint unreachable), the gate says “cannot reach the plugin host”
  and offers a **Show the interface anyway** button — skipping the password is your explicit click, never a silent
  bypass.
- **Click to restore**: enable it in **Settings → Interface hide**. While hidden, clicking the window restores the
  interface exactly like the shortcut; only the top 40px stays a drag area, so full-window dragging is available
  with this switch off.
- **Any key to restore**: enable it in the same settings page. While hidden, pressing any key restores the
  interface (modifier-only presses do not count) exactly like the shortcut; when the password gate is open the
  keys type into it instead of re-triggering.
- **Idle auto-hide**: enable it in the settings and choose **1–60 minutes** (default 5). After that long without
  mouse or keyboard activity the interface hides itself; restoring works exactly like the shortcut (password
  first when one is set). The **Count AI output as activity** switch keeps streaming output from counting as idle
  time. Auto-hide counts as hidden: with “Stay hidden after restart” on, quitting while auto-hidden keeps it
  hidden on the next launch.
- **Forgot the password**: quit DSH, delete `~/.dsh/dsh-ui-hide/state.json`, then start again (the password is
  removed too).

## Layout

| File | Purpose |
| --- | --- |
| `lib/index.js` | Host half: `/dsh-ui-hide/*` routes, state file, password verification |
| `lib/client.js` | Browser half: hide engine, shortcut, unlock gate, settings page |
| `cordis.patch.yml` | Bundle patch (one host plugin row) |

## Known limitations

- The password is a privacy screen, not a security boundary: anyone who can edit files can reset it as described
  above; when the host half is unavailable the gate offers one explicit “Show the interface anyway” action.
- If the host routes are unavailable, hiding and restoring still work, but “stay hidden after restart” and
  password verification stop working and the settings page reports it.
- While hidden nothing clickable is shown; restoring is possible only through the shortcut or, with a password,
  the gate.
- The minimize / maximize / close buttons in the top-right corner are **Electron native `titleBarOverlay`
  buttons**, not page DOM, so the plugin cannot remove them. While hidden they are turned transparent together
  with the title-bar fill (visually gone but still in place and still clickable; clicking the corner by accident
  can still close the window). This depends on the desktop preload's probe and may stop working after a DSH
  change (the buttons would simply become visible again). Removing them for real requires a change in the DSH
  desktop app (Electron main process), which is outside a plugin's reach.

## Listing statement

This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display plugin
information on that site.
