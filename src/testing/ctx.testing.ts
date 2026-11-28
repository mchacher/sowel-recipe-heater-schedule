/**
 * A fake recipe context: heaters with their order bindings, an order recorder
 * with scripted answers, a log and a state store.
 */

import type {
  DataBindingLike,
  DispatchResult,
  OrderBindingLike,
  RecipeContext,
} from "../sowel-types.js";

export interface OrderCall {
  equipmentId: string;
  alias: string;
  value: unknown;
}

interface FakeEquipment {
  id: string;
  name: string;
  type: string;
  orders: OrderBindingLike[];
  data: DataBindingLike[];
}

export const PILOT_ALL = [
  "comfort",
  "comfort_minus_1",
  "comfort_minus_2",
  "eco",
  "frost_protection",
  "off",
];

export class FakeWorld {
  readonly equipments = new Map<string, FakeEquipment>();
  readonly orders: OrderCall[] = [];
  readonly logs: { message: string; level: string }[] = [];
  readonly state = new Map<string, unknown>();
  /** Scripted answers: a result, "throw", or undefined for success. */
  answer: (call: OrderCall) => DispatchResult | "throw" | "hang" | undefined = () => undefined;
  /** Resolvers of the dispatches answered "hang", in call order. */
  readonly held: ((r: DispatchResult) => void)[] = [];

  add(
    id: string,
    type: string,
    orders: OrderBindingLike[],
    name = id,
    data: DataBindingLike[] = [],
  ): this {
    this.equipments.set(id, { id, name, type, orders, data });
    return this;
  }

  pilot(id = "h1", enumValues: string[] | undefined = PILOT_ALL): this {
    return this.add(
      id,
      "heater",
      [{ alias: "pilot_wire_mode", category: "set_pilot_wire_mode", enumValues }],
      id,
      [{ alias: "pilot_wire_mode", category: "pilot_wire_mode" }],
    );
  }

  relay(id = "r1", enumValues: string[] | undefined = ["ON", "OFF"]): this {
    return this.add(id, "heater", [{ alias: "state", enumValues }]);
  }

  ordersTo(id: string): unknown[] {
    return this.orders.filter((o) => o.equipmentId === id).map((o) => o.value);
  }

  logsAt(level: string): string[] {
    return this.logs.filter((l) => l.level === level).map((l) => l.message);
  }

  ctx(): RecipeContext {
    return {
      equipmentManager: {
        getById: (id) => {
          const e = this.equipments.get(id);
          return e ? { id: e.id, name: e.name, type: e.type, zoneId: "zone" } : null;
        },
        getOrderBindingsWithDetails: (id) => this.equipments.get(id)?.orders ?? [],
        getDataBindingsWithValues: (id) => this.equipments.get(id)?.data ?? [],
      },
      state: {
        get: (k) => this.state.get(k) ?? null,
        set: (k, v) => void this.state.set(k, v),
        delete: (k) => void this.state.delete(k),
      },
      log: (message, level = "info") => void this.logs.push({ message, level }),
      dispatchOrder: (equipmentId, alias, value) => {
        const call = { equipmentId, alias, value };
        this.orders.push(call);
        const scripted = this.answer(call);
        if (scripted === "throw") return Promise.reject(new Error("integration unavailable"));
        if (scripted === "hang") return new Promise((resolve) => this.held.push(resolve));
        return Promise.resolve(scripted ?? { success: true });
      },
    };
  }
}

/** Let queued order results land. */
export async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

/** Base params: two weekday comfort slots, weekend as weekdays, eco by default. */
export function baseParams(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    zone: "zone",
    heaters: ["h1"],
    defaultMode: "eco",
    weekdayCount: "2",
    weekday1_start: "06:30",
    weekday1_end: "08:30",
    weekday1_mode: "comfort",
    weekday2_start: "18:00",
    weekday2_end: "22:00",
    weekday2_mode: "comfort",
    weekendCount: "same",
    ...extra,
  };
}

/** A local date: 2026-11-30 is a Monday. */
export function local(day: number, hhmm: string, month = 10, year = 2026): Date {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(year, month, day, h, m);
}
