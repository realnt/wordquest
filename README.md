# Word Quest · Grade 7, Semester 1

Word Quest helps students learn English vocabulary from the 2024 Shanghai 五四制 Grade 7 curriculum. Six units, 109 missions and 265 vocabulary and expression entries combine short stories, word-building, optional Chinese help, pronunciation and spaced practice.

上海五四制七年级上册英语词汇练习。先闯关理解词义，再隔天主动回忆；按学习状态记录闯关与复习，不设经验值或积分。

## Play

- [Cloudflare Workers](https://wordquest.orbitlab.workers.dev/)
- [GitHub Pages](https://realnt.github.io/wordquest/)

Progress and voice settings stay in your current browser and site. The two sites do not share progress. There is no account or automatic sync.

The source at `main` is **v1.6.0**. The review foundation ([PR #23](https://github.com/realnt/wordquest/pull/23)) is merged: use **Today** or **Review my mistakes** to revisit completed missions. Check each live host separately before assuming a change in GitHub is available there.

## Run locally

Use Python 3 and Node.js 22 (the version used in CI). The site is plain HTML, CSS and JavaScript; it has no application build or backend. Node dependencies are only needed for browser tests.

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Open [localhost:4173](http://127.0.0.1:4173/index.html) from the repository root. To make test saves without touching your regular progress, use a fresh browser profile or test context.

## Check a change

```sh
python3 tests/check_site.py
npm run test:unit

npm install --no-audit --no-fund --package-lock=false
npx playwright install chromium webkit
npm run test:browser
```

Playwright can start the local server itself if it is not already running. The suite uses desktop Chromium and mobile-sized WebKit. Linux WebKit needs system libraries; CI uses `npx playwright install --with-deps chromium webkit` on Ubuntu 24.04. A mobile-sized test does not validate voices on a physical phone.

For a Pages release, check the `publish` job for the approved commit in [GitHub Actions](https://github.com/realnt/wordquest/actions) and smoke-test the live site. For Cloudflare, check the separate Workers Builds run and live URL. PR validation does not publish GitHub Pages and does not prove that a Cloudflare preview or release succeeded.

## Maintainer map

| Need | Start here |
| --- | --- |
| How to make and verify a change | [AGENTS.md](AGENTS.md) |
| Runtime, stored data and acceptance checks | [Technical design](docs/DESIGN.md) |
| Next steps by milestone | [Task checklist](docs/TASKS.md) |
| Durable decisions, shipped baseline and open evidence | [Handover](docs/HANDOVER.md) |
| Curriculum, learning design and writing rules | [Master Blueprint](docs/Master_Blueprint.md) |
| Review roles and historical background | [Collaboration workflow](docs/AI_COLLABORATION.md) · [English development guide](docs/Development_Guide_EN.md) · [中文开发指南](docs/Development_Guide_ZH.md) |

GitHub Issues and PRs own implementation status and acceptance evidence. The Blueprint and development guides retain the original design and release history; use the current technical design and GitHub for today's implementation.
