import { loader } from "fumadocs-core/source";
import { defineDocs } from "fumadocs-mdx/macro";

const etpaDocs = defineDocs({
  dir: "content/etpa",
});

export const source = loader({
  baseUrl: "/projects/etpa",
  source: etpaDocs.toFumadocsSource(),
});
