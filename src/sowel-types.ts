/**
 * The slice of Sowel's recipe API this recipe uses, mirrored by hand from
 * `src/shared/types.ts` and `src/recipes/engine/recipe.ts` in mchacher/sowel.
 * Recipes never import the core. Extend when a new member is needed; never
 * widen a type to make something compile.
 */

export interface RecipeSlotDef {
  id: string;
  name: string;
  description: string;
  type: "zone" | "equipment" | "number" | "duration" | "time" | "boolean" | "text" | "select";
  required: boolean;
  list?: boolean;
  defaultValue?: unknown;
  /** `select` only (core spec 126): `label` is the English fallback. */
  options?: { value: string; label: string }[];
  /** Hidden in the form when a sibling slot's value matches (core spec 126). */
  hiddenWhen?: { slot: string; equals: string | string[] };
  constraints?: {
    equipmentType?: string | string[];
    min?: number;
    max?: number;
    crossZone?: boolean;
    includeDescendants?: boolean;
  };
  group?: string;
}

export interface RecipeSlotI18n {
  name: string;
  description: string;
  /** Labels of a `select` slot's options, keyed by option value (core spec 126). */
  options?: Record<string, string>;
}

export interface RecipeLangPack {
  name: string;
  description: string;
  slots?: Record<string, RecipeSlotI18n>;
  groups?: Record<string, string>;
}

export interface RecipeInstanceHandle {
  stop(): void;
}

export interface RecipeDefinition {
  id: string;
  name: string;
  description: string;
  slots: RecipeSlotDef[];
  i18n?: Record<string, RecipeLangPack>;
  validate(params: Record<string, unknown>, ctx: RecipeContext): void;
  createInstance(params: Record<string, unknown>, ctx: RecipeContext): RecipeInstanceHandle;
}

export interface Equipment {
  id: string;
  name: string;
  type: string;
  zoneId: string;
}

export interface OrderBindingLike {
  alias: string;
  /** The core's `OrderCategory` (`set_pilot_wire_mode` since core spec 217); absent on uncategorised orders. */
  category?: string;
  enumValues?: string[];
}

export interface DataBindingLike {
  alias: string;
  /** The core's `DataCategory` (`pilot_wire_mode` since core spec 217). */
  category?: string;
}

export interface EquipmentManager {
  getById(id: string): Equipment | null;
  getOrderBindingsWithDetails(id: string): OrderBindingLike[];
  getDataBindingsWithValues(id: string): DataBindingLike[];
}

export interface DispatchResult {
  success: boolean;
  error?: string;
}

export interface RecipeContext {
  equipmentManager: EquipmentManager;
  state: {
    get(key: string): unknown;
    set(key: string, value: unknown): void;
    delete(key: string): void;
  };
  log(message: string, level?: "info" | "warn" | "error"): void;
  dispatchOrder(equipmentId: string, alias: string, value: unknown): Promise<DispatchResult>;
}
