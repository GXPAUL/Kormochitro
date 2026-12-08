# GitHub Pages deployment

This repository's `.github/workflows/pages.yml` workflow runs on pushes to `main` and can also be started manually from **Actions**. It reconstructs the application source from `source/chunks/`, runs `npm test`, and publishes the static website only if the tests pass.

## One-time setup

1. Open this repository's **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Save the setting.
4. Open the **Actions** tab and confirm that **Test and deploy Kormochitro to GitHub Pages** completes successfully.
5. The published URL will appear in **Settings → Pages**. Expected project URL: https://gxpaul.github.io/Kormochitro/

## Demo safety limits

- This is a public static demo, not a production student-management service.
- Do not enter real student names, IDs, emails, passwords, grades or other personal data.
- Each browser has its own local data. There is no cross-device sync, shared database, server-side authorization or secure identity verification.
- GitHub Pages cannot run an application backend or PostgreSQL.

For real multi-device testing, connect the frontend to a separately hosted backend with proper authentication, authorization and database policies. The bundled SQL is only a schema starter, not production-ready security.
