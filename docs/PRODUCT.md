# Product

Diet app is a nutrition app for searching foods, saving meals, and planning days. Food data comes from Fineli, the Finnish national food composition database. The live site is https://diet-app-blond.vercel.app/.

The UI is in English. Search results use the English food name. Values on search and food pages are per 100 g. The app shows energy as kcal.

## Who it is for

A signed-in person keeps a private library of saved foods, portions, meals, day plans, a calendar, and one daily calorie goal. Search and food detail stay public. Accounts are invite-only.

`/` sends a signed-out visitor to `/login` and a signed-in visitor to `/saved-ingredients`.

## Features

- **Search.** `/ingredients` searches English, Finnish, and Swedish names, and a Fineli food id. One food is at `/ingredients/{id}`. A signed-in search also lists that user's matching portions on the first result page.
- **Saved foods and portions.** A signed-in user can save a food from search or the food page, and can create a named portion with a gram weight. `/saved-ingredients` lists that user's saved foods and portions. One portion is at `/portions/{id}`.
- **Meals.** `/meals` lists the signed-in user's meals. One meal is at `/meals/{id}`. A meal can include saved foods and portions. Quantity is a whole number from 1 to 99. The meal page shows each line and the calorie total.
- **Day plans.** `/days` lists day plans. One day plan is at `/days/{id}`. A plan has breakfast, lunch, dinner, and supper. Each slot can hold one or more saved meals. The page shows slot totals and a day calorie total, and can compare that total with the saved daily goal.
- **Calendar.** `/calendar` places day plans on dates. It has day, week, and month views. The week starts on Monday. The user can place, change, clear, copy, or repeat a placed day. Repeat cannot cover more than 366 days.
- **TDEE.** `/tdee` estimates daily calories from metric inputs. Empty body fat uses Mifflin-St Jeor. Entered body fat uses Katch-McArdle. The user can save the result as the daily goal, or the result minus 300 kcal or 500 kcal.
- **Accounts.** `/setup` creates the owner once. After that, only the owner opens `/invite` and copies a link. `/invite/{token}` lets the invited person set a password. The app does not send email.
- **About.** `/about` is public.

## What it does not do

- It does not offer public signup. New accounts need an invite.
- It does not send email. The owner copies the invite link.
- It does not keep a food diary of what the user ate. Day plans and the calendar place saved meals on dates.
- It does not take imperial TDEE inputs.
- It does not ship the Fineli zip in git. Search needs the local import.
- It does not use TanStack Query. That item is still open on the README roadmap.
- It is not a public launch. Polish and public launch are still open on the README roadmap.

Setup, local run, and tests stay in `README.md`. The session gate and meal ownership stay in `docs/SECURITY.md`.
