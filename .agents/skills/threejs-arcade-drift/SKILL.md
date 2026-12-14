---
name: threejs-arcade-drift
description: Build and iterate on a 3D arcade drift racer using Three.js, Vite, Web Audio, AI rivals, tilt steering, and AWS Amplify auto-deploy.
---

# Three.js Arcade Drift Skill

## Project Architecture
- `index.html`: Entry page, HUD markup, and jumbo touch control buttons (`#touch-ui`).
- `style.css`: HUD layout, badges, boost bar, and responsive spacing.
- `game.js`: Three.js scene, spline track and guardrails, AI rivals, drift/boost physics, synthesized Web Audio engine/tire screech, and render loop.
- `controls.js`: Hybrid input handler using phone tilt (`deviceorientation`) with landscape/portrait orientation support and touch buttons, automatically hiding on physical keyboard (`e.isTrusted`) input.
- Bundled via Vite (`npm run dev` with `--host` for mobile testing; `npm run build` outputting to `dist/`) and deployed automatically via GitHub + AWS Amplify.

## Editing Guidelines
- Keep changes focused on the specific file needed (`@game.js`, `@controls.js`, `style.css`, or `index.html`) to save context and API tokens.
- Avoid adding `<script type="importmap">` pointing to `./node_modules` when bundling with Vite for production.
- Preserve responsive `clamp()` sizing on `#touch-ui` buttons and `e.isTrusted` keyboard detection.
- Always test with `npm run build` after making changes.
