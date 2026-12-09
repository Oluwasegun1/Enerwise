# Energy Intelligence Platform

Product: a software-first energy intelligence platform for Nigerian homes and SMEs, starting with a Lagos pilot. It tracks grid and generator spend, estimates appliance energy use, compares grid, generator, solar and hybrid options, produces preliminary solar sizing, and later connects customers to installers and monitors installed systems.

## Stack

- pnpm monorepo. `apps/web`: Next.js (App Router), TypeScript strict.
- `packages`: `ui`, `contracts` (Zod schemas), `energy-engine`, `economics-engine`, `equipment-catalog`, `config`.
- Tailwind CSS + shadcn/ui, React Hook Form + Zod, TanStack Query.
- PostgreSQL (managed), Drizzle ORM with SQL migrations (decided).
- Vitest, Playwright, GitHub Actions.
- Do not add NestJS, Redis, BullMQ or MQTT until Phase 4.

## Data rules

- Money: integer kobo plus ISO currency code. Display as naira with a leading symbol.
- Physical values stored in canonical units (W, Wh, V, A, Hz). Convert at the edges.
- Timestamps in UTC. Keep property timezone (`Africa/Lagos`) for display and daily grouping.
- Tariffs, assessments and quotes are immutable, versioned snapshots. Never overwrite history.
- Every calculation output carries: value or range, assumptions, source, confidence, `calculationVersion`.
- Never show a unit cost unless the kWh basis is known. Show "Unavailable" with the reason.
- Never present an estimate as measured. Use the five data states: `measured`, `estimated`, `stale`, `gap`, `unavailable`.

## Engineering rules

- Engines (`energy-engine`, `economics-engine`) are pure functions: no I/O, no randomness, no `Date.now`.
- Each engine function has unit tests with named, hand-checked vectors, plus property tests where useful.
- UI uses design tokens only (no hard-coded colors) and supports light and dark themes.
- Mobile first. Touch targets at least 44px. Tables and charts scroll inside their own container.

## Safety boundary

- All sizing output is preliminary planning information, never an installation approval.
- No wiring, cable, protection or earthing instructions. No claim that a customer can install from a calculator.
- Every design view shows: "Preliminary, needs professional review".
- No remote control of inverters or batteries.

## Working agreement

- Show a short plan first, wait for approval, then code.
- Small commits. Write tests with the code, not after.
- Ask before assuming anything marked `[DECIDE]`.
- Say why before adding any dependency.
- Done means: lint, typecheck and tests pass, and the prompt's "Done when" list is met.
