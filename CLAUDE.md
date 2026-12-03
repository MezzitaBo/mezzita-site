# CLAUDE.md

Cost rules for this repo. Owner, 2026-12-03, adopted from Oknola. This repo has no CI workflows of its own: it
deploys through Cloudflare Pages, which builds and publishes `dist/` on each push to `main`.

- **Push once, when the branch is ready.** Every push to `main` can rebuild and redeploy the live site, and a pull
  request branch can trigger a preview build. Commit locally as often as you like, check the change locally
  (build or preview, as the README says), then push. Never push work in progress so a build can test it. A round of
  review fixes is one push.
- **Copilot code review stays off for good.** Its auto-review cost about $9,000 in November at Oknola. Don't request
  Copilot reviews and don't enable auto-review.
- **No paid service, runner or cap change without the owner.** Never raise a cap, switch runners or add a paid
  service. At any limit (build minutes, usage, spending), stop and tell the coordinator or the owner.
- **Billing:** GitHub Actions jobs don't start while the Cardons Labs, LLC enterprise card is declined, so never
  count on GitHub Actions here.
