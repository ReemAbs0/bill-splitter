# Bill Splitter — Phase 1 Spec

## Audience
Roommates / households tracking shared expenses over time — rent, utilities,
groceries, and one-off shared purchases. Not aimed at travel groups,
restaurant-table splitting, or couples' joint finances (though the core model
could extend there later).

## Interaction model
Single device, pass-around. One shared device (phone/tablet/laptop) is used
by whoever is entering an expense at the time. No per-person login or auth —
anyone with access to the device can add expenses or view balances.

## Core value proposition
**Settlement is the main point.** The app's job isn't just to record who spent
what — it's to tell the household the minimum number of payments needed to
zero out all debts (debt simplification), the same problem Splitwise calls
"simplify debts." Given a household with n people and arbitrary pairwise
balances, the app computes a settlement plan with at most n−1 transactions.

## Expense splitting
- **Equal split** is the default — divide a shared expense evenly among
  participants.
- **Custom ratios** are supported for cases where an even split doesn't fit
  (e.g. someone was away and didn't use the AC, or ate less of a group meal).
  Ratios can be expressed as custom per-person amounts or weights.
- Itemized/per-line-item receipt splitting is explicitly **out of scope** for
  this phase.

## Expense timing
Both **one-time** expenses (a single grocery run, a one-off purchase) and
**recurring** expenses (rent, subscriptions, utilities that repeat monthly)
must be supported. Recurring expenses should be enterable once and reused
each cycle rather than re-entered by hand every time.

## Data persistence
**Local browser storage only** (localStorage/IndexedDB) on the single shared
device. No backend, no server, no sync across devices in this phase. This is
a deliberate simplification matching the single-device interaction model —
if the household later wants multi-device access, that's a phase 2 concern.

## Explicitly out of scope (phase 1)
- Multi-currency support
- Per-person accounts/login
- Multi-device sync / cloud backend
- Itemized receipt splitting
- Notifications/reminders
- Payment integration (Venmo/PayPal links, etc.)

## Key screens to design
1. **Household dashboard** — overview of current net balances (who owes the
   household, who is owed), likely the landing screen.
2. **Add expense** — log a new expense: amount, payer, participants, split
   method (equal vs. custom ratio), one-time vs. recurring.
3. **Settle up** — the optimized minimum-transaction payment plan; likely the
   screen people care about most.
4. **Expense history** — a log of past expenses, distinguishing recurring
   entries from one-time ones, with basic edit/delete.

## Chosen visual direction
**Design 2 — "Meter"** (`design-2-meter.html`), selected from the 4 design
exploration mockups. Utility-panel/technical aesthetic: dark LCD-style
readouts for balances, gauge cards per person, a "circuit diagram" layout for
the settle-up screen, condensed technical type paired with a monospace
digit-display face. This is the visual language the real build should follow.

## Open questions for phase 2
- Expense categories (rent/utilities/groceries/other) — not required for
  phase 1 mockups but worth revisiting.
- Multi-device sync, once single-device usage proves out.
- Whether recurring expenses need reminders once notifications are in scope.
