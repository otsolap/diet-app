# Design

Diet app is a dark, English UI. Pages share one header, footer, and mobile chrome from `app/layout.tsx`. Most signed-in and search pages use `PageMain` in `src/components/page/page-frame.tsx`, which applies the page frame in `app/foods/foods.module.css`.

## Look

Body text is cream on dark green. `src/styles/global.css` sets `color-scheme: dark`, `--color-white` text, and `--color-primary-dark` background.

Headings and labels use Hind Guntur. Body text uses Poppins. Those families are set in `src/styles/partials/variables.css` and `src/styles/partials/typography.css`. Font files load from `@fontsource` in `app/layout.tsx`.

Primary actions use the copper secondary color. Secondary actions use the teal tertiary color. Button tokens live in `src/styles/partials/variables.css`. The shared button is `src/components/button/button.tsx`.

Brand colors are CSS custom properties in `src/styles/partials/variables.css`:

- Primary, dark green: `--color-primary` `#325b44`, `--color-primary-dark` `#0c382f`, `--color-primary-semidark` `#1b4336`, `--color-primary-light` `#77907e`
- Secondary, copper: `--color-secondary` `#b86e34`, `--color-secondary-dark` `#7c4320`, `--color-secondary-semidark` `#994e25`, `--color-secondary-light` `#e4c4a8`
- Tertiary, teal: `--color-tertiary` `#4e7488`, `--color-tertiary-dark` `#2f4a5a`, `--color-tertiary-light` `#8aabba`
- Text: `--color-white` `#f6f1ea`, `--color-black` `#0c382f`

## Style files

- `src/styles/global.css` — imports the partials and sets the page shell
- `src/styles/partials/variables.css` — brand colors, fonts, spacing, button tokens
- `src/styles/partials/screens.css` — screen widths: xs `520px`, sm `640px`, md `768px`, lg `1024px`, xl `1280px`
- `src/styles/partials/breakpoints.css` — layout and container widths, including `--container-desktop` `90rem`
- `src/styles/partials/typography.css` — heading and body type

Component styles live next to the component as CSS Modules. Shared CSS writing rules stay in the user CSS skill. This file records this app's look, paths, and layout.

## Layout

The header is sticky. Below `768px`, the header shows the menu button, the Diet app title, and Sign in or the signed-in email and Log out. The slogan and the primary link row stay hidden. The page keeps bottom padding so the fixed bottom bar does not cover content.

From `768px`, the header shows the title, the slogan "Search foods. Save meals.", and a primary nav: Search, Ingredients, Meals, Days, Calendar, TDEE. The signed-in email and Log out, or Sign in, sit on that nav row. The footer appears from `768px` and stays hidden on smaller screens. From `1280px`, the title and primary links grow.

Page content uses a column with a max width of `--container-desktop`.

## Navigation

`src/lib/site.ts` holds the main links. Search stays current on `/ingredients` and `/ingredients/{id}`. Ingredients stays current on `/saved-ingredients` and `/portions/{id}`. Meals and Days stay current on their detail pages.

The menu button opens a right-side dialog labeled Menu. The dialog lists the six main links plus About, then Sign in or the signed-in email and Log out. Escape, Close menu, the backdrop, and a menu link close it. Focus returns to the menu button.

Below `768px`, a fixed bottom bar labeled Mobile shows five links: Search, Ingredients, Meals, Days, Calendar. TDEE, About, Sign in, and Log out stay in the menu. The current bottom-bar link uses `--color-secondary-light` and a mark under the label.

## Page behavior

Writes are HTML form posts. A signed-out visitor can read search and food pages. Save stays disabled and points to Sign in. Private pages send a signed-out visitor to `/login?error=signedout`.

Food lists group rows and show kcal. Meal, day, and calendar pages show calorie totals. The footer credits Fineli and CC BY 4.0.
