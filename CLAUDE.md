# CLAUDE.md

Guidance for Claude Code (and any AI agent) working on `sowel-recipe-heater-schedule`. First file to read. Same method as the Sowel core: spec with gates, feature branch, tests, agent review, PR, explicit merge approval.

## What this is

A Sowel **recipe package**: a weekly programme for electric heaters on a pilot wire (core `heater` equipments). A weekday and a weekend profile hold up to four time slots each, every slot carrying one of the six pilot-wire modes (comfort, comfort -1, comfort -2, eco, frost protection, off); a default mode covers the rest of the time. Heaters on a pilot-wire module (NodOn SIN-4-FP-21 and similar, core spec 217) get the mode itself; heaters on a relay get it folded to comfort / eco.

First installation: a friend of the owner, NodOn SIN-4-FP-21 modules through Zigbee2MQTT.

## Where to find context

| You want to know...                  | Read this                                                                                                                           |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| How a recipe package works           | `mchacher/sowel`: `docs/technical/recipe-development.md`, `.claude/skills/sowel-recipe-dev/SKILL.md`                                |
| The recipe API (types, slots, cycle) | `mchacher/sowel`: `src/shared/types.ts` (`RecipeDefinition`, `RecipeSlotDef`), `src/recipes/engine/recipe.ts`                       |
| The heater contract (modes, wirings) | `mchacher/sowel`: `specs/217-pilot-wire-heater/`, `src/shared/heater-contract.ts`                                                   |
| A mature recipe to imitate           | [`sowel-recipe-smart-socket-heating`](https://github.com/mchacher/sowel-recipe-smart-socket-heating) (repo tooling, fake ctx, i18n) |
| Every feature specified here         | [docs/specs-index.md](docs/specs-index.md), one row per spec, CI-gated                                                              |

The core repo is expected as a sibling directory (`../sowel`).

## Non-negotiable rules

- **Equipments by contract alias, never by vendor key.** The recipe finds the pilot-wire order by its category `set_pilot_wire_mode` (core values `comfort_minus_1`, never Zigbee2MQTT's `comfort_-1`), and orders `state` only on a heater with no pilot-wire binding at all (core spec 217). A missing concept is a core spec, never a workaround here.
- **Never fight the user.** The recipe sends an order only when the programmed mode changes, and at start. A mode set by hand holds until then.
- **`dispatchOrder` fails both ways**: `{ success: false }` or a throw (integration disconnected, heater disabled). Read the result, catch the throw, and race it against a timeout: the core puts none.
- **Never throw** from a timer or an event handler. Clear every timer in `stop()`.
- **Logs**: one recipe-log line per programmed-mode change, never one per tick; a repeated warning or error is logged once.
- **The programme is pure.** `programmedModeAt()` and `orderFor()` take plain data and return plain data; ctx calls live in `runner.ts` only. Every rule has a unit test.
- **Recipes never import the core.** The types used are mirrored in `src/sowel-types.ts`, kept in sync by hand.
- **Orders to someone's real heaters** only with their owner's agreement.

## Tech

Node 24, TypeScript strict, ESM. `npm run build` type-checks with `tsc` and bundles `src/index.ts` into a **single** `dist/index.js` (esbuild): the core cache-busts only the entry file when it reloads an updated recipe, so a multi-file `dist/` would keep running the old version of every other file until Sowel restarts (core issue mchacher/sowel#1073). Keep it one file. Vitest with fake timers. ESLint + Prettier as in the core. `console.*` is an error: log through `ctx.log`.

```bash
npm install
npm run validate        # typecheck, typecheck:tests, lint, format:check, test, build, specs index: what CI runs
npx vitest run <file>   # one test file
```

## Git workflow

- Feature branches for anything non-trivial: `feat/`, `fix/`, `refactor/`, `docs/`. Main is protected (PR required, linear history, CI green).
- Conventional commits. Scopes: `programme`, `schedule`, `wiring`, `runner`, `manifest`, `ci`.
- **Never merge a PR without explicit user approval** ("oui", "merge", "go").
- **Never add `Co-Authored-By: Claude` lines** in commit messages or PR bodies.
- Every new `specs/NNN-name/` folder needs `spec.md`, `architecture.md`, `plan.md` **and a row in `docs/specs-index.md`**.
- A release is a PR (version bump in `package.json` **and** `manifest.json`, changelog entry), a tag on main, then the **registry hash bump in the core** (spec 089). See the `heater-schedule-release` skill.

## Skills

| Skill                     | When                                                         |
| ------------------------- | ------------------------------------------------------------ |
| `heater-schedule-feature` | Implementing a feature: spec, branch, tests, PR.             |
| `heater-schedule-release` | Bumping, tagging, publishing, and bumping the registry hash. |

## Answering the user

Short and ordered. One or two lines for the what, one bullet per finding or decision. French or English, whichever the user uses.
