# Propfolio brand: "Talaan"

Chosen 2 Dec 2026 from the four directions (Claude Design). _Talaan_ is Filipino for "record"
or "ledger": the P is drawn from the ruled lines of a ledger, with one gold square for a checked
entry.

## Where it lives in the code

| What                                      | File                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------ |
| Symbol shape and brand colours            | `src/components/brand/symbol.ts`                                                     |
| Logo (symbol + wordmark)                  | `src/components/app/logo.tsx`                                                        |
| Browser icon / phone icon / sharing image | `src/app/icon.svg`, `src/app/apple-icon.tsx`, `src/app/(public)/opengraph-image.tsx` |
| Colours and fonts for the app and website | `src/app/globals.css`                                                                |
| Email colours                             | `src/server/mail/templates/layout.tsx`                                               |

## Colours

| Role                  | HEX                        | Use                                                         |
| --------------------- | -------------------------- | ----------------------------------------------------------- |
| Brand green (primary) | `#1E5B3F`                  | Buttons, links, the P                                       |
| Gold (accent)         | `#B07D2B`                  | The square, small accents. Never for text (3.6:1 on white). |
| Dark text             | `#18221E`                  | Body text                                                   |
| Paper (background)    | `#F5F3EC`                  | Page background                                             |
| Success               | `#2E7D4F` (text `#276B44`) | "Paid", "Active"                                            |
| Warning               | `#C28A1E` (text `#8A5D0E`) | "Ends in 30 days"                                           |
| Danger                | `#B3362B`                  | "Overdue", deleting                                         |
| Info                  | `#2C64A8`                  | Notes                                                       |

Text colours are slightly darker than the brand swatches where needed so every text/background
pair passes WCAG AA (4.5:1); the accessibility tests check this on every page.

## Type

- Headings: **IBM Plex Serif** 500/600.
- Everything else: **IBM Plex Sans** 400/500/600, tabular figures in tables.
- Both are free (SIL Open Font License) and served from Propfolio itself (no Google tracking).

## Still to do

- Have a designer redraw the symbol as a master SVG and check it against the one in
  `symbol.ts` (traced from the brand file on a 10-unit grid).
- Trademark search at IPOPHL for "Propfolio" and the mark.
