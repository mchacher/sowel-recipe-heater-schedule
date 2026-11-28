# Spec 001: Heater schedule, a weekly programme for pilot-wire heaters

- **Status**: In progress (AC9, real module, pending)
- **Date**: 2026-11-28
- **Related**: core spec 217 (pilot-wire modes on the `heater` equipment, Sowel v1.90.0), zigbee2mqtt plugin 2.10.0 (translates `pilot_wire_mode`), `sowel-recipe-schedule-on-off` (on/off windows, excludes heaters), `sowel-recipe-presence-heater` (presence-driven, two modes only)
- **First installation**: a friend of the owner, NodOn SIN-4-FP-21 modules through Zigbee2MQTT

## Context

Since core spec 217 a `heater` equipment carries one of two wirings. A relay on the pilot wire gives two modes (relay ON = eco, OFF = comfort). A pilot-wire module such as the NodOn SIN-4-FP-21 gives up to six: comfort, comfort -1, comfort -2, eco, frost protection, off, under the alias `pilot_wire_mode`.

No recipe drives those modes on a timetable:

- **schedule-on-off** only offers on/off equipments; `heater` is not in its list, and its ON would mean eco on a relay heater.
- **presence-heater** follows motion and knows comfort and eco only.

The use case is the programmable thermostat one: comfort in the morning and the evening on weekdays, comfort most of the day at the weekend, eco the rest of the time.

## Goals

1. A weekly programme with two profiles, **weekdays** (Monday to Friday) and **weekend** (Saturday, Sunday), each with up to four time slots carrying a mode.
2. A **default mode** outside the slots.
3. Every pilot-wire mode usable, on every heater the module accepts it on.
4. The same recipe for **relay heaters**, with the modes folded to comfort / eco.
5. **Never fight the user**: a mode changed by hand holds until the programme changes mode.

## Non-goals

- **A visual weekly editor** (7 days × 24 h grid). It needs a new slot type in the core; the owner chose the two-profile form (2026-11-28). It may come later as a core issue.
- **Away / holiday logic in the recipe.** Sowel modes already do it: an Away mode can disable the instance and order `pilot_wire_mode = frost_protection` on the heaters (zone mode impacts, `recipe_toggle` + `order`). On re-enable the recipe applies the current programme at once (FR6).
- **Presence, temperature, open-window detection.** Other recipes; the setpoint stays on the radiator.
- **Sunrise / sunset boundaries.** Fixed times only; heating is planned on the clock.
- **A Dashboard tile.** Not asked (2026-11-28). The heaters' own cards already show their mode (core spec 217).
- **Public holidays.**

## Parameters (slots)

| Slot                      | Type                     | Required | Default   | Meaning                                                                 |
| ------------------------- | ------------------------ | -------- | --------- | ----------------------------------------------------------------------- |
| `zone`                    | zone                     | yes      | current   | The zone the heaters belong to                                          |
| `heaters`                 | equipment `heater`, list | yes      | none      | The heaters driven, from the zone and the zones below it                |
| `defaultMode`             | select (six modes)       | yes      | `eco`     | Mode outside every slot                                                 |
| `weekdayCount`            | select `0`…`4`           | yes      | `2`       | Number of weekday slots; slots above it are hidden                      |
| `weekdayN_start` (N=1…4)  | time                     | no       | see below | Slot start, HH:MM                                                       |
| `weekdayN_end`            | time                     | no       | see below | Slot end, HH:MM; before the start means the slot crosses midnight       |
| `weekdayN_mode`           | select (six modes)       | no       | `comfort` | Mode during the slot                                                    |
| `weekendCount`            | select `same`, `0`…`4`   | yes      | `same`    | `same` = weekend follows the weekday slots; otherwise as `weekdayCount` |
| `weekendN_start/end/mode` | as above                 | no       | see below | Weekend slots                                                           |

The six modes, with their labels: `comfort` (Confort / Comfort), `comfort_minus_1` (Confort -1 °C), `comfort_minus_2` (Confort -2 °C), `eco` (Éco / Eco), `frost_protection` (Hors-gel / Frost protection), `off` (Arrêt / Off). The values are the core's (spec 217), never a vendor's.

Form defaults: weekday 1 = 06:30–08:30 comfort, weekday 2 = 18:00–22:00 comfort; weekend slots 1 = 08:00–22:00 comfort when the user picks a count. Slots 3 and 4 have no default time.

A slot with `count` ≥ N is active; its start and end are then required. Slots above the count are ignored, whatever they hold.

## Functional requirements

### FR1: Validation

The instance is refused with a clear message (in English, like the other recipes' validation messages) when:

- there is no heater, or a heater does not exist or is not a `heater`;
- a heater has neither a `pilot_wire_mode` order nor a `state` order (nothing to command);
- an active slot misses its start or end, or has start = end;
- two active slots of the same profile overlap, a midnight-crossing slot included.

A slot whose mode a heater does not accept is **not** refused: the heaters of one instance may differ (FR4).

### FR2: The programmed mode at an instant

A pure function gives the programmed mode at a local date-time:

1. Today's profile (weekdays or weekend, from the local day of the week) is searched for an active slot covering the time.
2. Otherwise yesterday's profile is searched for a midnight-crossing slot still running (Friday 22:00 → 07:00 covers Saturday 05:00).
3. Otherwise the default mode.

Today's slots win over yesterday's spill-over, so Friday 22:00–07:00 followed by a Saturday slot from 06:00 gives the Saturday mode from 06:00. A slot covers `[start, end)`.

### FR3: When the recipe sends an order

The recipe evaluates the programmed mode every 30 seconds and at start. It sends an order to the heaters **only when the programmed mode changes** (and at start, FR6). Between changes it sends nothing, so:

- a mode set by hand (UI, module button, another automation) holds until the programme next changes mode;
- two contiguous slots with the same mode keep a manual change too.

Evaluating on a short tick rather than arming one timer per boundary keeps the recipe right across daylight saving changes, a sleeping host or a clock correction. On the spring change, a boundary inside the skipped hour takes effect at 03:00; on the autumn change, a boundary inside the repeated hour takes effect at its first occurrence and is not repeated. A clock set back by up to 65 minutes within the day is waited out (DST); further back it is a correction, followed at once.

### FR4: What each heater receives

The wiring is read from the heater's bindings at each send, as core spec 217 defines it:

- **Pilot wiring** (an order of category `set_pilot_wire_mode` bound, or with alias `pilot_wire_mode` when it has no category): that order = the mode. The accepted modes are the order's `enumValues` (all six when absent). A mode the heater does not accept is not sent: the heater keeps its mode, and one warning line is logged per heater and per mode until the instance restarts.
- **Pilot mode read, no pilot order** (a data point of category `pilot_wire_mode` bound, no pilot order): nothing is sent, and `state` is never commanded, since on a pilot-wire module it does not mean comfort or eco (core spec 217 FR2, FR3). Refused at validation; logged once if it happens later.
- **Relay wiring** (no pilot-wire binding, a `state` order): comfort, comfort -1 and comfort -2 send `state` = OFF (comfort); eco, frost protection and off send `state` = ON (eco). The ON/OFF value follows the order's `enumValues` case (as presence-heater does). The first fold of a non-relay mode is logged once per heater.
- **Neither** (a binding removed after validation): one error line per heater, nothing sent.

### FR5: Failures and retries

`dispatchOrder` results are read, never assumed, and a throw counts as a failure. A failed send (integration disconnected, heater disabled, binding gone) is retried at each tick until it succeeds or the programmed mode changes again; the error is logged once, and its recovery once. A dispatch that does not answer within 20 seconds counts as a failure, so a hung integration never freezes the instance. A mode change arriving during a send is served as soon as that send ends.

An offline Zigbee module is not seen here: the plugin accepts the order and the core's order tracker (core spec 141) handles redelivery and alarms.

### FR6: Start, re-enable, parameter change

At start (Sowel boot, instance enabled, parameters saved) the recipe sends the current programmed mode to every heater at once, even if a manual mode was set before. This is how an Away mode hands the heaters back.

On stop (disabled, deleted, parameters changing) the recipe clears its timer and sends nothing: the heaters keep their mode.

### FR7: Recipe log and state

- One log line per programmed-mode change: « Confort jusqu'à 08:30 (semaine, plage 1) » / « Éco jusqu'à 18:00 (mode par défaut) ».
- State for the recipe page: `currentMode`, `currentSource` (`weekday N`, `weekend N` or `default`), `nextChange` (`{ at, time, mode }`, within the next 7 days, or null).

## Acceptance criteria

- [x] AC1: A pilot heater follows the weekday slots, the default mode outside them
- [x] AC2: `weekendCount = same` applies the weekday slots on Saturday and Sunday; another count applies the weekend slots
- [x] AC3: A midnight-crossing slot runs into the next day, the next day's own slots win
- [x] AC4: A manual mode holds until the programme changes mode; a restart re-applies the programme
- [x] AC5: A relay heater gets OFF for the comfort modes and ON for the others
- [x] AC6: A mode the module does not declare is not sent and is logged once
- [x] AC7: Overlapping or incomplete active slots are refused at save
- [x] AC8: A failed send is retried until it succeeds, logged once
- [ ] AC9: Checked on a real NodOn SIN-4-FP-21 (first installation, with its owner's agreement)

## Edge cases

- **Heaters of both wirings in one instance**: each gets its own translation (FR4).
- **No slot at all** (both counts 0): the heaters stay in the default mode, a valid always-eco programme.
- **Slot ending at 00:00**: end = 00:00 crosses midnight by definition (end < start), and ends at midnight.
- **Heater disabled in Sowel**: the core refuses the order; handled as a failure (FR5).
- **Mode not reported** (pilot mode unknown): irrelevant, the recipe never reads the current mode.
- **Old core** (before v1.90.0): no `pilot_wire_mode` binding exists, every heater is relay-wired; the manifest still asks `sowelVersion >= 1.90.0` so the six modes are meaningful.
- **Radiator ignoring comfort -1 / -2 or needing external programming**: a radiator setting, documented by core spec 217; the module reports the order it sends.

## Unknowns

- How the NodOn reacts to a `pilot_wire_mode` order while its `state` is OFF. Checked with AC9; it does not change this design.

## Docs delta

| Page                                                         | Change                                                   |
| ------------------------------------------------------------ | -------------------------------------------------------- |
| `README.md` (this repo)                                      | What it does, slots, Away mode recipe, wirings           |
| `mchacher/sowel` `docs/user/recipes.md` (EN only page)       | New row « Heater Schedule » in the recipe table          |
| `mchacher/sowel` `docs/technical/architecture.md` + `.fr.md` | New row in the recipe package table                      |
| `mchacher/sowel` `plugins/registry.json`                     | New entry with `sha256` and `owner` (spec 089 procedure) |

Screenshots: none.
