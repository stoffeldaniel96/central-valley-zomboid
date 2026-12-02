import { performance } from "node:perf_hooks";
import { runBenchmark, runDeadlineBurst } from "./heterogeneous.mjs";

const config = {};
let burst = false;
for (const arg of process.argv.slice(2)) {
  if (arg === "--burst") { burst = true; continue; }
  const match = /^--(regions|pairs|scale|seed|ticks|budget)=(\d+)$/.exec(arg);
  if (!match) throw Error("Unknown argument: " + arg);
  config[match[1]] = Number(match[2]);
}
const instrument = {
  now: () => performance.now(),
  memory: () => {
    const { rss, heapUsed, heapTotal, external, arrayBuffers } = process.memoryUsage();
    return { rss, heapUsed, heapTotal, external, arrayBuffers };
  }
};
const result = burst ? runDeadlineBurst(config, instrument) : runBenchmark(config, instrument);
console.log(JSON.stringify({
  environment: { node: process.version, platform: process.platform, arch: process.arch, peakRssKiB: process.resourceUsage().maxRSS },
  ...result
}, null, 2));
