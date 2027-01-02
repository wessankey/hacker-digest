import { createHmac } from "node:crypto";
import { isIPv4, isIPv6 } from "node:net";

/** The eight groups of an IPv6 address, in lower case without leading zeros. */
function ipv6Groups(address: string): string[] {
  // The URL parser also turns a dotted IPv4 ending into two groups.
  const canonical = new URL(`http://[${address}]`).hostname.slice(1, -1);
  const [start, end] = canonical
    .split("::")
    .map((part) => (part ? part.split(":") : []));
  if (!end) return start;
  const zeros = Array<string>(8 - start.length - end.length).fill("0");
  return [...start, ...zeros, ...end];
}

/**
 * What counts as one visitor: an IPv4 address, or an IPv6 /64, since a single
 * connection usually has a whole /64 to pick addresses from. Everyone without a
 * usable address counts as the same visitor.
 */
function visitorNetwork(ipHeader: string | null): string {
  // A list of addresses starts with the client's.
  const address = ipHeader?.split(",")[0].trim().replace(/%.*$/, "") ?? "";
  if (isIPv4(address)) return address;
  if (!isIPv6(address)) return "unknown";

  const groups = ipv6Groups(address);
  // An IPv4 address written as IPv6 (::ffff:a.b.c.d).
  if (groups.slice(0, 6).join(":") === "0:0:0:0:0:ffff") {
    return groups
      .slice(6)
      .map((group) => parseInt(group, 16))
      .flatMap((group) => [group >> 8, group & 0xff])
      .join(".");
  }
  return `${groups.slice(0, 4).join(":")}::/64`;
}

/**
 * Identifies a visitor for one day without revealing their IP address. The day
 * is part of the hash, so a visitor can't be followed from one day to the next.
 */
export function createVisitorId(
  ipHeader: string | null,
  day: string,
  secret: string,
): string {
  return createHmac("sha256", secret)
    .update(`${day} ${visitorNetwork(ipHeader)}`)
    .digest("hex");
}
