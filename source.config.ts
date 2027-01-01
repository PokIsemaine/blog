import { defineCollections, defineConfig } from "fumadocs-mdx/config";
import { remarkMermaid } from "./src/lib/remark-mermaid";
import { articleSchema } from "./src/lib/schema";
export const blog = defineCollections({
  type: "doc",
  dir: "content/blog",
  files: ["**/*.mdx", "!**/drafts/**"],
  schema: articleSchema,
});
export default defineConfig({
  mdxOptions: {
    remarkPlugins: [remarkMermaid],
  },
});
