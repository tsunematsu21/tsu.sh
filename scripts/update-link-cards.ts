import { glob, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import openGraphScraper from "open-graph-scraper";
import { markdownToMdast, mdxToMdast } from "satteri";
import { getLinkCardUrl } from "../src/satteri/link-card-url.ts";
import type { LinkMetadata } from "../src/satteri/link-metadata.ts";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/127.0.0.0 Safari/537.36";
const root = fileURLToPath(new URL("../", import.meta.url));
const cachePath = join(root, "src/contents/link-cards.json");

type Cache = Record<string, LinkMetadata>;

const collectLinkCardUrls = (source: string, mdx: boolean) => {
  const parse = mdx ? mdxToMdast : markdownToMdast;
  const tree = parse(source, {
    features: { gfm: true, smartPunctuation: true },
  });

  return tree.children.flatMap((node) => {
    const url = getLinkCardUrl(node);
    return url ? [url.href] : [];
  });
};

const normalizeUrl = (value: string | undefined, baseUrl: URL) => {
  if (!value) {
    return;
  }

  try {
    const url = new URL(value, baseUrl);
    return ["http:", "https:"].includes(url.protocol) ? url.href : undefined;
  } catch {
    return;
  }
};

const fetchLinkMetadata = async (
  url: URL,
): Promise<LinkMetadata | undefined> => {
  try {
    const { error, result } = await openGraphScraper({
      url: url.href,
      timeout: 5,
      fetchOptions: { headers: { "user-agent": USER_AGENT } },
    });

    if (error) {
      return;
    }

    return {
      title: result.ogTitle ?? url.hostname,
      description: result.ogDescription,
      favicon:
        normalizeUrl(result.favicon, url) ??
        `https://www.google.com/s2/favicons?domain=${url.hostname}`,
      image: normalizeUrl(result.ogImage?.[0]?.url, url),
    };
  } catch {
    return;
  }
};

const updateCache = async (
  urls: Iterable<string>,
  previous: Cache,
  refresh: boolean,
) => {
  const entries: [string, LinkMetadata][] = [];
  const failed: string[] = [];

  for (const href of [...new Set(urls)].sort()) {
    const cached = previous[href];
    if (cached && !refresh) {
      entries.push([href, cached]);
      continue;
    }

    const metadata = await fetchLinkMetadata(new URL(href));
    if (!metadata) {
      failed.push(href);
    }

    const value = metadata ?? cached;
    if (value) {
      entries.push([href, value]);
    }
  }

  return { cache: Object.fromEntries(entries) as Cache, failed };
};

const main = async () => {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--refresh")) {
    throw new Error("Usage: node scripts/update-link-cards.ts [--refresh]");
  }

  const urls = new Set<string>();
  for await (const path of glob(
    [
      "src/contents/posts/**/index.md",
      "src/pages/**/*.md",
      "src/pages/**/*.mdx",
    ],
    { cwd: root },
  )) {
    const source = await readFile(join(root, path), "utf8");
    for (const href of collectLinkCardUrls(source, path.endsWith(".mdx"))) {
      urls.add(href);
    }
  }

  const previous = JSON.parse(await readFile(cachePath, "utf8")) as Cache;
  const { cache, failed } = await updateCache(
    urls,
    previous,
    args.includes("--refresh"),
  );

  for (const href of failed) {
    console.warn(`Could not fetch link card metadata: ${href}`);
  }

  await writeFile(cachePath, `${JSON.stringify(cache, null, 2)}\n`);
  console.log(`Cached ${Object.keys(cache).length}/${urls.size} link cards.`);
};

await main();
