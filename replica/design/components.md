# Components

All built once in `app/css/app.css`.
Icons: Lucide (ISC), inlined as SVG paths. No assets from the original.

Button
  variants  primary, secondary, ghost, danger; icon-only (44px square)
  sizes     md 44px (touch), sm 36px
  states    default, hover, active, focus-visible (2px accent ring, 2px offset), disabled
  tokens    primary: bg accent, text on-accent, radius md, 16/600
  a11y      <button>; icon-only has aria-label

Tab bar
  5 tabs: Shop, Meals, Lists, Bills, More
  states    active (accent text + soft pill), inactive (text-muted)
  a11y      <nav> with links, aria-current="page"

Item row (grocery | checklist | bill | product)
  states    default, checked (strikethrough, text-muted), special (badge)
  parts     checkbox 24px, title, meta line, trailing price/qty
  a11y      real <input type=checkbox> with label; row actions are buttons

Store chip
  variants  per store colour (store-1..3, editable), cheapest (filled), plain (outline), no price ("—")
  a11y      text label always present, colour is never the only signal ("Cheapest")

Savings banner
  shown when split saves > $0.00; text + "See split" button

Stepper
  − qty +, min 1, buttons 36px, aria-live on the value

Sheet (modal)
  <dialog> element, bottom sheet on mobile, centred ≤ 480px on desktop
  focus moves to first field, Esc closes, backdrop click closes

Empty state
  icon, one line of what goes here, primary action

Badge
  special (special on special-soft), due soon (warning), overdue (danger), paid (success)

Toast
  bottom, above tab bar, 3s, role="status"
