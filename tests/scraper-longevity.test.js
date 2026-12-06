import { describe, it, expect } from 'vitest';
import { parseLongevitySillage } from '../scripts/lib-longevity.mjs';

// A realistic Fragrantica voting-section fixture (mirrors the real page structure: each value
// followed by its vote-share percentage as both visible "NN%" text AND a bar width). Fragrantica
// is Cloudflare-blocked from the sandbox (HTTP 403 on both curl + WebFetch), so the function is
// validated offline against this synthetic-but-accurate fixture.
const FIXTURE = `<html><body>
<div class="vote-box">
  <h3>longevity</h3>
  <div class="vote-option"><span>very long lasting</span><span class="vote-bar" style="width:12%">12%</span></div>
  <div class="vote-option"><span>long lasting</span><span class="vote-bar" style="width:42%">42%</span></div>
  <div class="vote-option"><span>moderate</span><span class="vote-bar" style="width:35%">35%</span></div>
  <div class="vote-option"><span>weak</span><span class="vote-bar" style="width:11%">11%</span></div>
</div>
<div class="vote-box">
  <h3>sillage</h3>
  <div class="vote-option"><span>enormous</span><span class="vote-bar" style="width:5%">5%</span></div>
  <div class="vote-option"><span>strong</span><span class="vote-bar" style="width:38%">38%</span></div>
  <div class="vote-option"><span>moderate</span><span class="vote-bar" style="width:45%">45%</span></div>
  <div class="vote-option"><span>intimate</span><span class="vote-bar" style="width:12%">12%</span></div>
</div>
</body></html>`;

describe('parseLongevitySillage', () => {
  it('picks the MAX-voted longevity (42% → long lasting)', () => {
    expect(parseLongevitySillage(FIXTURE).longevity).toBe('long lasting');
  });
  it('picks the MAX-voted sillage (45% → moderate)', () => {
    expect(parseLongevitySillage(FIXTURE).sillage).toBe('moderate');
  });
  it('does NOT pick the highest-priority value when it has fewer votes', () => {
    // 'very long lasting' is first in priority order but has only 12% → must lose to 'long lasting' (42%).
    expect(parseLongevitySillage(FIXTURE).longevity).not.toBe('very long lasting');
  });
  it('parses bar-width percentages (style="width:NN%") when no visible "NN%" text', () => {
    const w = `<div><h3>longevity</h3>
      <div>very long lasting <div style="width:8%"></div></div>
      <div>long lasting <div style="width:51%"></div></div>
      <div>moderate <div style="width:30%"></div></div>
      <div>weak <div style="width:11%"></div></div></div>`;
    expect(parseLongevitySillage(w).longevity).toBe('long lasting');
  });
  it('returns nulls when the voting section is absent', () => {
    const r = parseLongevitySillage('<html><body>no votes here</body></html>');
    expect(r.longevity).toBeNull();
    expect(r.sillage).toBeNull();
  });
  it('returns nulls for empty input', () => {
    expect(parseLongevitySillage('')).toEqual({ longevity: null, sillage: null });
  });
  it('fallback: when no percentages present, picks first value found (best→worst order)', () => {
    const noPct = `<div><h3>longevity</h3><div>moderate</div><div>weak</div></div>
      <div><h3>sillage</h3><div>intimate</div></div>`;
    const r = parseLongevitySillage(noPct);
    // longevity: 'very long lasting' absent → 'long lasting' absent → 'moderate' present.
    expect(r.longevity).toBe('moderate');
    // sillage: 'enormous' absent → 'strong' absent → 'moderate' absent → 'intimate' present.
    expect(r.sillage).toBe('intimate');
  });
});
