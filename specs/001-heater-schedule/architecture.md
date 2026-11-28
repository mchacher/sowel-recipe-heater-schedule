# Architecture: Spec 001

## Flow

```
tick (30 s) or start
  → snapshot: local now, parsed programme
  → programmedModeAt(now)                     pure, schedule.ts
  → changed since last evaluation, or start, or pending retries?
      no  → nothing
      yes → for each heater:
              wiring = readWiring(orders, data) pure, wiring.ts (from the bindings' categories)
              order  = orderFor(wiring, mode) pure, wiring.ts
              ctx.dispatchOrder(heaterId, order.alias, order.value)
              success → clear pending, log recovery once
              failure → keep pending, log error once
  → ctx.state: currentMode, currentSource, nextChange
```

No event subscription: the programme depends on the clock only, and the recipe never reads the heaters' current mode (manual changes are left alone by design, FR3).

## Components

| File                 | Role                                                                                                             |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/modes.ts`       | The six modes (core spec 217 vocabulary), labels FR/EN, `isComfortFamily()`                                      |
| `src/programme.ts`   | `parseProgramme(params)`: slots → `{ defaultMode, weekday: Slot[], weekend: Slot[] }`; `validateProgramme()`     |
| `src/schedule.ts`    | `programmedModeAt(programme, date)` → `{ mode, source, until }`; `nextChange(programme, date)` (7-day lookahead) |
| `src/wiring.ts`      | `readWiring(orders, data)` → `pilot` / `pilot-readonly` / `relay` / `none`; `orderFor()`                         |
| `src/runner.ts`      | Tick, change detection, per-heater pending set, once-only logs; the only file touching `ctx`                     |
| `src/index.ts`       | `createRecipe()`: definition, slots with `hiddenWhen`, i18n, `validate()`, `createInstance()`                    |
| `src/sowel-types.ts` | Core types mirrored by hand (recipes never import the core)                                                      |

Times are minutes since local midnight; day of week from `Date.getDay()` in the host TZ (the core's TZ, spec 061). A slot is `{ start, end, mode, crosses: end <= start }`, end exclusive.

### `programmedModeAt`

```ts
const today = profileFor(date.getDay()); // 1..5 weekday, 0/6 weekend ("same" → weekday slots)
const yesterday = profileFor((date.getDay() + 6) % 7);
hit =
  today.find((s) => covers(s, t, "same-day")) ?? // non-crossing: start <= t < end; crossing: t >= start
  yesterday.find((s) => s.crosses && t < s.end);
return hit ? { mode: hit.mode, source: hit.label } : { mode: defaultMode, source: "default" };
```

### `readWiring` / `orderFor`

| Wiring         | Detection                                                                 | Order for mode m                                              |
| -------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------- |
| pilot          | an order of category `set_pilot_wire_mode` (else alias `pilot_wire_mode`) | that order = m if m is accepted, else skip (warn once)        |
| pilot-readonly | no pilot order, a data point of category (or alias) `pilot_wire_mode`     | skip (error once); `state` is never commanded                 |
| relay          | else an order with alias `state`                                          | comfort family: off, else on, cased from the order enumValues |
| none           | nothing of the above                                                      | skip (error once)                                             |

Accepted pilot modes: the binding's `enumValues` ∩ the six; all six when `enumValues` is absent (core spec 217 rule).

## Slots and form

`hiddenWhen` hides `weekdayN_*` when `weekdayCount` ∈ {`0`…`N-1`}, and `weekendN_*` when `weekendCount` ∈ {`same`, `0`…`N-1`}. Every slot field sits in the group of its profile (`weekday`, `weekend`), which holds the required count select: the core form shows a group holding a required slot and folds an optional one behind a "+" button whose "−" clears it (`AddRecipeForm`, `isGroupRequired`), which would hide the slots and break the counts. 3 + 13 + 13 = 29 slots, 11 visible with the defaults.

A dispatch is raced against a 20-second timeout (the core puts none on `dispatchOrder`).

## Repository

New public repo `mchacher/sowel-recipe-heater-schedule`, tooled like `sowel-recipe-smart-socket-heating`: `CLAUDE.md`, skills `heater-schedule-feature` and `heater-schedule-release`, CI (`ci.yml`, `gitleaks.yml`, `release.yml`), husky pre-commit (lint-staged + gitleaks) and pre-push (`npm run validate`), Prettier, ESLint, specs checks, single-file esbuild bundle (core #1073), `main-protection` ruleset.

## Files changed in the core (`mchacher/sowel`, after the release)

| File                                        | Change                                       |
| ------------------------------------------- | -------------------------------------------- |
| `plugins/registry.json`                     | Entry `heater-schedule` 1.0.0, sha256, owner |
| `docs/user/recipes.md`                      | Row in the recipe table                      |
| `docs/technical/architecture.md` + `.fr.md` | Row in the recipe package table              |
