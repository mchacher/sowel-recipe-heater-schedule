/**
 * The recipe form: slots, groups, and the French pack. English is the slots'
 * own text.
 */

import { MODE_LABEL_EN, MODE_LABEL_FR, MODES } from "./modes.js";
import { DEFAULTS, SLOT_NUMBERS, type Profile } from "./programme.js";
import type { RecipeLangPack, RecipeSlotDef, RecipeSlotI18n } from "./sowel-types.js";

const MODE_OPTIONS = MODES.map((m) => ({ value: m, label: MODE_LABEL_EN[m] }));
const MODE_OPTIONS_FR: Record<string, string> = { ...MODE_LABEL_FR };

/** Form defaults of the slot times: a morning and an evening on weekdays, the day at the weekend. */
const DEFAULT_TIMES: Record<string, [string, string]> = {
  weekday1: ["06:30", "08:30"],
  weekday2: ["18:00", "22:00"],
  weekend1: ["08:00", "22:00"],
};

function countOptions(withSame: boolean): { value: string; label: string }[] {
  const numbers = ["0", "1", "2", "3", "4"].map((n) => ({ value: n, label: n }));
  return withSame ? [{ value: "same", label: "Same as weekdays" }, ...numbers] : numbers;
}

/** Slot N is hidden while the count is below N (and, for the weekend, while it follows the weekdays). */
function hiddenBelow(profile: Profile, index: number): RecipeSlotDef["hiddenWhen"] {
  const below = ["0", "1", "2", "3"].slice(0, index);
  return {
    slot: `${profile}Count`,
    equals: profile === "weekend" ? ["same", ...below] : below,
  };
}

function profileSlots(profile: Profile): RecipeSlotDef[] {
  const out: RecipeSlotDef[] = [];
  for (const index of SLOT_NUMBERS) {
    const prefix = `${profile}${index}`;
    const times = DEFAULT_TIMES[prefix];
    const hiddenWhen = hiddenBelow(profile, index);
    // In the profile's group, which holds its required count: an optional
    // group would be folded behind a "+" button and cleared by its "−".
    const group = profile;
    out.push(
      {
        id: `${prefix}_start`,
        name: `Slot ${index} start`,
        description: "Start of the slot (HH:MM)",
        type: "time",
        required: false,
        ...(times ? { defaultValue: times[0] } : {}),
        hiddenWhen,
        group,
      },
      {
        id: `${prefix}_end`,
        name: `Slot ${index} end`,
        description: "End of the slot (HH:MM); before the start, the slot runs past midnight",
        type: "time",
        required: false,
        ...(times ? { defaultValue: times[1] } : {}),
        hiddenWhen,
        group,
      },
      {
        id: `${prefix}_mode`,
        name: `Slot ${index} mode`,
        description: "Mode during the slot",
        type: "select",
        required: false,
        defaultValue: DEFAULTS.slotMode,
        options: MODE_OPTIONS,
        hiddenWhen,
        group,
      },
    );
  }
  return out;
}

export const SLOTS: RecipeSlotDef[] = [
  {
    id: "zone",
    name: "Zone",
    description: "The zone of the heaters",
    type: "zone",
    required: true,
  },
  {
    id: "heaters",
    name: "Heaters",
    description: "The heaters following the programme, in the zone or below it",
    type: "equipment",
    required: true,
    list: true,
    constraints: { equipmentType: "heater", includeDescendants: true },
  },
  {
    id: "defaultMode",
    name: "Default mode",
    description: "Mode outside every slot",
    type: "select",
    required: true,
    defaultValue: DEFAULTS.defaultMode,
    options: MODE_OPTIONS,
  },
  {
    id: "weekdayCount",
    name: "Weekday slots",
    description: "Number of slots from Monday to Friday",
    type: "select",
    required: true,
    defaultValue: DEFAULTS.weekdayCount,
    options: countOptions(false),
    group: "weekday",
  },
  ...profileSlots("weekday"),
  {
    id: "weekendCount",
    name: "Weekend slots",
    description: "Number of slots on Saturday and Sunday, or the weekday slots",
    type: "select",
    required: true,
    defaultValue: DEFAULTS.weekendCount,
    options: countOptions(true),
    group: "weekend",
  },
  ...profileSlots("weekend"),
];

function profileI18n(profile: Profile): Record<string, RecipeSlotI18n> {
  const out: Record<string, RecipeSlotI18n> = {};
  for (const index of SLOT_NUMBERS) {
    const prefix = `${profile}${index}`;
    out[`${prefix}_start`] = {
      name: `Plage ${index}, début`,
      description: "Début de la plage (HH:MM)",
    };
    out[`${prefix}_end`] = {
      name: `Plage ${index}, fin`,
      description: "Fin de la plage (HH:MM) ; avant le début, la plage passe minuit",
    };
    out[`${prefix}_mode`] = {
      name: `Plage ${index}, mode`,
      description: "Mode pendant la plage",
      options: MODE_OPTIONS_FR,
    };
  }
  return out;
}

const COUNT_FR: Record<string, string> = { "0": "0", "1": "1", "2": "2", "3": "3", "4": "4" };

export const FR: RecipeLangPack = {
  name: "Programmation radiateurs",
  description:
    "Programme hebdomadaire des radiateurs fil pilote : plages semaine et week-end, six modes (confort, confort -1, confort -2, éco, hors-gel, arrêt)",
  slots: {
    zone: { name: "Zone", description: "La zone des radiateurs" },
    heaters: {
      name: "Radiateurs",
      description: "Les radiateurs qui suivent le programme, dans la zone ou en dessous",
    },
    defaultMode: {
      name: "Mode par défaut",
      description: "Mode en dehors des plages",
      options: MODE_OPTIONS_FR,
    },
    weekdayCount: {
      name: "Plages en semaine",
      description: "Nombre de plages du lundi au vendredi",
      options: COUNT_FR,
    },
    weekendCount: {
      name: "Plages le week-end",
      description: "Nombre de plages le samedi et le dimanche, ou celles de la semaine",
      options: { same: "Comme la semaine", ...COUNT_FR },
    },
    ...profileI18n("weekday"),
    ...profileI18n("weekend"),
  },
  groups: {
    weekday: "Semaine",
    weekend: "Week-end",
  },
};
