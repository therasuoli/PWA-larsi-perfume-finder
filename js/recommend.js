/* Larsi Perfume Finder — Smart Recommendation Engine (v7.7)
 *
 * Implements content-based + collaborative-filtering-light recommendations:
 *   - Content-based: matches by notes, family, accords, character overlap
 *   - Collaborative signals: uses the user's favourites, ratings, wardrobe
 *   - Trending: most-viewed perfumes from analytics (local only)
 *   - Explainable: every recommendation comes with human-readable reasons
 *
 * MODULES:
 *   - "Because you liked X" — finds perfumes similar to user's favourites
 *   - "Trending now" — most-viewed perfumes (from local analytics)
 *   - "Perfect for today" — weather + season aware recommendations
 *   - "Discover" — guided quiz with explainable results
 */
(function () {
  'use strict';
  const LPF = (window.LPF = window.LPF || {});

  // ─── Content-based similarity (reuses algo.similarLocal) ──────────────────
  /**
   * Finds perfumes similar to a given set of "liked" perfumes.
   * Uses the existing similarLocal algorithm (IDF-weighted note overlap).
   * @param {Array} likedIds — IDs of perfumes the user liked
   * @param {Array} items — full catalogue
   * @param {object} ctx — pre-built similarContext
   * @param {object} opts — { maxResults, disliked }
   * @returns {Array<{p, score, reasons}>} — deduplicated, ranked
   */
  function becauseYouLiked(likedIds, items, ctx, opts) {
    if (!likedIds || !likedIds.length || !items || !items.length) return [];
    // Guard the algo dependency — a caller passing a raw (un-prepared) perfume or a null ctx
    // used to throw inside algo.similarLocal on `p._nl.forEach`, breaking the whole home section.
    if (!LPF.algo || !LPF.algo.similarLocal || !ctx) return [];
    const maxResults = (opts && opts.maxResults) || 10;
    const disliked = (opts && opts.disliked) || new Set();
    const likedSet = new Set(likedIds);
    const scored = new Map(); // id → {p, score, reasons}

    for (const id of likedIds) {
      const p = items.find(x => x.id === id);
      if (!p || !p._nl) continue; // skip records that weren't run through algo.prepare
      const sims = LPF.algo.similarLocal(p, items, ctx, { disliked });
      for (const s of sims) {
        if (likedSet.has(s.p.id)) continue; // don't recommend what they already liked
        const existing = scored.get(s.p.id);
        const reason = `شبیه به ${p.name}`;
        if (existing) {
          existing.score = Math.max(existing.score, s.score);
          if (!existing.reasons.includes(reason)) existing.reasons.push(reason);
        } else {
          scored.set(s.p.id, { p: s.p, score: s.score, reasons: [reason] });
        }
      }
    }
    const sorted = [...scored.values()].sort((a, b) => b.score - a.score);
    // Diversity: cap at max 2 per brand so the user never sees 10 near-identical perfumes
    // from a single house. Pad from the remaining sorted list if room is left.
    return enforceBrandDiversity(sorted, maxResults);
  }

  /** Caps recommendations at `cap` per brand, then pads from the remaining sorted list. */
  function enforceBrandDiversity(sorted, maxResults, cap) {
    const brandCap = cap || 2;
    const byBrand = new Map();
    const diverse = [];
    const leftovers = [];
    for (const r of sorted) {
      const cnt = byBrand.get(r.p.brand) || 0;
      if (cnt < brandCap) { byBrand.set(r.p.brand, cnt + 1); diverse.push(r); }
      else leftovers.push(r);
      if (diverse.length >= maxResults) break;
    }
    // If we couldn't reach maxResults with the cap, fill the rest from leftovers (still better than a short list).
    for (const r of leftovers) {
      if (diverse.length >= maxResults) break;
      diverse.push(r);
    }
    return diverse.slice(0, maxResults);
  }

  // ─── Trending (from local analytics) ─────────────────────────────────────
  /**
   * Returns the most-viewed perfumes from local analytics data.
   * Falls back to "most data-rich" perfumes if analytics is empty.
   */
  function trendingNow(items, opts) {
    if (!items || !items.length) return [];
    const maxResults = (opts && opts.maxResults) || 10;
    const analytics = LPF.analytics ? LPF.analytics.read() : null;
    // v10.2 fix: analytics.read().topPerfumes is a plain OBJECT (id → open count), not an array —
    // the old `.length` guard was always falsy so this branch never ran. Convert via Object.entries
    // (which yields the [id, count] pairs the code below expects) and sort by open count.
    const topPerfumes = (analytics && analytics.topPerfumes)
      ? Object.entries(analytics.topPerfumes).sort((a, b) => b[1] - a[1])
      : [];
    // If we have analytics, use topPerfumes
    if (topPerfumes.length) {
      const byId = new Map(items.map(p => [p.id, p]));
      const results = topPerfumes
        .map(([id, opens]) => {
          const p = byId.get(id);
          if (!p || p.deleted) return null;
          return { p, score: opens, reasons: [`${opens} بازدید`] };
        })
        .filter(Boolean)
        .slice(0, maxResults);
      if (results.length >= 3) return results;
      // Pad real results (1-2 entries) with rich perfumes instead of discarding them.
      if (results.length) {
        const seen = new Set(results.map(r => r.p.id));
        const pad = items
          .filter(p => !p.deleted && p.year && (p.top || p.notes) && !seen.has(p.id))
          .sort((a, b) => richness(b) - richness(a))
          .slice(0, maxResults - results.length)
          .map(p => ({ p, score: richness(p), reasons: ['دادهٔ کامل'] }));
        return [...results, ...pad].slice(0, maxResults);
      }
    }
    // Fallback (fresh user / no analytics): perfumes with the richest data, ROTATED BY LOCAL DAY
    // so the «پیشنهاد امروز» rail changes daily (stable within one local day; new day → new window).
    // v10.1: previously always sliced the same top-richness set → "doesn't change daily".
    const pool = items
      .filter(p => !p.deleted && p.year && (p.top || p.notes))
      .sort((a, b) => richness(b) - richness(a))
      .slice(0, 60);
    if (!pool.length) return items.filter(p => !p.deleted).slice(0, maxResults).map(p => ({ p, score: 0, reasons: ['پیشنهاد لارسی'] }));
    const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined });
    let hh = 2166136261; for (let i = 0; i < todayKey.length; i++) { hh ^= todayKey.charCodeAt(i); hh = Math.imul(hh, 16777619); }
    const daySeed = (hh >>> 0);
    const stride = 1 + (daySeed % 7);
    const picked = []; const taken = new Set();
    for (let i = 0; picked.length < maxResults && i < pool.length * 2; i++) {
      let idx = (daySeed + i * stride) % pool.length;
      if (taken.has(idx)) { for (let j = 1; j < pool.length; j++) { const k = (idx + j) % pool.length; if (!taken.has(k)) { idx = k; break; } } }
      if (taken.has(idx)) break;
      taken.add(idx); picked.push(pool[idx]);
    }
    return picked.map(p => ({ p, score: richness(p), reasons: ['دادهٔ کامل'] }));
  }

  function richness(p) {
    return (p.top || []).length + (p.heart || []).length + (p.base || []).length +
      (p.notes || []).length + (p.accords || []).length + (p.year ? 2 : 0) +
      (p.images && p.images.length ? 3 : 0) + (p.desc ? 1 : 0);
  }

  // ─── Weather-aware recommendations ───────────────────────────────────────
  /**
   * Recommends perfumes suitable for the current weather + season.
   * Uses the location engine's mood mapping to filter by family.
   */
  function perfectForToday(items, weather, season, opts) {
    if (!items || !items.length) return [];
    // Null-guard weather + location: a denied geolocation or failed weather fetch used to
    // throw TypeError on `weather.temp` and on `LPF.location.tempToMood`, breaking the section.
    if (!weather || weather.temp == null || !LPF.location || !LPF.location.tempToMood) return [];
    const maxResults = (opts && opts.maxResults) || 10;
    const mood = LPF.location.tempToMood(weather.temp, weather.humidity, season);
    if (!mood || !mood.moodKey) return []; // out-of-range temp or no moodKey → no recommendations
    const moodKey = mood.moodKey;
    const moodLabel = mood.mood === 'hot' ? 'گرم' : mood.mood === 'cold' ? 'سرد' : mood.mood === 'cool' ? 'خنک' : mood.mood === 'warm' ? 'مطبوع' : 'معتدل';
    const disliked = (opts && opts.disliked) || new Set();
    const algo = LPF.algo;
    if (!algo || !algo.moodScore) return [];

    const candidates = [];
    for (const p of items) {
      if (p.deleted || disliked.has(p.id)) continue;
      // Phase 2: rank by cosine fit (moodScore, 0..1) of the perfume's olfactive profile against
      // the temperature-derived mood vector. This replaces the old family-name match against
      // fictional Larsi labels ('Sunlit Citrus'…) that appear 0 times in the data.
      const fit = algo.moodScore(p, moodKey);
      if (fit < 0.35) continue;   // below threshold → not a fit for today's weather
      let score = Math.round(fit * 70);   // 0..70 from olfactive fit
      const reasons = [`مناسب هوای ${moodLabel}`];
      // Season match — use the profile's seasonScore (Phase 2) if available, else the seasons array.
      if (p._prof && p._prof.seasonScore && season in p._prof.seasonScore) {
        const ss = p._prof.seasonScore[season];
        if (ss > 0) { score += Math.min(20, Math.round(ss * 5)); reasons.push('مناسب فصل'); }
      } else if (p.seasons && p.seasons.includes(season)) {
        score += 20; reasons.push('مناسب فصل');
      }
      // Popularity
      if (p.rank && p.rank < 500) score += Math.max(0, 10 - p.rank / 100);
      // Image present
      if (LPF.repo && LPF.repo.images && LPF.repo.images.get(p)) score += 3;
      candidates.push({ p, score: Math.min(100, score), reasons });
    }
    return enforceBrandDiversity(candidates.sort((a, b) => b.score - a.score), maxResults);
  }

  // ─── Guided quiz discovery ───────────────────────────────────────────────
  /**
   * A 3-question quiz that produces explainable recommendations.
   * Questions: who is it for / what vibe / what season.
   * Returns a scored list with reasons.
   */
  const QUIZ = {
    questions: [
      {
        id: 'who', text: 'هدیه برای کیست؟',
        options: [
          { value: 'me', label: 'خودم', moodKey: null },
          { value: 'partner', label: 'عزیزم', moodKey: 'romantic' },
          { value: 'formal', label: 'همکار / رسمی', moodKey: 'formal' },
          { value: 'young', label: 'جوان', moodKey: 'fresh' }
        ]
      },
      {
        id: 'vibe', text: 'چه حسی مدنظر است؟',
        options: [
          { value: 'classic', label: 'کلاسیک و باوقار', moodKey: 'formal' },
          { value: 'warm', label: 'گرم و شبانه', moodKey: 'warm-night' },
          { value: 'sweet', label: 'شیرین', moodKey: 'sweet' },
          { value: 'fresh', label: 'تازه و شاداب', moodKey: 'fresh' }
        ]
      },
      {
        id: 'season', text: 'برای چه فصلی؟',
        options: [
          { value: 'spring', label: 'بهار', season: 'spring' },
          { value: 'summer', label: 'تابستان', season: 'summer' },
          { value: 'autumn', label: 'پاییز', season: 'autumn' },
          { value: 'winter', label: 'زمستان', season: 'winter' },
          { value: 'any', label: 'هر وقت', season: null }
        ]
      }
    ]
  };

  function quizRecommend(items, answers, opts) {
    if (!items || !items.length) return [];
    const maxResults = (opts && opts.maxResults) || 6;
    const disliked = (opts && opts.disliked) || new Set();
    // Phase 7: collect moodKeys (from who + vibe) + season. The old quiz matched fictional
    // family labels ('Petal Garden'…) → 0 results. Now ranks by moodScore (cosine fit) +
    // seasonScore from the Phase 2 olfactory profile.
    const moodKeys = new Set();
    let season = null;
    for (const q of QUIZ.questions) {
      const ans = answers[q.id];
      if (!ans) continue;
      const opt = q.options.find(o => o.value === ans);
      if (!opt) continue;
      if (opt.moodKey) moodKeys.add(opt.moodKey);
      if (opt.season !== undefined) season = opt.season;
    }
    const algo = LPF.algo;
    const hasMood = moodKeys.size > 0 && algo && algo.moodScore;
    // Relax the score threshold when there's no mood/season signal (e.g. "me" + "any").
    const threshold = hasMood ? 15 : 8;
    const MOOD_REASON = { calm: 'آرامش‌بخش', romantic: 'عاشقانه', 'warm-night': 'گرم و شبانه', fresh: 'تازه و شاداب', formal: 'رسمی و باوقار', sweet: 'شیرین' };
    const candidates = [];
    for (const p of items) {
      if (p.deleted || disliked.has(p.id)) continue;
      let score = 0; const reasons = [];
      if (hasMood) {
        for (const mk of moodKeys) {
          const fit = algo.moodScore(p, mk);
          if (fit >= 0.35) { score += Math.round(fit * 40); if (!reasons.length) reasons.push(MOOD_REASON[mk] || 'مناسب انتخاب تو'); }
        }
      }
      if (season) {
        if (p._prof && p._prof.seasonScore && season in p._prof.seasonScore) {
          const ss = p._prof.seasonScore[season];
          if (ss > 0) { score += Math.min(20, Math.round(ss * 5)); reasons.push('مناسب ' + (LPF.fa && LPF.fa.season ? LPF.fa.season(season) : season)); }
        } else if (p.seasons && p.seasons.includes(season)) {
          score += 20; if (LPF.fa && LPF.fa.season) reasons.push('مناسب ' + LPF.fa.season(season));
        }
      }
      if (p.rank && p.rank < 500) score += Math.max(0, 8 - p.rank / 100);
      if (LPF.repo && LPF.repo.images && LPF.repo.images.get(p)) score += 3;
      if (score >= threshold) candidates.push({ p, score: Math.min(100, Math.round(score)), reasons });
    }
    // If still empty (small catalogue with no overlap), fall back to popularity.
    if (!candidates.length) {
      return items
        .filter(p => !p.deleted && !disliked.has(p.id))
        .sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9))
        .slice(0, maxResults)
        .map(p => ({ p, score: 5, reasons: ['محبوب'] }));
    }
    return enforceBrandDiversity(candidates.sort((a, b) => b.score - a.score), maxResults);
  }

  // ─── Public API ──────────────────────────────────────────────────────────
  LPF.recommend = {
    becauseYouLiked, trendingNow, perfectForToday, quizRecommend, QUIZ
  };
})();
