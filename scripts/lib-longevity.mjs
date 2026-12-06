// v10.3: extractable, testable module for Fragrantica's user-voted longevity + sillage.
// Extracted from fragrantica-extract.mjs so it can be unit-tested against a realistic HTML
// fixture (Fragrantica is Cloudflare-blocked from the sandbox, so we test against a synthetic
// page that mirrors the real voting-section structure).
//
// The voting section labels each value with a percentage (the share of user votes):
//   longevity: weak / moderate / long lasting / very long lasting
//   sillage:   intimate / moderate / strong / enormous
// We parse the percentage nearest each value and pick the MAX-voted one. If no percentages are
// present (older page shape), we fall back to the first value found in a best→worst priority.
//
// OVERLAP FIX (caught by the unit test): 'long lasting' is a substring of 'very long lasting',
// so a naive /long lasting/ matched inside 'very long lasting' and stole its percentage. We add a
// negative lookbehind excluding the prefix of any longer value that ends with this one.

const LONG_VALS = ['very long lasting', 'long lasting', 'moderate', 'weak'];
const SIL_VALS = ['enormous', 'strong', 'moderate', 'intimate'];

function valRegex(v, allVals) {
  // escape regex-special chars in the literal text FIRST, then allow flexible whitespace between
  // words. (Doing it the other way round double-escapes the \s+ we just inserted — caught by the
  // unit test: the lookbehind became 'very\\s\+' and never matched.)
  const mk = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
  const core = mk(v);
  // For any OTHER value that ends with this one (e.g. 'very long lasting' ends with 'long lasting'),
  // exclude that value's prefix so we don't match inside the longer value.
  const guards = [];
  for (const other of allVals) {
    if (other === v || other.length <= v.length) continue;
    if (other.endsWith(v)) guards.push(mk(other.slice(0, other.length - v.length)));
  }
  const lookbehind = guards.length ? '(?<!(?:' + guards.join('|') + '))' : '';
  return new RegExp(lookbehind + core, 'i');
}

// find the percentage (NN%) nearest to a value occurrence within ~160 chars after it.
function nearestPct(block, re) {
  const m = block.match(re);
  if (!m) return -1;
  const after = block.slice(m.index, m.index + 160);
  // match "NN%" as a vote share, OR width:NN% in an inline style (Fragrantica bar widths).
  const pm = after.match(/(\d{1,3})\s*%/) || after.match(/width:\s*(\d{1,3})\s*%/i);
  return pm ? parseInt(pm[1], 10) : -1;
}

export function parseLongevitySillage(html) {
  const result = { longevity: null, sillage: null };
  if (!html) return result;
  const longBlock = (html.match(/longevity[\s\S]{0,900}/i) || [])[0] || '';
  const silBlock = (html.match(/sillage[\s\S]{0,900}/i) || [])[0] || '';

  function topVote(block, vals) {
    let best = null, bestPct = -1;
    for (const v of vals) {
      const pct = nearestPct(block, valRegex(v, vals));
      if (pct > bestPct) { bestPct = pct; best = v; }
    }
    // fallback: if no percentages were found at all, pick the first value present (best→worst order)
    if (bestPct < 0) {
      for (const v of vals) {
        if (valRegex(v, vals).test(block)) { best = v; break; }
      }
    }
    return best;
  }

  result.longevity = topVote(longBlock, LONG_VALS);
  result.sillage = topVote(silBlock, SIL_VALS);
  return result;
}
