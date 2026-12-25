import { createHash } from "node:crypto";
import { defineMdastPlugin } from "satteri";
import cache from "../contents/link-cards.json" with { type: "json" };
import { getLinkCardUrl } from "./link-card-url";
import type { LinkMetadata } from "./link-metadata";

const LINK_CARD_CLASS = "link-card";
const metadataCache: Record<string, LinkMetadata> = cache;
const warnedUrls = new Set<string>();

const htmlEntities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) => htmlEntities[character] ?? character,
  );

const renderLinkCard = (url: URL, metadata: LinkMetadata) => {
  const href = escapeHtml(url.href);
  const title = escapeHtml(metadata.title);
  const description = metadata.description
    ? `<div class="link-card__description">${escapeHtml(metadata.description)}</div>`
    : "";
  const image = metadata.image
    ? `<div class="link-card__thumbnail"><img src="${escapeHtml(metadata.image)}" class="link-card__image" alt="" loading="lazy"></div>`
    : "";
  const mainClass = metadata.image
    ? "link-card__main"
    : "link-card__main link-card__main--full";

  return [
    '<div class="link-card__container">',
    `<a href="${href}" target="_blank" rel="noopener noreferrer" class="${LINK_CARD_CLASS}">`,
    `<div class="${mainClass}">`,
    '<div class="link-card__content">',
    `<div class="link-card__title">${title}</div>`,
    description,
    "</div>",
    '<div class="link-card__meta">',
    `<img src="${escapeHtml(metadata.favicon)}" class="link-card__favicon" width="14" height="14" alt="">`,
    `<span class="link-card__url">${escapeHtml(url.hostname)}</span>`,
    "</div>",
    "</div>",
    image,
    "</a>",
    "</div>",
  ].join("");
};

export const linkCards = defineMdastPlugin({
  // Include the cache contents in Astro's config digest so unchanged posts re-render after a refresh.
  name: `link-cards-${createHash("sha256").update(JSON.stringify(cache)).digest("hex")}`,
  paragraph(node, ctx) {
    if (ctx.parent(node)?.type !== "root") {
      return;
    }

    const url = getLinkCardUrl(node);
    if (!url) {
      return;
    }

    const metadata = metadataCache[url.href];
    if (!metadata) {
      if (!warnedUrls.has(url.href)) {
        warnedUrls.add(url.href);
        console.warn(
          `Missing link card metadata: ${url.href}. Run pnpm ogp:sync.`,
        );
      }
      return;
    }

    return {
      raw: renderLinkCard(url, metadata),
      mdxExpressions: false,
    };
  },
});
