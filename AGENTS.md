# Project Rules for Codex

## Hosting & Architecture (Strict)
- **Zero Build Tools:** Never introduce `package.json`, `npm`, `node_modules`, Webpack, Vite, or TypeScript. This game runs directly on static GitHub Pages.
- **Entry Point:** Keep `index.html` in the root folder and use relative paths (`./main.js`, `./styles.css`) so GitHub Pages subpath URLs (`username.github.io/repo-name/`) never break.
- **External Libraries:** Load libraries only via reliable HTTPS CDNs (such as jsDelivr). Do not rely on external image or audio URLs that could 404—generate all graphics and Web Audio sounds procedurally in code.

## Target Devices & Controls
- **Primary Target:** Xbox Series X Microsoft Edge browser at 1920x1080 (60fps) and mobile touch browsers.
- **Xbox Controller Support:** Always maintain standard Gamepad API (`navigator.getGamepads()`) support with deadzone filtering (0.15) on analog sticks.
- **Audio Unlock:** Ensure Web Audio API contexts resume cleanly on the first button press, tap, or click.

## Debugging & Workflow
- **On-Screen Error Catching:** Always keep a toggleable Debug HUD (and `window.onerror` / `unhandledrejection` catcher) so errors are visible on an Xbox screen without DevTools.
- **Incremental Changes:** When adding new features, preserve all existing working mechanics, UI menus, and controller mappings unless explicitly asked to change them.
