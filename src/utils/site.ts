/** The site an article is on, or nothing for a story without a link. */
export function siteOf(url: string | undefined) {
  if (!url) return undefined;
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== "http:" && protocol !== "https:") return undefined;
    return hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
}
