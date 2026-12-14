// Print the nightly #fact-check digest without posting it, from production's numbers.
// Needs PROD_KV_REST_API_URL and PROD_KV_REST_API_READ_ONLY_TOKEN in .env.local (read-only:
// nothing here can write). With no prod keys it runs on the empty in-memory store.
//   npx tsx scripts/digest-dry.ts [today=YYYY-MM-DD]   (digests the day before `today`)
import { existsSync, readFileSync } from "node:fs";

const env = existsSync(".env.local")
  ? Object.fromEntries(
      readFileSync(".env.local", "utf8")
        .split(/\r?\n/)
        .map((l) => l.match(/^\s*(PROD_KV_REST_API_URL|PROD_KV_REST_API_READ_ONLY_TOKEN)\s*=\s*"?([^"]*)"?\s*$/))
        .filter((m): m is RegExpMatchArray => Boolean(m))
        .map((m) => [m[1], m[2]]),
    )
  : {};
// point the app's store at production, read-only, before it loads
for (const k of ["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN"]) delete process.env[k];
if (env.PROD_KV_REST_API_URL && env.PROD_KV_REST_API_READ_ONLY_TOKEN) {
  process.env.UPSTASH_REDIS_REST_URL = env.PROD_KV_REST_API_URL;
  process.env.UPSTASH_REDIS_REST_TOKEN = env.PROD_KV_REST_API_READ_ONLY_TOKEN;
} else console.error("No PROD_KV_* keys in .env.local: using the empty in-memory store.\n");

async function main() {
  const { digestText } = await import("../src/lib/digest");
  const { todayKey } = await import("../src/lib/day");
  console.log(await digestText(process.argv[2] ?? todayKey()));
}

main();
