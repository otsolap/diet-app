# Diet app

Diet app is a nutrition app for searching foods, saving meals, and planning days. Food data comes from [Fineli](https://fineli.fi/), the Finnish national food composition database.

The live app is at [diet-app-blond.vercel.app](https://diet-app-blond.vercel.app/).

## Roadmap

- [x] Next.js + TypeScript starter
- [x] Local Docker Postgres
- [x] Deploy to Vercel
- [x] Authentication (invite-only / email)
- [x] Protect private pages
- [x] Fineli food data in Postgres
- [x] Food search and detail pages
- [x] Save ingredients
- [x] Create meals from saved ingredients and portions
- [x] Day plans for breakfast, lunch, dinner, and supper, with calorie totals
- [x] Calendar week plan
- [ ] Add TanStack Query
- [ ] Polish and public launch

## Food data

The app stores Fineli basic package 1 in Postgres. Git does not store the package.

Download basic package 1 from the [Fineli open data page](https://fineli.fi/fineli/en/avoin-data). Open that page in a browser. Choose "Basic package 1". The browser downloads a zip. The current package is release 20.

Save the zip here, and leave it zipped:

`data/fineli/Fineli_Rel20.zip`

Rename the file if the browser used another name. Git ignores it.

Load the local database once:

```bash
npm run fineli:import
```

The command reads `DATABASE_URL` from `.env`. It unzips the package in a temporary folder, loads Postgres, and deletes that folder. When a new package arrives, save it with the same file name and run the command again.

To load the production database, copy `DATABASE_URL` from the Vercel project settings. Run the same command with that URL. Do not save the production URL in the project.

```bash
DATABASE_URL='paste-the-production-url' npm run fineli:import
```

Search is at `/ingredients`. One food is at `/ingredients/{id}`. Both pages are public. Search matches English, Finnish, and Swedish names, and a Fineli food id. Results use the English name. Values are per 100 g. The package stores energy in kJ. The pages show kcal as kJ divided by 4.184. Search needs the Fineli import. Without it, the page says that food data is not loaded.

A signed-in search also lists that user's matching portions on the first result page. A signed-in user can save a food from search or from the food page, and can create a named portion with a gram weight.

Food data: Finnish Institute for Health and Welfare, [Fineli](https://fineli.fi/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Saved foods

`/saved-ingredients` lists the signed-in user's saved foods and portions. A saved food uses 100 g. A portion uses its gram weight. The user can remove a saved food or a portion from that list. A portion that is in a meal cannot be removed until it leaves the meal.

One portion is at `/portions/{id}`. That page shows calories and macros for the portion weight. The user can rename the portion, change the grams, or remove it.

## Meals

`/meals` lists the signed-in user's meals. The user can create a meal with a name. One meal is at `/meals/{id}`.

A meal can include saved foods and portions. A saved food counts as 100 g. Quantity is a whole number from 1 to 99. The meal page shows each line and the calorie total. The user can rename or delete the meal.

## Day plans

`/days` lists the signed-in user's day plans. One day plan is at `/days/{id}`.

A day plan has breakfast, lunch, dinner, and supper. Each slot can hold one or more saved meals. The page shows slot totals and a day calorie total. If the user has saved a daily calorie goal on TDEE, the page compares the day total with that goal.

## Calendar

`/calendar` places day plans on dates. The page has day, week, and month views. The week starts on Monday.

The user can place or change a day plan on a date, clear a date, copy a placed day to another date, or repeat a placed day across a date range, extra dates, or both. Repeat cannot cover more than 366 days. The week view totals the placed days and can compare that total with the saved daily calorie goal.

## TDEE

`/tdee` estimates daily calories from metric inputs. Leave body fat empty to use Mifflin-St Jeor. Enter body fat to use Katch-McArdle. The user can save the result as the daily calorie goal, or save the result minus 300 kcal or 500 kcal.

## Access

`/` sends a signed-out visitor to `/login` and a signed-in visitor to `/saved-ingredients`.

These pages stay open without a session: `/about`, `/login`, `/setup`, `/ingredients`, `/ingredients/{id}`, and `/invite/{token}`. Other pages redirect to `/login?error=signedout`. Private API routes return 401 without a session.

`/foods` redirects to `/ingredients`. `/foods/{id}` redirects to `/ingredients/{id}`. `/saved` redirects to `/saved-ingredients` when a session is present, and to `/login?error=signedout` otherwise.

`/setup` works only while the database has no users. After that, it redirects to `/login`. `/invite` is for the owner account.

## Prerequisites

- [Node.js](https://nodejs.org/) 26 LTS
- npm
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)

Copy `.env.example` to `.env` before the first start. Replace each `change-me` value. Docker Compose reads the Postgres settings from `.env`.

## Dev session

A dev session starts Docker and the Next.js dev server.

Open Docker Desktop first. Postgres does not start while Docker Desktop is closed.

From this folder:

```bash
npm install
docker compose up -d
npm run dev
```

`docker compose up -d` starts Postgres. The container name is `diet-app-postgres`. It listens on `127.0.0.1` and the port in `POSTGRES_PORT`. The default port is `5432`.

`npm run dev` starts the app at [http://localhost:3000](http://localhost:3000).

Stop Postgres with:

```bash
docker compose stop
```

| Command                | What it does                 |
| ---------------------- | ---------------------------- |
| `docker compose up -d` | Start Postgres               |
| `docker compose stop`  | Stop Postgres                |
| `npm run dev`          | Start the development server |
| `npm run lint`         | Run ESLint                   |
| `npm test`             | Run unit tests once          |
| `npm run test:watch`   | Re-run unit tests on change  |
| `npm run test:e2e`     | Run Playwright browser tests |
| `npm run build`        | Create a production build    |
| `npm run start`        | Serve the production build   |

## Tests

Unit tests use Vitest. They cover nutrition math, meals, portions, day plans, calendar helpers, TDEE, auth helpers, request routing, and Fineli reimport.

Most unit tests do not need Postgres. The Fineli reimport test uses `DATABASE_URL` and needs Postgres. Start Postgres before `npm test` when you run the full suite.

```bash
docker compose up -d
npm test
```

`npm test` runs the suite once and exits. Use `npm run test:watch` while you edit.

Browser tests use Playwright and Chromium. Start Postgres first, then run:

```bash
docker compose up -d
npx playwright install chromium
npm run test:e2e
```

Playwright builds the app, starts the production server, and seeds one test food. The seed uses `DATABASE_URL` from `.env`. The tests cover public search, sign-in, saved foods, portions, meals, day plans, TDEE, the calendar, and navigation.

GitHub Actions runs lint, unit tests, and Playwright on every pull request and on pushes to `master`. The workflow uses a Postgres service container. It does not use paid Vercel features.

The app reads `DATABASE_URL` from `.env`.

## Accounts

Sign-in is invite-only. People choose an email and a password. A password needs at least 12 characters. The app does not send email.

Set `AUTH_SECRET` to a long random value. Set `AUTH_BOOTSTRAP_EMAIL` to the owner email. Add both on Vercel for Production and Preview.

Open `/setup` once and create the owner password. Only that owner can open `/invite` and create a link for another email. An invite link works for 7 days.

The app creates its tables on the first visit.

## License

The application code is [MIT](LICENSE). Copyright (c) 2026 [Otso Lappalainen](https://varangianventure.com/).

The Fineli food data is not part of that license. Food data: Finnish Institute for Health and Welfare, [Fineli](https://fineli.fi/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
