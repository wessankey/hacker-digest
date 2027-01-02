import { describe, expect, test } from "bun:test";
import { createVisitorId } from "./visitorId";

const day = "2026-03-10";
const idOf = (ip: string | null) => createVisitorId(ip, day, "secret");

describe("createVisitorId", () => {
  test("is a hash that doesn't contain the address", () => {
    expect(idOf("203.0.113.7")).toMatch(/^[0-9a-f]{64}$/);
  });

  test.each([
    ["the same IPv4 address", "203.0.113.7", "203.0.113.7"],
    ["IPv6 addresses in one /64", "2001:db8:1:2::1", "2001:db8:1:2:a:b:c:d"],
    [
      "two spellings of an IPv6 address",
      "2001:DB8:0:0:0:0:0:1",
      "2001:0db8::0001",
    ],
    ["an IPv4-mapped IPv6 address", "::ffff:203.0.113.7", "203.0.113.7"],
    ["a mapped address in hexadecimal", "::ffff:cb00:7107", "203.0.113.7"],
    [
      "a list starting with the address",
      "203.0.113.7, 10.0.0.1",
      "203.0.113.7",
    ],
    ["no address and an unusable one", null, "not an address"],
  ])("treats %s as one visitor", (_, one, other) => {
    expect(idOf(one)).toBe(idOf(other));
  });

  test.each([
    ["IPv4 addresses", "203.0.113.7", "203.0.113.8"],
    ["IPv6 /64s", "2001:db8:1:2::1", "2001:db8:1:3::1"],
    ["mapped addresses", "::ffff:203.0.113.7", "::ffff:203.0.113.8"],
    ["an address and none", "203.0.113.7", null],
  ])("tells apart different %s", (_, one, other) => {
    expect(idOf(one)).not.toBe(idOf(other));
  });

  test("changes with the day and with the secret", () => {
    const ip = "203.0.113.7";
    expect(createVisitorId(ip, "2026-03-11", "secret")).not.toBe(idOf(ip));
    expect(createVisitorId(ip, day, "other")).not.toBe(idOf(ip));
  });
});
