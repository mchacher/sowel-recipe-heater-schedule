/**
 * Sowel recipe `heater-schedule`: a weekly programme for pilot-wire heaters
 * (spec 001).
 */

import { FR, SLOTS } from "./i18n.js";
import { parseProgramme } from "./programme.js";
import { startRunner } from "./runner.js";
import type { RecipeContext, RecipeDefinition } from "./sowel-types.js";
import { hasCommand } from "./wiring.js";

/** An equipment slot value (list or single) as a clean id list. */
export function toIdList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v)).filter((s) => s.length > 0);
  if (value === undefined || value === null || value === "") return [];
  return [String(value)];
}

export function validateParams(params: Record<string, unknown>, ctx: RecipeContext): void {
  if (params.zone === undefined || params.zone === null || params.zone === "") {
    throw new Error("A zone is required");
  }
  const heaterIds = toIdList(params.heaters);
  if (heaterIds.length === 0) throw new Error("At least one heater is required");
  for (const id of heaterIds) {
    const eq = ctx.equipmentManager.getById(id);
    if (!eq) throw new Error(`Heater ${id} not found`);
    if (eq.type !== "heater") throw new Error(`"${eq.name}" is not a heater`);
    const orders = ctx.equipmentManager.getOrderBindingsWithDetails(id);
    const data = ctx.equipmentManager.getDataBindingsWithValues(id);
    if (!hasCommand(orders, data)) {
      throw new Error(`"${eq.name}" has no pilot-wire mode or state order to command`);
    }
  }
  const { errors } = parseProgramme(params);
  if (errors.length > 0) throw new Error(errors.join("; "));
}

export function createRecipe(): RecipeDefinition {
  return {
    id: "heater-schedule",
    name: "Heater Schedule",
    description:
      "Weekly programme for pilot-wire heaters: weekday and weekend slots, six modes (comfort, comfort -1, comfort -2, eco, frost protection, off)",
    slots: SLOTS,
    i18n: { fr: FR },

    validate(params, ctx) {
      validateParams(params, ctx);
    },

    createInstance(params, ctx) {
      const { programme } = parseProgramme(params);
      return startRunner(ctx, toIdList(params.heaters), programme);
    },
  };
}
