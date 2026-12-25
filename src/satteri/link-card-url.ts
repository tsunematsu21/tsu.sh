import type { MdastNode } from "satteri";
import { getExternalUrl } from "./url.ts";

export const getLinkCardUrl = (node: Readonly<MdastNode>) => {
  if (node.type !== "paragraph" || node.children.length !== 1) {
    return;
  }

  const [link] = node.children;
  if (
    link?.type !== "link" ||
    link.children.length !== 1 ||
    link.children[0]?.type !== "text" ||
    link.children[0].value !== link.url
  ) {
    return;
  }

  return getExternalUrl(link.url);
};
