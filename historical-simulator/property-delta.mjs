// Compare only information already available to the observer. No world reads.
// Use fixed-point BigInt values in the property's declared unit and scale.
export const informationSources = Object.freeze([
  "sensed", "observed", "estimated", "assumed", "reported", "memorized"
]);

// The code is durable. Symbols carry no judgment about desirability.
const descriptors = {
  unknown:     ["?",  "unknown",    "unknown"],
  unchanged:   ["=",  "unchanged",  "none"],
  approximate: ["≈",  "unchanged",  "none"],
  suspected:   ["Δ?", "suspected",  "unknown"],
  changed:     ["Δ",  "recognized", "unknown"],
  "maybe-up":  ["↑?", "suspected",  "up"],
  "maybe-down":["↓?", "suspected",  "down"],
  up:          ["↑",  "recognized", "up"],
  down:        ["↓",  "recognized", "down"],
  fluctuating: ["↕",  "recognized", "mixed"],
  replaced:    ["↔",  "recognized", "inapplicable"],
  added:       ["+",  "recognized", "inapplicable"],
  removed:     ["−",  "recognized", "inapplicable"],
  conflicting: ["≠",  "unknown",    "unknown"]
};
const magnitudes = ["unknown","negligible","slight","noticeable","substantial","extreme"];
const nat = x => typeof x === "bigint" && x >= 0n;
const numeric = ["numeric","measurement","temporal"];
const nominal = ["text","categorical","entity","boolean","spatial","composite"];
const text = v => typeof v === "string" && v.length > 0 && v.length <= 256;
const distinct = xs => Array.isArray(xs) && xs.length <= 256 &&
  new Set(xs).size === xs.length && [...xs].every(text);

export function describeDelta(code, {
  magnitude = code === "approximate" ? "negligible" : "unknown",
  amount = null, quantification = amount === null ? "unknown" : "exact",
  interpretation = null
} = {}) {
  if (typeof code !== "string" || !Object.hasOwn(descriptors,code) ||
      !magnitudes.includes(magnitude) || interpretation !== null && !text(interpretation))
    throw Error("Invalid delta descriptor");
  const [symbol,detection,direction] = descriptors[code];
  if (amount === null ? quantification !== "unknown" :
      typeof amount !== "bigint" || !["exact","approximate"].includes(quantification) ||
      !(amount === 0n ? code === "unchanged" :
        amount > 0n ? direction === "up" : direction === "down"))
    throw Error("Inconsistent delta amount");
  if ((["unknown","unchanged","conflicting"].includes(code) && magnitude !== "unknown") ||
      (code === "approximate" && magnitude !== "negligible"))
    throw Error("Inconsistent delta magnitude");
  const double = ["up","down"].includes(code) && ["substantial","extreme"].includes(magnitude);
  return {code,symbol:double ? symbol.repeat(2) : symbol,detection,direction,
    magnitude,amount,quantification,interpretation};
}

function policyFor({type,unit=null,order=null,interval=0n,tolerance=0n,substantial=null}) {
  const ordered = numeric.includes(type);
  if (!(ordered || nominal.includes(type) || type === "collection" || type === "ordinal") ||
      !nat(interval) || !nat(tolerance) || substantial !== null && (!nat(substantial) || substantial <= tolerance) ||
      !ordered && (tolerance !== 0n || substantial !== null) ||
      (type === "ordinal" ? !distinct(order) || order.length < 2 : order !== null) ||
      (type === "measurement" ? !text(unit) : unit !== null))
    throw Error("Invalid property comparison policy");
  return {type,unit,order,interval,tolerance,substantial};
}

function sampleFor(p, row) {
  const {observedAt,source,confidence,precision="unknown",unit=null} = row;
  if (!nat(observedAt) || !informationSources.includes(source) ||
      !nat(confidence) || confidence > 1000000n || !["exact","approximate","unknown"].includes(precision))
    throw Error("Invalid property source");
  const meta = {source,observedAt,confidence};
  if (Object.hasOwn(row,"change")) {
    if (!row.change || Object.hasOwn(row,"value") || unit !== null || row.change.amount != null ||
        row.since != null && (!nat(row.since) || row.since > observedAt))
      throw Error("Invalid independent change");
    return {...meta,since:row.since ?? null,change:describeDelta(row.change.code,row.change)};
  }
  const v = row.value;
  const valid = numeric.includes(p.type) ? typeof v === "bigint" :
    p.type === "boolean" ? typeof v === "boolean" :
    p.type === "ordinal" ? p.order.includes(v) :
    p.type === "collection" ? distinct(v) : text(v);
  if (!valid || p.unit !== unit) throw Error("Invalid property value or unit");
  return {...meta,unit,precision,value:p.type === "collection" ? [...v].sort() : v};
}

function equal(a,b) {
  return Array.isArray(a) ? a.length === b.length && a.every((v,i) => v === b[i]) : a === b;
}

function compare(p,current,previous) {
  const a = previous.value, b = current.value;
  if (equal(a,b)) return describeDelta("unchanged");
  if (numeric.includes(p.type)) {
    const difference = b-a, size = difference < 0n ? -difference : difference;
    if (size <= p.tolerance) return describeDelta("approximate");
    const precision = [current.precision,previous.precision];
    const amount = precision.includes("unknown") ? null : difference;
    return describeDelta(difference > 0n ? "up" : "down", {
      magnitude:p.substantial !== null && size >= p.substantial ? "substantial" : "unknown",
      amount, quantification:amount === null ? "unknown" : precision.includes("approximate") ? "approximate" : "exact"
    });
  }
  if (p.type === "ordinal") return describeDelta(p.order.indexOf(b) > p.order.indexOf(a) ? "up" : "down");
  if (p.type === "collection") {
    if (a.every(v => b.includes(v))) return describeDelta("added");
    if (b.every(v => a.includes(v))) return describeDelta("removed");
  }
  return describeDelta(["spatial","composite"].includes(p.type) ? "changed" : "replaced");
}

// Rows are in acquisition order. Stable ties prefer the last received claim.
// Time always denotes the underlying observation, even for a new recall.
export function resolveProperty(policy, rows) {
  const p = policyFor(policy);
  if (!Array.isArray(rows) || rows.length > 64) throw Error("Invalid property window");
  const ordered = [...rows].map(row => sampleFor(p,row)).reverse()
    .sort((a,b) => a.observedAt > b.observedAt ? -1 : a.observedAt < b.observedAt ? 1 : 0);
  const values = ordered.filter(r => !r.change);
  const current = values[0] ?? null;
  const prior = values.find(r => r.observedAt < current.observedAt &&
    current.observedAt-r.observedAt >= p.interval) ?? null;
  const disagreeing = row => values.find(r => r.observedAt === row.observedAt && !equal(r.value,row.value));
  const previous = prior && !disagreeing(prior) ? prior : null;
  const cue = ordered.find(r => r.change);
  let delta = {...describeDelta("unknown"),source:null,observedAt:null,since:null,confidence:null};
  if (cue && (!current || cue.observedAt >= current.observedAt)) {
    const {change,...meta} = cue;
    delta = {...change,...meta};
  } else if (current) {
    const conflict = disagreeing(current);
    if (conflict || previous) {
      const base = conflict ?? previous;
      delta = {...(conflict ? describeDelta("conflicting") : compare(p,current,base)),
        source:"estimated",observedAt:current.observedAt,since:base.observedAt,
        confidence:current.confidence < base.confidence ? current.confidence : base.confidence};
    }
  }
  return {type:p.type,unit:p.unit,current,previous,delta};
}
