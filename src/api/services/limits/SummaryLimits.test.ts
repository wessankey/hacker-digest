import { createTestDatabase } from "@/test/createTestDatabase";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from "bun:test";
import { dailySpend, dailyVisitorSummaries } from "../storage/schema";
import { createUsageStore, type UsageStore } from "../storage/usage";
import { createSummaryLimits } from "./SummaryLimits";

let database: Awaited<ReturnType<typeof createTestDatabase>>;
let store: UsageStore;
let clock: Date;
let consoleError: ReturnType<typeof spyOn>;

beforeAll(async () => {
  database = await createTestDatabase();
  store = createUsageStore(() => database.db);
}, 30_000);

afterAll(async () => {
  await database.close();
}, 30_000);

beforeEach(async () => {
  await database.db.delete(dailySpend);
  await database.db.delete(dailyVisitorSummaries);
  clock = new Date("2026-03-10T12:00:00Z");
  consoleError = spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  consoleError.mockRestore();
});

const limitsFor = (
  ip: string | null,
  overrides: Partial<Parameters<typeof createSummaryLimits>[0]> = {},
) =>
  createSummaryLimits({
    store,
    getIpHeader: async () => ip,
    getSecret: () => "secret",
    now: () => clock,
    ...overrides,
  });

async function admit(ip = "203.0.113.1") {
  const admission = await limitsFor(ip).admit();
  if ("refused" in admission) throw new Error(`Refused: ${admission.refused}`);
  return admission.reservation;
}

const refusal = async (ip = "203.0.113.1") => {
  const admission = await limitsFor(ip).admit();
  return "refused" in admission ? admission.refused : undefined;
};

const spend = async () =>
  Object.fromEntries(
    (await database.db.select().from(dailySpend)).map((row) => [
      row.day,
      Number(row.spentUsd),
    ]),
  );

const visitorCounts = async () =>
  (await database.db.select().from(dailyVisitorSummaries)).map(
    (row) => row.summaryCount,
  );

/** Spends an amount today as a visitor of its own. */
const spendToday = async (usd: string) =>
  (await admit("198.51.100.1")).settle(usd);

describe("visitor limit", () => {
  test("allows five new summaries a day and refuses the sixth", async () => {
    for (let i = 0; i < 5; i++) await (await admit()).settle("0.01");

    expect(await refusal()).toBe("visitor-limit");
    expect(await refusal("203.0.113.2")).toBeUndefined();
  });

  test("doesn't count refused requests or reserve anything for them", async () => {
    for (let i = 0; i < 5; i++) await (await admit()).settle("0.01");
    await refusal();

    expect(await visitorCounts()).toEqual([5]);
    expect(await spend()).toEqual({ "2026-03-10": 0.05 });
  });

  test("holds for simultaneous requests", async () => {
    // Nothing is spent, so that only this limit applies.
    const roomy: UsageStore = { ...store, reserveSpend: async () => true };
    const admissions = await Promise.all(
      Array.from({ length: 12 }, () =>
        limitsFor("203.0.113.1", { store: roomy }).admit(),
      ),
    );

    expect(admissions.filter((a) => "reservation" in a)).toHaveLength(5);
    expect(await visitorCounts()).toEqual([5]);
  });

  test("resets at midnight UTC", async () => {
    clock = new Date("2026-03-10T23:59:59.999Z");
    for (let i = 0; i < 5; i++) await (await admit()).settle("0.01");
    expect(await refusal()).toBe("visitor-limit");

    clock = new Date("2026-03-11T00:00:00Z");
    expect(await refusal()).toBeUndefined();
  });

  test("applies to everyone without an IP address together", async () => {
    for (let i = 0; i < 5; i++) {
      const admission = await limitsFor(null).admit();
      if ("reservation" in admission) await admission.reservation.settle("0");
    }

    expect(await limitsFor(null).admit()).toEqual({ refused: "visitor-limit" });
  });

  test("stores no IP address", async () => {
    await admit("203.0.113.1");

    const [row] = await database.db.select().from(dailyVisitorSummaries);
    expect(row.visitorId).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain("203.0.113.1");
  });
});

describe("daily cap", () => {
  test("lets a call start just below $1, even if it may go over", async () => {
    await spendToday("0.999999");

    expect(await refusal()).toBeUndefined();
    expect(await spend()).toEqual({ "2026-03-10": 1.499999 });
  });

  test("refuses a call at $1, and gives the visitor's attempt back", async () => {
    await spendToday("1.00");

    expect(await refusal()).toBe("daily-cap");
    expect((await visitorCounts()).toSorted()).toEqual([0, 1]);
    expect(await spend()).toEqual({ "2026-03-10": 1 });
  });

  test("counts simultaneous calls in progress", async () => {
    const refusals = await Promise.all(
      Array.from({ length: 8 }, (_, i) => refusal(`203.0.113.${i}`)),
    );

    expect(refusals.filter((reason) => !reason)).toHaveLength(2);
    expect(refusals.filter((r) => r === "daily-cap")).toHaveLength(6);
    expect(await spend()).toEqual({ "2026-03-10": 1 });
  });

  test("resets at midnight UTC", async () => {
    clock = new Date("2026-03-10T23:59:59.999Z");
    await spendToday("1.2");
    expect(await refusal()).toBe("daily-cap");

    clock = new Date("2026-03-11T00:00:00Z");
    expect(await refusal()).toBeUndefined();
  });
});

describe("reservation", () => {
  test("counts $0.50 until the actual cost replaces it", async () => {
    const reservation = await admit();
    expect(await spend()).toEqual({ "2026-03-10": 0.5 });

    await reservation.settle("0.2634");

    expect(await spend()).toEqual({ "2026-03-10": 0.2634 });
    expect(await visitorCounts()).toEqual([1]);
  });

  test("settles on the day it was made, after midnight", async () => {
    clock = new Date("2026-03-10T23:59:00Z");
    const reservation = await admit();
    clock = new Date("2026-03-11T00:01:00Z");
    await admit();

    await reservation.settle("0.3");

    expect(await spend()).toEqual({ "2026-03-10": 0.3, "2026-03-11": 0.5 });
  });

  test("gives back the amount and the attempt, also after midnight", async () => {
    clock = new Date("2026-03-10T23:59:00Z");
    const reservation = await admit();
    clock = new Date("2026-03-11T00:01:00Z");

    await reservation.release();

    expect(await spend()).toEqual({ "2026-03-10": 0 });
    expect(await visitorCounts()).toEqual([0]);
  });

  test("stays counted, without failing, when settling fails", async () => {
    const failing: UsageStore = {
      ...store,
      settleSpend: () => Promise.reject(new Error("database down")),
    };
    const admission = await limitsFor("203.0.113.1", {
      store: failing,
    }).admit();
    if ("refused" in admission) throw new Error("Refused");

    await admission.reservation.settle("0.1");

    expect(await spend()).toEqual({ "2026-03-10": 0.5 });
    expect(consoleError).toHaveBeenCalledWith(
      "Error adjusting the daily usage:",
      "database down",
    );
  });
});

describe("when a visitor's attempt can't be given back", () => {
  const failing = (): UsageStore => ({
    ...store,
    uncountVisitorSummary: () => Promise.reject(new Error("database down")),
  });

  test("still refuses for the daily cap", async () => {
    await spendToday("1");

    expect(
      await limitsFor("203.0.113.1", { store: failing() }).admit(),
    ).toEqual({ refused: "daily-cap" });
    expect(consoleError).toHaveBeenCalledTimes(1);
  });

  test("still gives back the amount on release", async () => {
    const admission = await limitsFor("203.0.113.1", {
      store: failing(),
    }).admit();
    if ("refused" in admission) throw new Error("Refused");

    await admission.reservation.release();

    expect(await spend()).toEqual({ "2026-03-10": 0 });
    expect(await visitorCounts()).toEqual([1]);
  });
});

describe("when the limits can't be checked", () => {
  test.each([undefined, ""])(
    "rejects with a secret of %p, counting nothing",
    async (secret) => {
      const limits = limitsFor("203.0.113.1", { getSecret: () => secret });

      await expect(limits.admit()).rejects.toThrow("VISITOR_ID_SECRET");
      expect(await visitorCounts()).toEqual([]);
    },
  );

  test("rejects when the visitor's count fails", async () => {
    const limits = limitsFor("203.0.113.1", {
      store: {
        ...store,
        countVisitorSummary: () => Promise.reject(new Error("database down")),
      },
    });

    await expect(limits.admit()).rejects.toThrow("database down");
    expect(await spend()).toEqual({});
  });

  test("rejects when reserving fails, and gives the attempt back", async () => {
    const limits = limitsFor("203.0.113.1", {
      store: {
        ...store,
        reserveSpend: () => Promise.reject(new Error("database down")),
      },
    });

    await expect(limits.admit()).rejects.toThrow("database down");
    expect(await visitorCounts()).toEqual([0]);
  });
});
