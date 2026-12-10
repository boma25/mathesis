import { lookup as dnsLookup } from "node:dns";
import { BlockList, isIP } from "node:net";
import { Agent } from "undici";

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3], // multicast + reserved
] as const) blocked.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
  ["2001:db8::", 32],
] as const) blocked.addSubnet(net, prefix, "ipv6");

export function isBlockedIp(ip: string): boolean {
  const fam = isIP(ip);
  if (fam === 4) return blocked.check(ip, "ipv4");
  if (fam === 6) {
    const mapped = ip.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return blocked.check(mapped[1], "ipv4");
    return blocked.check(ip, "ipv6");
  }
  return true;
}

/** undici agent whose DNS lookup refuses private/loopback/link-local addresses, checked at connect time. */
export const safeAgent = new Agent({
  headersTimeout: 15_000,
  bodyTimeout: 30_000,
  connect: {
    timeout: 10_000,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    lookup: ((hostname: string, options: any, cb: any) => {
      dnsLookup(hostname, { ...options, all: true }, (err, addrs) => {
        if (err) return cb(err, "", 0);
        const list = Array.isArray(addrs) ? addrs : [];
        if (!list.length || list.some((a) => isBlockedIp(a.address))) {
          return cb(new Error("Blocked address"), "", 0);
        }
        if (options?.all) return cb(null, list);
        return cb(null, list[0].address, list[0].family);
      });
    }) as never,
  },
});

/** Rewrites GitHub "blob" page links to their raw file URL. */
export function normalizeUrl(u: URL): URL {
  if (u.hostname === "github.com") {
    const m = u.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
    if (m) return new URL(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`);
  }
  return u;
}

export function checkTarget(u: URL): string | null {
  if (u.protocol !== "http:" && u.protocol !== "https:") return "Only http(s) links are supported";
  if (u.username || u.password) return "Credentials in URLs are not allowed";
  if (u.port && u.port !== "80" && u.port !== "443") return "Only standard ports are allowed";
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && isBlockedIp(host)) return "Blocked address";
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) return "Blocked address";
  return null;
}
