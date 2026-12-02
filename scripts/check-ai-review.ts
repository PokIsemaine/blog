import { readFile } from "node:fs/promises";
import { readReviewStatus } from "./review-markdown";

try {
  const status = readReviewStatus(
    await readFile(process.argv[2] || "ai-review.md", "utf8"),
  );
  console.log(`Review status: ${status}`);
  if (status !== "accept") process.exitCode = 1;
} catch {
  console.error(
    "Review not accepted: missing, unreadable or ambiguous status.",
  );
  process.exitCode = 1;
}
