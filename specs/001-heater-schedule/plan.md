# Implementation plan: Spec 001

## Slices

### Slice A: Repository

- [ ] Create `mchacher/sowel-recipe-heater-schedule` (public), scaffold from `sowel-recipe-smart-socket-heating` (tooling only, no recipe code)
- [ ] `CLAUDE.md`, skills, CI, gitleaks, husky, ruleset `main-protection`
- [ ] This spec and `docs/specs-index.md` in the first PR

### Slice B: Recipe

- [x] `modes.ts`, `programme.ts`, `schedule.ts`, `wiring.ts` (pure) with their tests
- [x] `runner.ts` with fake timers and a fake ctx
- [x] `index.ts`: slots, `hiddenWhen`, FR/EN i18n, `validate()`, `createInstance()`
- [x] `README.md` (EN, with a French section as the other recipes do)
- [x] Agent review (`sowel-reviewer` style checklist), PR, merge on the owner's go

### Slice C: Release and core

- [ ] Release 1.0.0 (tarball, single-file `dist/index.js`)
- [ ] Core PR: `chore(registry): add heater-schedule 1.0.0` with `node scripts/backfill-registry-sha256.mjs`, `bash scripts/check-registry-bump.sh`, docs rows (recipes.md, architecture.md EN/FR)
- [ ] AC9 on the first installation, with its owner

## Test plan

| Module    | Scenario                                                               | Expected                                            |
| --------- | ---------------------------------------------------------------------- | --------------------------------------------------- |
| programme | Count 2, slots 1–2 filled, 3–4 filled but above count                  | Two slots parsed, 3–4 ignored                       |
| programme | Active slot without end / start = end                                  | Validation error naming the slot                    |
| programme | Weekday 06:00–09:00 and 08:00–10:00                                    | Overlap error                                       |
| programme | Weekday 22:00–07:00 and 06:00–08:00 (crossing overlap, same profile)   | Overlap error                                       |
| programme | Weekday 22:00–07:00 and weekend 06:00–08:00                            | Valid (different profiles)                          |
| programme | `weekendCount = same`                                                  | Weekend = weekday slots                             |
| schedule  | Tuesday 07:00 inside 06:30–08:30 comfort                               | comfort, source weekday 1                           |
| schedule  | Tuesday 10:00                                                          | default mode                                        |
| schedule  | Boundaries: 06:30 → slot, 08:30 → default (end exclusive)              | as stated                                           |
| schedule  | Friday 22:00–07:00 eco, Saturday 05:00                                 | eco (yesterday spill-over)                          |
| schedule  | Same, Saturday slot 06:00 comfort, Saturday 06:30                      | comfort (today wins)                                |
| schedule  | Sunday weekend slot 23:00–01:00, Monday 00:30                          | weekend slot mode                                   |
| schedule  | Slot 22:00–00:00, 23:59 and 00:00                                      | slot mode, then default                             |
| schedule  | `nextChange` on Friday evening with a different weekend                | correct time and mode                               |
| wiring    | Pilot heater, enumValues all six, mode comfort_minus_1                 | `pilot_wire_mode = comfort_minus_1`                 |
| wiring    | Pilot heater, enumValues without comfort_minus_2                       | skip                                                |
| wiring    | Pilot heater, no enumValues                                            | all six accepted                                    |
| wiring    | Relay heater, comfort / comfort_minus_2 / frost_protection / off       | OFF / OFF / ON / ON, cased from enumValues          |
| wiring    | Heater with both `state` and `pilot_wire_mode` orders                  | pilot                                               |
| wiring    | No command binding                                                     | none                                                |
| runner    | Start sends the current mode to every heater                           | one dispatch per heater                             |
| runner    | Ticks with an unchanged mode                                           | no dispatch                                         |
| runner    | Mode change at a boundary                                              | one dispatch per heater, one log line               |
| runner    | Contiguous slots with the same mode                                    | no dispatch at the shared boundary                  |
| runner    | dispatch `{ success: false }` then success                             | retried each tick, error logged once, recovery once |
| runner    | Unaccepted mode on one of two heaters                                  | other heater served, warning logged once            |
| runner    | stop()                                                                 | timer cleared, no dispatch                          |
| runner    | DST spring (Europe/Paris, TZ set in the test)                          | boundary at 02:30 applied at 03:00                  |
| runner    | DST autumn, clock back one hour                                        | boundary not replayed                               |
| index     | validate() refuses non-heater, missing command, overlap                | throws with message                                 |
| index     | hiddenWhen of weekday 3 for counts 0–2, weekend for `same`             | as declared                                         |
| schedule  | Start inside last night's spill-over (Tuesday 01:00, slot 22:00–07:00) | next change today 07:00 (review finding)            |
| wiring    | Pilot order found by category `set_pilot_wire_mode`, other alias       | that alias commanded                                |
| wiring    | Pilot data bound, no pilot order, a `state` order                      | pilot-readonly, `state` never commanded             |
| runner    | Mode change while a dispatch is pending                                | new mode sent as soon as the send ends              |
| runner    | Answer arriving after stop()                                           | dropped, nothing logged                             |
| runner    | Dispatch never answers                                                 | failure after 20 s, retried at the next tick        |
| runner    | Clock set back by 4 h (correction)                                     | followed at once                                    |
| index     | Heater not found; pilot data without order                             | refused                                             |
| index     | Every slot field in a group holding a required slot                    | true                                                |

The core scenario (mode change at a boundary) is checked failing once on broken code.

## Validation plan

- `npm run validate` in the recipe repo (types, lint, format, tests, build)
- Install through a personal source on the local evtest instance with a fake pilot heater (simulator or manual binding), watch the log over a shortened programme
- AC9 on the real module with its owner

## Production deployment

Not on the owner's production. The first installation is the friend's instance, updated from the registry once the core PR is merged.
