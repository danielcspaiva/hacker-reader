# Repository Guidelines

## Project Structure & Module Organization

- Root uses a pnpm 12 workspace (build-script allowlist and overrides live in `pnpm-workspace.yaml`); shared TypeScript config lives in `tsconfig.base.json`.
- `apps/mobile/` runs Expo Router. Screens sit under `app/(tabs)/`, shared views in `components/`, and APIs/utilities in `lib/` (`lib/hn/`, `lib/format/`, `lib/html/`).
- `apps/web/` is a Next.js App Router app rooted in `app/` with the Tailwind 4 theme in `app/globals.css`. Future AI backend will live here.

## Build, Test, and Development Commands

- `pnpm install`: bootstrap all workspaces.
- `pnpm dev`: run web and mobile dev servers concurrently (Expo + Next.js).
- `pnpm mobile` / `pnpm web`: focus on a single app; pair with `mobile:ios`, `mobile:android`, or `web:build` as needed.
- `pnpm typecheck`: run TypeScript validation across the monorepo.
- `pnpm lint` / `pnpm mobile:lint`: oxlint (correctness + anti-slop) then `oxfmt --check`. `pnpm format` writes with oxfmt.
- `pnpm clean` and `pnpm reset`: clear build caches or perform a full reinstall when dependencies drift.

## Coding Style & Naming Conventions

- TypeScript everywhere; keep strict typings and favor explicit return types on exported functions.
- Follow the existing two-space indentation and trailing comma style enforced by oxfmt.
- Name React components with PascalCase, hooks with `use*`, files and directories with kebab-case (e.g., `story-card.tsx`).
- Use path alias `@/` for imports (e.g., `@/lib/hn`, `@/components/ui`); avoid relative import ladders.
- Prefer functional React patterns—React Compiler is enabled, so skip manual memoization utilities.

## Testing Guidelines

- `pnpm --filter @hn/mobile test` runs the Node tests for the HN layer and widget helpers. Always run `pnpm typecheck`, `pnpm lint` and the tests, then smoke-test both apps (`pnpm mobile`, `pnpm web`) before submitting.
- When adding tests, colocate them with the code under `__tests__/` or `*.test.ts` files and wire an accompanying workspace script (e.g., `pnpm --filter @hn/mobile test`). Document new commands in your PR.
- Provide emulator or browser verification notes for user-facing changes and mention any known edge cases.

## Commit & Pull Request Guidelines

- Commits follow an imperative tone with focused scope (e.g., `Refactor story fetching and enhance UI components`). Keep summaries under ~70 characters.
- Before pushing, ensure linting, type checks, and relevant dev builds pass. Include screenshots or screen recordings for UI tweaks in mobile or web.
- Reference related issues in the PR description, outline testing evidence, and note any follow-up tasks in `todo/` instead of leaving TODO comments in code.
- For cross-workspace changes, describe how each package was affected and flag any necessary reset commands (`pnpm reset`).
