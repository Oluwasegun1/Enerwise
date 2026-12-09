# Enerwise · Energy Intelligence Platform

A software-first energy intelligence platform for Nigerian homes and SMEs, starting with a Lagos pilot.

## Quick start

Prerequisites: Node.js 24+, `pnpm` 12+, and Docker (for local PostgreSQL).

```bash
cp .env.example .env && pnpm install && pnpm up
```

`pnpm up` starts the local PostgreSQL container via `docker-compose.yml`, applies versioned SQL migrations (`apps/web/drizzle`), and launches the Next.js web app at `http://localhost:3000`.

### Common commands

| Command                 | Description                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------- |
| `pnpm up`               | Start local Postgres, apply Drizzle SQL migrations, and run `apps/web` dev server  |
| `pnpm dev`              | Run `apps/web` dev server only                                                     |
| `pnpm db:generate`      | Generate a new Drizzle SQL migration in `apps/web/drizzle`                         |
| `pnpm db:migrate`       | Apply Drizzle SQL migrations against `DATABASE_URL`                                |
| `pnpm db:seed`          | Seed Nigerian DisCos and unverified placeholder tariff rows (no invented rates)    |
| `pnpm lint`             | Run ESLint across all workspaces                                                   |
| `pnpm typecheck`        | Run strict TypeScript typechecking across all workspaces                           |
| `pnpm test`             | Run database-free Vitest unit tests across all workspaces                          |
| `pnpm test:integration` | Run Postgres integration tests (auth, tenant isolation, export & account deletion) |
| `pnpm test:e2e`         | Run Playwright E2E tests for `apps/web`                                            |
| `pnpm build`            | Build `apps/web` for production                                                    |
| `pnpm format:check`     | Verify Prettier formatting across the repo                                         |

## Package map

| Workspace                    | Name                          | Purpose                                                                                                                                         |
| ---------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`                   | `@enerwise/web`               | Next.js (App Router) web application, Drizzle ORM + SQL migrations, Auth.js identity, tenant-isolated server services, and Playwright E2E tests |
| `packages/ui`                | `@enerwise/ui`                | Design tokens (light/dark), unit formatters, and reusable UI, energy, and SVG chart components                                                  |
| `packages/contracts`         | `@enerwise/contracts`         | Shared Zod schemas and typed contracts (`DataState`, `MoneyKobo`, `CalculationOutput`, identity, organisations, and property profiles)          |
| `packages/energy-engine`     | `@enerwise/energy-engine`     | Pure appliance energy, load profile, and preliminary solar sizing functions (canonical W/Wh units, no I/O)                                      |
| `packages/economics-engine`  | `@enerwise/economics-engine`  | Pure cost comparison and tariff economics functions (integer kobo + ISO currency, no I/O)                                                       |
| `packages/equipment-catalog` | `@enerwise/equipment-catalog` | Canonical inverter, battery, and PV module catalog definitions                                                                                  |
| `packages/config`            | `@enerwise/config`            | Shared strict `tsconfig`, ESLint flat config, and Prettier config                                                                               |

## Safety notice

All sizing outputs are preliminary planning information, never an installation approval. Every design view displays **"Preliminary, needs professional review"**.
