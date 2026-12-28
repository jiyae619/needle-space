import { describe, it, expect } from "vitest";
import {
  computeMergedScore as scriptScore,
  isDeadPlaceId,
  mergeVal,
  embedText,
  mergedValues,
  groundQuotes,
  researchFingerprint,
  createRunTrace,
  GEMINI_PRICE_PER_M,
  embedTextV2,
  describeCafe,
  cityOf,
  scoreRanking,
  summarize,
  taggingReason,
  seenEvidence,
  touchedAttributes,
  reviewSummaryBlock,
  summaryHasWorkSignal,
  unknownCount,
  tagQuality,
  qualityRegressions,
  tagAccuracy,
  accuracyRegressions,
  tagSnapshot,
  rowFromSnapshot,
  neighborhoodFor,
  isNotACafe,
  nameKey,
  brandPhrase,
  mentionsCafe,
  chainBrands,
  resultsAboutCafe,
  explicitQuotes,
  keepBackedTag,
  withLostTags,
  websiteSentences,
  attributedQuotes,
  websiteToStore,
  applyMood,
  moodWords,
  moodSentence,
  moodPhotoBudget,
  billingMonthStart,
  isCafeType,
  splitCircle,
  refreshTargets,
  REFRESH_PER_DAY,
  reviewRefreshTargets,
  reviewsChanged,
  REVIEW_CALLS_PER_MONTH,
  REVIEW_REFRESH_PER_DAY,
  keptYelpTag,
  yelpFlag,
  yelpListings,
  yelpListsCafe,
} from "./_shared.mjs";
import { computeMergedScore as appScore } from "../src/lib/score";
import { mergeTag } from "../src/lib/merge-tags";

const VALUES = {
  wifi_quality: ["fast", "moderate", "slow", "none", "unknown", null],
  outlet_availability: ["every_table", "most", "limited", "none", "unknown", null],
  noise_level: ["quiet", "moderate", "loud", "unknown", null],
  laptop_policy: ["welcome", "limited", "not_allowed", "unknown", null],
  seating_availability: ["ample", "adequate", "limited", "none", "unknown", null],
};

describe("scripts/_shared.mjs matches the app's merge and score", () => {
  it("agrees on every attribute value pair (LLM x keyword)", () => {
    for (const [key, vals] of Object.entries(VALUES)) {
      for (const llm of vals) for (const regex of vals.filter(v => v)) {
        const cafe = { [key]: regex, [`${key}_llm`]: llm };
        expect(mergeVal(cafe, key), `${key} llm=${llm} regex=${regex}`)
          .toBe(mergeTag(cafe, key));
      }
    }
  });

  it("produces the same score as the card for sampled cafes", () => {
    let seed = 7;
    const pick = (a) => a[(seed = (seed * 1103515245 + 12345) % 2 ** 31) % a.length];
    for (let i = 0; i < 500; i++) {
      const cafe = { google_rating: pick([null, 3.9, 4.4, 4.8]), productivity_score: pick([null, 3.2]) };
      for (const [key, vals] of Object.entries(VALUES)) {
        cafe[key] = pick(vals.filter(v => v));
        cafe[`${key}_llm`] = pick(vals);
      }
      if (i % 3 === 0) cafe.human_labels = { noise_level: pick(["quiet", "loud", null]), wifi_quality: pick(["fast", null]) };
      expect(scriptScore(cafe)).toBe(appScore(cafe));
    }
  });

  it("lets a human label win over both taggers, in the app and the scripts", () => {
    for (const [key, vals] of Object.entries(VALUES)) {
      for (const human of vals) {
        const cafe = { [key]: vals[0], [`${key}_llm`]: vals[1], human_labels: human ? { [key]: human } : null };
        expect(mergeVal(cafe, key)).toBe(mergeTag(cafe, key));
        if (human && human !== "unknown") expect(mergeVal(cafe, key)).toBe(human);
      }
    }
  });

  it("does not put a distrusted keyword noise tag into the embedding text", () => {
    const cafe = { name: "X", noise_level: "quiet", noise_level_llm: "unknown" };
    expect(embedText(cafe, mergedValues(cafe), [])).not.toContain("noise_level=quiet");
  });
});

describe("groundQuotes", () => {
  const reviews = ["Great spot. The WiFi is fast and there are outlets at nearly every table!", "Quiet in the mornings — I got a lot done."];

  it("keeps verbatim quotes despite case, punctuation and curly quotes", () => {
    const { kept, dropped } = groundQuotes(
      { wifi_quality: ["the wifi is fast"], noise_level: ["Quiet in the mornings - I got a lot done"] }, reviews);
    expect(kept.wifi_quality).toHaveLength(1);
    expect(kept.noise_level).toHaveLength(1);
    expect(dropped).toEqual([]);
  });

  it("drops paraphrases and invented quotes", () => {
    const { kept, dropped } = groundQuotes({ wifi_quality: ["WiFi is blazing fast here"] }, reviews);
    expect(kept.wifi_quality).toEqual([]);
    expect(dropped).toHaveLength(1);
  });

  it("accepts an excerpt joined with an ellipsis only if every fragment is real", () => {
    expect(groundQuotes({ o: ["The WiFi is fast ... outlets at nearly every table"] }, reviews).kept.o).toHaveLength(1);
    expect(groundQuotes({ o: ["The WiFi is fast ... outlets at the bar only"] }, reviews).kept.o).toEqual([]);
  });
});

describe("search text v2", () => {
  const cafe = { name: "Elm Coffee", neighborhood: "Pioneer Square", address: "240 2nd Ave S, Seattle, WA 98104, USA",
    vibe_keywords: ["great pastries"], google_review_summary: "A calm spot with good light." };
  const merged = { wifi: "fast", outlets: "unknown", noise: "quiet", laptop: "welcome", seating: "unknown" };

  it("reads the city from the postal address", () => {
    expect(cityOf(cafe.address)).toBe("Seattle");
    expect(cityOf("1 Main St, Bellevue, WA 98004, USA")).toBe("Bellevue");
  });

  it("writes known tags as sentences and leaves unknown ones out", () => {
    const d = describeCafe(cafe, merged);
    expect(d).toContain("Elm Coffee is a cafe in Pioneer Square, Seattle.");
    expect(d).toContain("WiFi is fast.");
    expect(d).toContain("Usually quiet");
    expect(d).not.toMatch(/outlet|unknown|=/i);
  });

  it("includes Google's review summary", () => {
    expect(embedTextV2(cafe, merged, [])).toContain("What reviewers say: A calm spot with good light.");
  });

  it("does not repeat the city when it is also the neighborhood", () => {
    expect(describeCafe({ name: "X", neighborhood: "Kirkland", address: "1 A St, Kirkland, WA 98033, USA" }, merged))
      .toContain("X is a cafe in Kirkland.");
  });
});

describe("retrieval scoring", () => {
  const q = { expected: ["A", "B"] };

  it("scores a perfect ranking as 1", () => {
    const s = scoreRanking([{ name: "A" }, { name: "B" }, { name: "C" }], q, 10);
    expect(s).toMatchObject({ rank: 1, hit: true, recall: 1 });
    expect(s.ndcg).toBeCloseTo(1);
  });

  it("counts an expected cafe once even if it appears twice", () => {
    const s = scoreRanking([{ name: "A" }, { name: "A 2" }, { name: "x" }], { expected: ["A"] }, 10);
    expect(s.recall).toBe(1);
    expect(s.ndcg).toBeCloseTo(1);
  });

  it("ignores results beyond k", () => {
    expect(scoreRanking([{ name: "x" }, { name: "A" }], q, 1).hit).toBe(false);
  });

  it("matches by cafe id when labels use expected_ids", () => {
    expect(scoreRanking([{ id: "u1", name: "Z" }], { expected_ids: ["u1"] }, 10).hit).toBe(true);
  });

  it("averages per-query scores", () => {
    const s = summarize([{ hit: true, rank: 1, recall: 1, ndcg: 1 }, { hit: false, rank: null, recall: 0, ndcg: 0 }]);
    expect(s).toEqual({ hit_at_k: 0.5, recall_at_k: 0.5, ndcg_at_k: 0.5, mrr: 0.5 });
  });
});

describe("researchFingerprint", () => {
  const a = { url: "https://reddit.com/r/Seattle/1", snippet: "Fast wifi, lots of outlets." };
  const b = { url: "https://reddit.com/r/Seattle/2", snippet: "Quiet in the mornings." };

  it("ignores result order and cosmetic differences", () => {
    expect(researchFingerprint([a, b], false)).toBe(researchFingerprint([b, { ...a, snippet: "fast WiFi,  lots of outlets" }], false));
  });

  it("changes when the evidence changes", () => {
    expect(researchFingerprint([a], false)).not.toBe(researchFingerprint([a, b], false));
    expect(researchFingerprint([a], false)).not.toBe(researchFingerprint([a], true));
    expect(researchFingerprint([a], false)).not.toBe(researchFingerprint([{ ...a, snippet: "Laptops banned now." }], false));
  });

  it("can be rebuilt from the evidence a cafe already stores", () => {
    // research-cafes.mjs derives a missing hash from web_research_snippets.
    const stored = JSON.parse(JSON.stringify({ query: "q", answer: "worded differently each time", results: [a, b] }));
    expect(researchFingerprint(stored.results, false)).toBe(researchFingerprint([b, a], false));
    expect(researchFingerprint(undefined, false)).toBe(researchFingerprint([], false));
  });
});

describe("createRunTrace", () => {
  it("records node runs, errors, retries and tokens per cafe", async () => {
    const t = createRunTrace({ script: "test" });
    t.startCafe({ id: "a", name: "A" });
    await t.node("fetch", async () => ({ reviews: [] }))({});
    await t.node("extract", async () => ({ errors: ["429 rate limit"] }))({});
    t.llmCall({ promptTokenCount: 1000, candidatesTokenCount: 100, thoughtsTokenCount: 50 });
    t.endCafe("written", { retries: 1 });
    const run = t.toJSON();
    expect(run.cafes[0].nodes.map(n => n.node)).toEqual(["fetch", "extract"]);
    expect(run.cafes[0].nodes[1].error).toMatch(/429/);
    expect(run.summary).toMatchObject({ cafes: 1, retried: 1, llm_calls: 1, tokens: { input: 1000, output: 150 }, outcomes: { written: 1 } });
    expect(run.summary.nodes.extract).toMatchObject({ runs: 1, errors: 1 });
    expect(run.summary.est_cost_usd_paid_tier).toBeCloseTo((1000 * GEMINI_PRICE_PER_M.input + 150 * GEMINI_PRICE_PER_M.output) / 1e6, 4);
  });

  it("records a node that throws, then rethrows", async () => {
    const t = createRunTrace();
    t.startCafe({ id: "b", name: "B" });
    await expect(t.node("boom", async () => { throw new Error("crash"); })({})).rejects.toThrow("crash");
    t.endCafe("crashed");
    expect(t.toJSON().cafes[0].nodes[0]).toMatchObject({ node: "boom", error: "crash" });
  });
});

describe("taggingReason (which cafes the tagger picks up)", () => {
  const tagged = { llm_tagged_at: "2026-09-01T00:00:00Z" };
  const later = "2026-09-20T00:00:00Z", earlier = "2026-08-01T00:00:00Z";

  it("tags a cafe that was never tagged", () => {
    expect(taggingReason({})).toBe("untagged");
  });

  it("re-tags on web research newer than the tag, only if it found something", () => {
    expect(taggingReason({ ...tagged, web_research_at: later, web_research_snippets: { results: [{ snippet: "fast wifi" }] } })).toBe("new_research");
    expect(taggingReason({ ...tagged, web_research_at: later, yelp_free_wifi: true })).toBe("new_research");
    expect(taggingReason({ ...tagged, web_research_at: later, web_research_snippets: {} })).toBeNull();
    expect(taggingReason({ ...tagged, web_research_at: earlier, yelp_free_wifi: true })).toBeNull();
  });

  it("re-tags when reviews or a review summary were fetched after the tag", () => {
    expect(taggingReason({ ...tagged, reviews_checked_at: later, google_review_summary: "Calm, with plenty of outlets." })).toBe("new_reviews");
  });

  it("does not re-tag for a review check that found no summary, or one older than the tag", () => {
    expect(taggingReason({ ...tagged, reviews_checked_at: later, google_review_summary: "" })).toBeNull();
    expect(taggingReason({ ...tagged, reviews_checked_at: later, google_review_summary: null })).toBeNull();
    expect(taggingReason({ ...tagged, reviews_checked_at: earlier, google_review_summary: "Calm." })).toBeNull();
  });
});

describe("touchedAttributes (which attributes a re-tag asks the model about)", () => {
  // Re-asking an attribute whose evidence didn't change only re-rolls the
  // model's call on borderline lines; that erased tags and failed the quality
  // gate roughly monthly (Sep 30, Nov 4, Dec 4 2026).
  const ALL = ["wifi_quality", "outlet_availability", "noise_level", "laptop_policy", "seating_availability"];
  const texts = [
    "So quiet in the mornings, great for studying.",
    "Plenty of tables and outlets along the wall.",
    "Croissants are amazing.",
  ];
  const before = seenEvidence(texts, false);

  it("a Yelp free-WiFi flag change re-asks Wi-Fi only, never noise or seating", () => {
    const after = seenEvidence(texts, true);
    expect(touchedAttributes(before, after)).toEqual(["wifi_quality"]);
    expect(touchedAttributes(after, before)).toEqual(["wifi_quality"]);
  });

  it("new text re-asks only the attributes it names", () => {
    expect(touchedAttributes(before, seenEvidence([...texts, "The music was way too loud."], false))).toEqual(["noise_level"]);
    expect(touchedAttributes(before, seenEvidence([...texts, "Fast wifi, outlets at every seat."], false)))
      .toEqual(["wifi_quality", "outlet_availability", "seating_availability"]);
  });

  it("text that names no attribute re-asks nothing (no Gemini call)", () => {
    expect(touchedAttributes(before, seenEvidence([...texts, "Best croissant in town!"], false))).toEqual([]);
  });

  it("losing a text re-asks the attributes it named: a stored quote may have come from it", () => {
    expect(touchedAttributes(before, seenEvidence(texts.slice(1), false))).toEqual(["noise_level", "laptop_policy"]);
  });

  it("the same evidence in another order or spacing changes nothing", () => {
    expect(touchedAttributes(before, seenEvidence([texts[2], "  so QUIET in the mornings, great for studying. ", texts[1]], false))).toEqual([]);
  });

  it("asks about all five when there is no record of what the last tag read", () => {
    expect(touchedAttributes(undefined, before)).toEqual(ALL);
    expect(touchedAttributes(null, before)).toEqual(ALL);
  });
});

describe("reviewSummaryBlock", () => {
  it("labels Google's summary and leaves it out when there is none", () => {
    expect(reviewSummaryBlock("Quiet mornings, busy weekends.")).toMatch(/^GOOGLE'S SUMMARY OF ALL REVIEWS.*\nQuiet mornings, busy weekends\.$/s);
    expect(reviewSummaryBlock("")).toBeNull();
    expect(reviewSummaryBlock(null)).toBeNull();
  });

  it("caps a long summary", () => {
    expect(reviewSummaryBlock("x".repeat(5000)).length).toBeLessThan(1400);
  });
});

describe("cost guards", () => {
  it("re-tags on a new summary only if it says something about working there", () => {
    expect(summaryHasWorkSignal("Cozy spot with fast Wi-Fi and plenty of outlets.")).toBe(true);
    expect(summaryHasWorkSignal("Popular for studying; gets crowded on weekends.")).toBe(true);
    expect(summaryHasWorkSignal("Beloved for its croissants and seasonal lattes.")).toBe(false);
    const c = { llm_tagged_at: "2026-09-01T00:00:00Z", reviews_checked_at: "2026-09-20T00:00:00Z" };
    expect(taggingReason({ ...c, google_review_summary: "Known for croissants and friendly baristas." })).toBeNull();
    expect(taggingReason({ ...c, google_review_summary: "Quiet, good for laptop work." })).toBe("new_reviews");
  });

  it("counts unknown merged tags, with a human label filling a gap", () => {
    const cafe = { wifi_quality_llm: "fast", outlet_availability_llm: "unknown", noise_level_llm: "quiet",
      laptop_policy_llm: "welcome", seating_availability_llm: null, seating_availability: "unknown" };
    expect(unknownCount(cafe)).toBe(2);
    expect(unknownCount({ ...cafe, human_labels: { outlet_availability: "most" } })).toBe(1);
  });
});

describe("quality gate: before/after", () => {
  const KEYS = Object.keys(VALUES);
  // A cafe whose five tags are all `value` (or "unknown"), with or without evidence.
  const cafe = (id, value, { conf = 0.8, evidence = true } = {}) => {
    const row = { id, tagging_confidence: {} };
    for (const k of KEYS) {
      row[`${k}_llm`] = value ?? "unknown";
      row.tagging_confidence[k] = value
        ? { confidence: conf, evidence: evidence ? ["a quote"] : [] }
        : { confidence: 0.3, evidence: [] };
    }
    return row;
  };

  it("survives a round trip through the stored snapshot", () => {
    let seed = 3;
    const pick = (a) => a[(seed = (seed * 1103515245 + 12345) % 2 ** 31) % a.length];
    const rows = Array.from({ length: 200 }, (_, i) => {
      const r = { id: String(i), tagging_confidence: {} };
      for (const [k, vals] of Object.entries(VALUES)) {
        r[`${k}_llm`] = pick(vals);
        const c = pick([undefined, null, 0.3, 0.55, 0.9]);
        if (c !== undefined) r.tagging_confidence[k] = { confidence: c, evidence: pick([[], ["q"], undefined]) };
      }
      return r;
    });
    const back = rows.map(r => rowFromSnapshot(JSON.parse(JSON.stringify(tagSnapshot(r)))));
    expect(tagQuality(back)).toEqual(tagQuality(rows));
  });

  it("passes hard cafes that stayed as they were (the 2026-10-02 false alarm)", () => {
    // 73 of 100 re-tagged cafes have unknown tags; they were unknown before too.
    const rows = Array.from({ length: 100 }, (_, i) => cafe(String(i), i < 73 ? null : "limited"));
    const before = tagQuality(rows.map(r => rowFromSnapshot(tagSnapshot(r))));
    expect(qualityRegressions(before, tagQuality(rows), 0.05)).toEqual([]);
  });

  it("passes unknown tags that only moved to the prompt's 0.3 confidence (the 2026-11-04 false alarm)", () => {
    // Older prompts stored unknown at 0.6–0.85; re-tagging rewrites them to 0.3.
    // No tag was lost, so nothing a visitor sees got worse.
    const unknownAt = (id, conf) => {
      const r = cafe(id, null);
      for (const k of KEYS) r.tagging_confidence[k] = { confidence: conf, evidence: [] };
      return r;
    };
    const before = Array.from({ length: 100 }, (_, i) => (i < 60 ? unknownAt(String(i), 0.7) : cafe(String(i), "limited")));
    const after = before.map((r, i) => (i < 60 ? unknownAt(r.id, 0.3) : r));
    expect(tagQuality(after).outlet_availability.silent_rate).toBeGreaterThan(tagQuality(before).outlet_availability.silent_rate);
    expect(qualityRegressions(tagQuality(before), tagQuality(after), 0.05)).toEqual([]);
  });

  it("fails when re-tagging loses tags", () => {
    const before = Array.from({ length: 100 }, (_, i) => cafe(String(i), "limited"));
    const after = before.map((r, i) => (i < 10 ? cafe(r.id, null) : r));
    const regs = qualityRegressions(tagQuality(before), tagQuality(after), 0.05);
    expect(regs.map(r => `${r.attribute}.${r.metric}`)).toContain("outlet_availability.unknown_rate");
    expect(regs.find(r => r.metric === "unknown_rate").delta).toBe(0.1);
  });

  it("ignores changes inside the tolerance and improvements", () => {
    const before = Array.from({ length: 100 }, (_, i) => cafe(String(i), i < 50 ? null : "most"));
    const slightlyWorse = before.map((r, i) => (i === 50 ? cafe(r.id, null) : r));
    const better = before.map((r, i) => (i < 30 ? cafe(r.id, "most") : r));
    expect(qualityRegressions(tagQuality(before), tagQuality(slightlyWorse), 0.05)).toEqual([]);
    expect(qualityRegressions(tagQuality(before), tagQuality(better), 0.05)).toEqual([]);
  });

  it("scores accuracy on committed answers and flags a drop", () => {
    const label = (r, v) => ({ ...r, human_labels: { outlet_availability: v } });
    const before = Array.from({ length: 20 }, (_, i) => label(cafe(String(i), "most"), "most"));
    const after = before.map((r, i) => (i < 4 ? label(cafe(r.id, "limited"), "most") : r));
    const accBefore = tagAccuracy(before), accAfter = tagAccuracy(after);
    expect(accBefore.attributes.outlet_availability).toEqual({ labeled: 20, coverage: 1, accuracy: 1 });
    expect(accAfter.attributes.outlet_availability.accuracy).toBe(0.8);
    expect(accuracyRegressions(accBefore, accAfter, 0.05)).toEqual([
      { attribute: "outlet_availability", metric: "accuracy", was: 1, now: 0.8, delta: -0.2 },
    ]);
  });
});

describe("cafe list rules", () => {
  const comp = (neighborhood, city = "Seattle") => [
    ...(neighborhood ? [{ longText: neighborhood, types: ["neighborhood", "political"] }] : []),
    { longText: city, types: ["locality", "political"] },
  ];

  it("uses Google's neighborhood when it is one of our areas", () => {
    // Ba Bar on Terry Ave N was labelled Capitol Hill by the search grid.
    expect(neighborhoodFor({ addressComponents: comp("South Lake Union"), lat: 47.6233, lng: -122.3374 })).toBe("South Lake Union");
    expect(neighborhoodFor({ addressComponents: comp("Lower Queen Anne"), lat: 47.62, lng: -122.35 })).toBe("Queen Anne");
    expect(neighborhoodFor({ addressComponents: comp("Belltown"), lat: 47.614, lng: -122.346 })).toBe("Belltown");
    expect(neighborhoodFor({ addressComponents: comp("Minor"), lat: 47.606, lng: -122.318 })).toBe("Central District");
  });

  it("keeps a Belltown label when Google only says Downtown", () => {
    const at = { addressComponents: comp("Downtown Seattle"), lat: 47.6135, lng: -122.345 };
    expect(neighborhoodFor({ ...at, current: "Belltown" })).toBe("Belltown");
    expect(neighborhoodFor({ ...at, current: "Capitol Hill" })).toBe("Downtown Seattle");
    expect(neighborhoodFor({ ...at, addressComponents: comp("South Lake Union"), current: "Belltown" })).toBe("South Lake Union");
  });

  it("falls back to the nearest area, never across the lake", () => {
    // Google says "Eastlake", not one of ours: nearest Seattle center.
    expect(neighborhoodFor({ addressComponents: comp("Eastlake"), lat: 47.6255, lng: -122.3375 })).toBe("South Lake Union");
    expect(neighborhoodFor({ addressComponents: comp(null), lat: 47.661, lng: -122.334 })).toBe("Wallingford");
    expect(neighborhoodFor({ addressComponents: comp("Downtown", "Bellevue"), lat: 47.61, lng: -122.2 })).toBe("Bellevue");
    // A Seattle address on the east edge still gets a Seattle area.
    expect(neighborhoodFor({ addressComponents: comp(null), lat: 47.62, lng: -122.25 })).not.toMatch(/Bellevue|Kirkland|Redmond/);
    expect(neighborhoodFor({ addressComponents: [], lat: null, lng: null })).toBeNull();
  });

  it("knows which chains are not cafes", () => {
    for (const n of ["7-Eleven", "7 Eleven", "McDonald's", "McDonald’s", "ampm", "AM/PM", "Circle K"]) expect(isNotACafe(n), n).toBe(true);
    for (const n of ["Starbucks", "Moment Coffee", "Ample Coffee", "Seven Coffee Roasters", "Ampersand Cafe"]) expect(isNotACafe(n), n).toBe(false);
  });

  it("spots duplicate names", () => {
    expect(nameKey("Moment Coffee")).toBe(nameKey("MOMENT coffee"));
    expect(nameKey("Moment Coffee")).not.toBe(nameKey("Momento Coffee"));
  });
});

describe("evidence has to be about this cafe", () => {
  // 2026-10-05: TruLe Yours was tagged "fast Wi-Fi, most outlets" from a 2017
  // r/Coffee reply about somebody else's favourite shop.
  const trule = { name: "TruLe Yours Cafe", neighborhood: "Queen Anne" };
  const offTopic = { url: "https://reddit.com/r/Coffee/6bah01", snippet: "They have a ton of tables, super fast wifi, lots of outlets, large outdoor area." };
  const onTopic = { url: "https://reddit.com/r/Seattle/x", snippet: "TruLe Yours on Aurora has fast wifi and outlets by the window." };

  it("drops a Reddit post that never names the cafe", () => {
    expect(resultsAboutCafe([offTopic, onTopic], trule)).toEqual([onTopic]);
  });

  it("names a cafe by its distinctive words, not 'coffee' or its area", () => {
    expect(brandPhrase("TruLe Yours Cafe")).toBe("trule yours");
    expect(brandPhrase("Espresso Vivace South Lake Union")).toBe("vivace");
    expect(brandPhrase("Caffe Appassionato Coffee Roastery and Tasting Bar")).toBe("appassionato");
    expect(brandPhrase("Coffee Shop")).toBe("");
    // a generic name can't be matched to any post, so it gets no Reddit evidence
    expect(mentionsCafe("Best coffee shop in Seattle", { name: "Coffee Shop" })).toBe(false);
  });

  it("matches whole words, accents and possessives", () => {
    expect(mentionsCafe("I love Bob's Java Jive", { name: "Bob's Java Jive" })).toBe(true);
    expect(mentionsCafe("cafe allegro is great", { name: "Café Allegro" })).toBe(true);
    expect(mentionsCafe("an allegrotto band", { name: "Café Allegro" })).toBe(false);
  });

  it("keeps only the words near the cafe's name when a post lists several cafes", () => {
    const post = "Cherry Street Coffee House is great for sitting inside and doing work. " + "x ".repeat(150) +
      "Some other place has super fast wifi and outlets everywhere.";
    const [kept] = resultsAboutCafe([{ snippet: post }], { name: "Cherry Street Coffee House" });
    expect(kept.snippet).toContain("great for sitting inside");
    expect(kept.snippet).not.toContain("super fast wifi");
  });

  it("needs the branch's area for a chain, or the post could be about any branch", () => {
    const cafes = [{ name: "Zoka Coffee Company / Greenlake" }, { name: "Zoka Coffee - Kirkland" }, trule];
    const chains = chainBrands(cafes);
    expect([...chains]).toEqual(["zoka"]);
    const greenlake = { name: "Zoka Coffee Company / Greenlake", neighborhood: "Wallingford" };
    expect(resultsAboutCafe([{ snippet: "Zoka has good wifi" }], greenlake, chains)).toEqual([]);
    expect(resultsAboutCafe([{ snippet: "The Zoka in Wallingford has good wifi" }], greenlake, chains)).toHaveLength(1);
  });
});

describe("a Yelp free-Wifi listing only counts for the business it lists", () => {
  const page = (...entries) => [entries.join("\n   more\n")];
  const pikeMarket = "- 4.5 (2.6k reviews)Pike Place Market, Downtown$$Open until 5:00 PM";
  const vita = "Caffe Vita.3.8 (206 reviews)Queen Anne$Open until 6:00 PM";

  it("reads the name and area of each entry, in either layout", () => {
    expect(yelpListings(`- ### 2.\nBellden Cafe4.3 (691 reviews)Main Street Flats$$Open`))
      .toEqual([{ name: "Bellden Cafe", area: "Main Street Flats" }]);
    expect(yelpListings(`* ### 3. River Trail Roasters\n4.0 (215 reviews)\n\nRedmond$$Closed`))
      .toEqual([{ name: "River Trail Roasters", area: "Redmond" }]);
    // an entry shown without a name can't vouch for anyone
    expect(yelpListings(`${pikeMarket}\n- ### 4.\n4.1 (9 reviews)Fremont$`)).toEqual([]);
  });

  it("ignores a shared word: area, 'coffee', or a nearby review quote", () => {
    const biscuit = { name: "Biscuit Bitch Pike Place", neighborhood: "Downtown Seattle" };
    expect(yelpListsCafe(page(pikeMarket), biscuit)).toBe(false);
    expect(yelpListsCafe(page(vita), { name: "Caffè Zingaro", neighborhood: "Queen Anne" })).toBe(false);
    expect(yelpListsCafe(page("Great bakery items.\"\n- 3.8 (445 reviews)Wallingford$$"),
      { name: "Irwin's Neighborhood Bakery and Cafe", neighborhood: "Wallingford" })).toBe(false);
    expect(yelpListsCafe(page("Fresh Flours4.3 (206 reviews)Beacon Hill$$"),
      { name: "The Flour Box", neighborhood: "Columbia City" })).toBe(false);
  });

  it("needs the whole brand, not part of a longer or shorter one", () => {
    const listed = page("Brown Sugar Bakery4.3 (4 reviews)Ballard$");
    expect(yelpListsCafe(listed, { name: "Sugar Bakery", neighborhood: "Ballard" })).toBe(false);
    expect(yelpListsCafe(page("Cafe An'Clair4.6 (189 reviews)South Lake Union$$"),
      { name: "Cafe An’Clair - 9th & Thomas", neighborhood: "South Lake Union" })).toBe(true);
    // all-generic names are compared whole
    expect(yelpListsCafe(page("Fremont Coffee Company3.9 (494 reviews)Fremont$$"),
      { name: "Fremont Coffee Company", neighborhood: "Fremont" })).toBe(true);
  });

  it("needs the branch's area for a chain", () => {
    const chains = new Set(["vita", "umbria"]);
    expect(yelpListsCafe(page(vita), { name: "Caffe Vita", neighborhood: "Queen Anne" }, chains)).toBe(true);
    expect(yelpListsCafe(page(vita), { name: "Caffe Vita", neighborhood: "Bellevue" }, chains)).toBe(false);
    const westlake = page("Caffe Umbria4.3 (74 reviews)Westlake$$");
    expect(yelpListsCafe(westlake, { name: "Caffe Umbria Olive Way", neighborhood: "Downtown Seattle" }, chains)).toBe(false);
    expect(yelpListsCafe(page("Caffe Umbria4.3 (74 reviews)Downtown$$"),
      { name: "Caffe Umbria Olive Way", neighborhood: "Downtown Seattle" }, chains)).toBe(true);
  });
});

describe("a tag needs a quote that names its category", () => {
  it("keeps 'fast wifi' for Wi-Fi but not a vibe line", () => {
    expect(explicitQuotes({
      wifi_quality: ["super fast wifi", "great place to hang out"],
      noise_level: ["very calm and not loud at all", "Great little coffee shop, super chill, nice vibe"],
      seating_availability: ["The place has plenty of room to sit"],
      outlet_availability: ["has a decent number of armchairs"],
      laptop_policy: ["Limited to 45 min", "Super cute drive-up or walk-up spot!"],
    })).toEqual({
      wifi_quality: ["super fast wifi"],
      noise_level: ["very calm and not loud at all"],
      seating_availability: ["The place has plenty of room to sit"],
      outlet_availability: [],
      laptop_policy: ["Limited to 45 min"],
    });
  });
});

describe("a re-tag never erases a tag its sources still back", () => {
  // Dec 2026: a Yelp flag change re-tagged Cherry Street; the model answered
  // "unknown" for noise from the same reviews that still say "a quiet hour",
  // and the quoted tag was overwritten. 28 tags went that way in three days.
  const quiet = ["Still a wonderful venue to spend a quiet hour in the morning."];

  it("keeps the quoted prior tag when the new answer is unknown", () => {
    expect(keepBackedTag({ value: "unknown", quotes: [], prior: "quiet", priorQuotes: quiet }))
      .toEqual({ value: "quiet", quotes: quiet, keptPrior: true });
  });

  it("keeps the quoted prior tag when the new answer has no quote", () => {
    expect(keepBackedTag({ value: "loud", quotes: [], prior: "quiet", priorQuotes: quiet }).value).toBe("quiet");
  });

  it("lets a new answer with its own quote replace the old tag", () => {
    const loud = ["It's a bit loud when dining in."];
    expect(keepBackedTag({ value: "loud", quotes: loud, prior: "quiet", priorQuotes: quiet }))
      .toEqual({ value: "loud", quotes: loud, keptPrior: false });
  });

  it("drops the tag once its quote is gone from the sources", () => {
    expect(keepBackedTag({ value: "unknown", quotes: [], prior: "quiet", priorQuotes: [] }).value).toBe("unknown");
  });

  it("never stores quotes with an unknown", () => {
    expect(keepBackedTag({ value: "unknown", quotes: ["stray"], prior: null, priorQuotes: [] }))
      .toEqual({ value: "unknown", quotes: [], keptPrior: false });
  });
});

describe("Yelp free-WiFi survives a search or a re-tag that finds nothing", () => {
  const entry = { source: "yelp", confidence: 0.55, evidence: [] };

  it("a later search that misses the listing leaves the flag on", () => {
    expect(yelpFlag(true, false)).toBe(true);
  });

  it("turns the flag on when the listing is found, and stays off until then", () => {
    expect(yelpFlag(false, true)).toBe(true);
    expect(yelpFlag(null, false)).toBe(false);
  });

  it("a missed search doesn't look like new evidence, so it earns no re-tag", () => {
    expect(researchFingerprint([], yelpFlag(true, false))).toBe(researchFingerprint([], true));
  });

  it("keeps a Yelp-backed Wi-Fi tag when the re-tag answers unknown", () => {
    expect(keptYelpTag({ value: "unknown", entry, yelpFreeWifi: true }))
      .toEqual({ value: "moderate", confidence: 0.55 });
  });

  it("doesn't keep it once the flag is off, and never overrides a real answer", () => {
    expect(keptYelpTag({ value: "unknown", entry, yelpFreeWifi: false })).toBeNull();
    expect(keptYelpTag({ value: "slow", entry, yelpFreeWifi: true })).toBeNull();
    expect(keptYelpTag({ value: "unknown", entry: { source: "text" }, yelpFreeWifi: true })).toBeNull();
  });
});

describe("restoring tags lost since the last passing gate", () => {
  const row = {
    id: 1, noise_level_llm: "unknown", seating_availability_llm: "unknown", wifi_quality_llm: "fast",
    outlet_availability_llm: "unknown", laptop_policy_llm: "unknown",
    tagging_confidence: { seating_availability: { source: "vision" }, noise_level: { source: "text", confidence: 0.3 } },
  };
  const snap = {
    noise_level: ["quiet", 0.85, 1],              // quoted then, unknown now → put back
    seating_availability: ["ample", 0.8, 1],      // a vision tag now → left alone
    wifi_quality: ["moderate", 0.6, 1],           // still tagged now → left alone
    outlet_availability: ["most", 0.6, 0],        // had no quote then → nothing to restore
    laptop_policy: ["unknown", 0.3, 0],
  };

  it("puts back only quoted tags that are unknown now, as quote-less text tags", () => {
    const { row: out, restored } = withLostTags(row, snap);
    expect(restored).toEqual(["noise_level"]);
    expect(out.noise_level_llm).toBe("quiet");
    expect(out.tagging_confidence.noise_level).toEqual({ confidence: 0.85, evidence: [], source: "text" });
    expect(out.wifi_quality_llm).toBe("fast");
    expect(row.noise_level_llm).toBe("unknown");   // the stored row is not changed
  });

  it("restores nothing without a snapshot", () => {
    expect(withLostTags(row, undefined).restored).toEqual([]);
  });
});

describe("websiteSentences", () => {
  it("keeps what a cafe's own page says about working there, not menu copy or scripts", () => {
    const html = `<p>Come in for free WiFi and cozy seating!</p><script>var wifi = 1;</script>
      <p>Bring a slice of Albania to your Seattle table.</p><div>Outlets along the window bar</div>`;
    expect(websiteSentences(html)).toEqual(["Come in for free WiFi and cozy seating!", "Outlets along the window bar."]);
  });

  it("doesn't change the research fingerprint of a cafe with no website text", () => {
    const r = [{ url: "u", snippet: "Fast wifi." }];
    expect(researchFingerprint(r, false, [])).toBe(researchFingerprint(r, false));
    expect(researchFingerprint(r, false, ["Free WiFi."])).not.toBe(researchFingerprint(r, false));
  });
});

describe("a Reddit quote has to be about this cafe, not just near its name", () => {
  // Codex review, 2026-10-05: the ±200-character window kept this Wi-Fi claim for TruLe Yours.
  const cafe = { name: "TruLe Yours Cafe" };
  const otherBrands = ["trule yours", "allegro", "zoka"];
  const reddit = ["TruLe Yours has nice pastries. Cafe Allegro has super fast wifi and outlets everywhere.",
    "I worked at TruLe Yours all day. The wifi is fast."];

  it("drops a claim made in a sentence about another cafe", () => {
    const { kept } = attributedQuotes({ wifi_quality: ["super fast wifi"], outlet_availability: ["outlets everywhere"] }, { reddit, cafe, otherBrands });
    expect(kept).toEqual({ wifi_quality: [], outlet_availability: [] });
  });

  it("keeps the sentence after the cafe's name when no other cafe is named", () => {
    const { kept } = attributedQuotes({ wifi_quality: ["The wifi is fast."] }, { reddit, cafe, otherBrands });
    expect(kept.wifi_quality).toEqual(["The wifi is fast."]);
  });

  it("drops a sentence that names this cafe alongside another one, unless the quote names this cafe itself", () => {
    const mixed = ["Zoka and TruLe Yours both have outlets, but TruLe Yours has the faster wifi."];
    expect(attributedQuotes({ outlet_availability: ["both have outlets"] }, { reddit: mixed, cafe, otherBrands }).kept.outlet_availability).toEqual([]);
    expect(attributedQuotes({ wifi_quality: ["TruLe Yours has the faster wifi"] }, { reddit: mixed, cafe, otherBrands }).kept.wifi_quality)
      .toEqual(["TruLe Yours has the faster wifi"]);
  });

  it("trusts the cafe's own reviews and website without naming it", () => {
    const { kept } = attributedQuotes({ wifi_quality: ["fast wifi everywhere"] }, { reviews: ["Fast wifi everywhere, love it"], cafe, otherBrands });
    expect(kept.wifi_quality).toEqual(["fast wifi everywhere"]);
  });
});

describe("a website that can't be read keeps its stored evidence", () => {
  // Codex review, 2026-10-05: a timeout returned [], which overwrote stored sentences and re-tagged the cafe without them.
  const prior = ["Free WiFi and plenty of outlets."];
  it("keeps the stored sentences when the read failed", () => {
    expect(websiteToStore({ ok: false, error: "timed out" }, prior)).toEqual(prior);
  });
  it("replaces them only after the page was actually read", () => {
    expect(websiteToStore({ ok: true, sentences: [] }, prior)).toEqual([]);
    expect(websiteToStore({ ok: true, sentences: ["Quiet upstairs."] }, prior)).toEqual(["Quiet upstairs."]);
  });
});

describe("photo mood", () => {
  const urls = ["https://x/hero.jpg", "https://x/mood-1.jpg", "https://x/mood-2.jpg"];
  const photos = [{ index: 1, kind: "interior" }, { index: 2, kind: "food_drink" }, { index: 3, kind: "interior" }];

  it("keeps a label only when the model is sure, so a guess is stored as unknown", () => {
    const m = applyMood({ photos,
      style: [{ value: "cozy", confidence: 0.85, photo: 1 }, { value: "minimal", confidence: 0.69, photo: 3 }],
      focus: { value: "focus", confidence: 0.6, photo: 3 } }, urls);
    expect(m.style.map(s => s.value)).toEqual(["cozy"]);
    expect(m.focus).toEqual({ value: "unknown" });
  });

  it("keeps a label only if it came from an interior photo the model was shown", () => {
    // A latte close-up can't tell you the room is cozy; photo 9 doesn't exist.
    const m = applyMood({ photos,
      style: [{ value: "cozy", confidence: 0.9, photo: 2 }, { value: "artsy", confidence: 0.9, photo: 9 }],
      focus: { value: "social", confidence: 0.9, photo: null } }, urls);
    expect(m.style).toEqual([]);
    expect(m.focus.value).toBe("unknown");
  });

  it("records which photo each label came from, so the cafe page can show it", () => {
    const m = applyMood({ photos, style: [{ value: "plant-filled", confidence: 0.8, photo: 3, reason: "plants on every shelf" }],
      focus: { value: "focus", confidence: 0.75, photo: 1 } }, urls);
    expect(m.style[0]).toEqual({ value: "plant-filled", confidence: 0.8, photo: "https://x/mood-2.jpg", reason: "plants on every shelf" });
    expect(m.focus.photo).toBe("https://x/hero.jpg");
  });

  it("keeps at most 2 style words from the list, most confident first, no repeats", () => {
    const m = applyMood({ photos, focus: { value: "not_visible", confidence: 0.9, photo: 1 }, style: [
      { value: "minimal", confidence: 0.75, photo: 1 }, { value: "cozy", confidence: 0.95, photo: 3 },
      { value: "cozy", confidence: 0.8, photo: 1 }, { value: "rustic", confidence: 0.99, photo: 1 },
      { value: "industrial", confidence: 0.9, photo: 1 }] }, urls);
    expect(m.style.map(s => s.value)).toEqual(["cozy", "industrial"]);
    expect(m.focus.value).toBe("unknown");
  });

  it("puts mood words into both search texts, and leaves cafes without a mood unchanged", () => {
    const merged = { wifi: "fast", outlets: "unknown", noise: "unknown", laptop: "unknown", seating: "unknown" };
    const cafe = { name: "Elm Coffee", neighborhood: "Pioneer Square", address: "240 2nd Ave S, Seattle, WA 98104, USA", vibe_keywords: ["great pastries"] };
    const mood = { style: [{ value: "cozy" }, { value: "plant-filled" }], focus: { value: "focus" } };
    expect(moodWords(mood)).toEqual(["cozy", "plant-filled", "good for focus"]);
    expect(embedText({ ...cafe, mood }, merged, [])).toContain("great pastries, cozy, plant-filled, good for focus");
    expect(describeCafe({ ...cafe, mood }, merged)).toContain("The room looks cozy and plant-filled. Looks like a place for focused work.");
    expect(embedText({ ...cafe, mood: null }, merged, [])).toBe(embedText(cafe, merged, []));
    expect(moodSentence({ style: [], focus: { value: "unknown" } })).toBeNull();
  });

  it("never changes the productivity score", () => {
    const cafe = { google_rating: 4.5, wifi_quality_llm: "fast", noise_level_llm: "quiet" };
    const mood = { style: [{ value: "cozy" }], focus: { value: "social" } };
    expect(scriptScore({ ...cafe, mood })).toBe(scriptScore(cafe));
  });

  it("stops Google photo downloads at the monthly cap, counting only this billing month", () => {
    const now = new Date("2026-12-15T12:00:00Z");
    const rows = [
      { mood_photos: ["a", "b"], mood_photos_at: "2026-12-02T00:00:00Z" },
      { mood_photos: ["c", "d"], mood_photos_at: "2026-12-10T00:00:00Z" },
      { mood_photos: ["e", "f"], mood_photos_at: "2026-11-30T00:00:00Z" },   // last month
      { mood_photos: [],         mood_photos_at: "2026-12-11T00:00:00Z" },   // cafe had no extra photos
    ];
    expect(moodPhotoBudget(rows, 600, now)).toBe(596);
    expect(moodPhotoBudget(rows, 3, now)).toBe(0);
  });

  it("starts the billing month at Pacific midnight, erring early", () => {
    // 11pm Nov 30 in Seattle is already Dec 1 in UTC, but still November's bill.
    expect(billingMonthStart(new Date("2026-12-01T07:30:00Z")).toISOString()).toBe("2026-11-01T07:00:00.000Z");
    expect(billingMonthStart(new Date("2026-12-01T08:30:00Z")).toISOString()).toBe("2026-12-01T07:00:00.000Z");
  });
});

describe("finding more cafes", () => {
  const meters = (a, b) => {
    const k = Math.cos((a.lat * Math.PI) / 180);
    return Math.hypot((a.lat - b.lat) * 111320, (a.lng - b.lng) * 111320 * k);
  };

  it("re-searches a full circle with 4 smaller ones that leave no gap", () => {
    // Google stops at 20 results; a cafe anywhere in the full circle must
    // fall inside one of the smaller searches, or splitting can still miss it.
    const center = { lat: 47.6062, lng: -122.3321 };
    const pieces = splitCircle(center, 900);
    expect(pieces).toHaveLength(4);
    for (const p of pieces) expect(p.radius).toBeLessThan(900);
    for (let dx = -900; dx <= 900; dx += 50) {
      for (let dy = -900; dy <= 900; dy += 50) {
        if (Math.hypot(dx, dy) > 900) continue;
        const spot = { lat: center.lat + dy / 111320, lng: center.lng + dx / (111320 * Math.cos((center.lat * Math.PI) / 180)) };
        expect(pieces.some((p) => meters(spot, p) <= p.radius + 1)).toBe(true);
      }
    }
  });

  it("keeps places you can sit and work in, and drops shops that only list a cafe", () => {
    for (const t of ["coffee_shop", "cafe", "tea_house", "bakery", undefined]) expect(isCafeType(t)).toBe(true);
    for (const t of ["clothing_store", "golf_course", "vietnamese_restaurant", "donut_shop", "bar"]) expect(isCafeType(t)).toBe(false);
  });
});

describe("the daily Google refresh stays inside the free allowance", () => {
  const DAY = 24 * 60 * 60 * 1000;

  it("refreshes the oldest due cafes first, and only due ones", () => {
    const now = new Date("2026-12-01T09:00:00Z");
    const at = (days) => new Date(now - days * DAY).toISOString();
    const cafes = [
      { id: "fresh", business_status_checked_at: at(3) },
      { id: "old", business_status_checked_at: at(40) },
      { id: "due", business_status_checked_at: at(27) },
      { id: "never", business_status_checked_at: null },
    ];
    expect(refreshTargets(cafes, now).targets.map((c) => c.id)).toEqual(["never", "old", "due"]);
    expect(refreshTargets(cafes, now, { limit: 2 })).toMatchObject({ due: 3, targets: [{ id: "never" }, { id: "old" }] });
    expect(refreshTargets(cafes, now, { force: true, limit: 0 }).targets).toHaveLength(4);
  });

  it("stays under 1,000 calls in a month that used to have two full refresh days", () => {
    // Place Details Enterprise: 1,000 free a month. Before the daily cap, ~700
    // cafes all checked on Nov 4 came due again on Dec 1 and Dec 28: 1,400 calls.
    const cafes = Array.from({ length: 700 }, (_, i) => ({ id: i, business_status_checked_at: "2026-11-04T09:00:00Z" }));
    let calls = 0;
    for (let d = 1; d <= 31; d++) {
      const now = new Date(Date.UTC(2026, 11, d, 9));
      const { targets } = refreshTargets(cafes, now);
      calls += targets.length;
      for (const c of targets) c.business_status_checked_at = now.toISOString();
    }
    expect(REFRESH_PER_DAY * 31).toBeLessThanOrEqual(1000);
    expect(calls).toBeLessThanOrEqual(1000);
    // ...and every cafe still got its refresh, just spread over the month.
    expect(cafes.every((c) => c.business_status_checked_at.startsWith("2026-12"))).toBe(true);
  });
});

describe("the review refresh stays inside the free allowance", () => {
  it("only treats an error as a dead listing when it is about the Place ID", () => {
    expect(isDeadPlaceId(404)).toBe(true);
    expect(isDeadPlaceId(400, "Not a valid Place ID: abc")).toBe(true);
    expect(isDeadPlaceId(400, "API key not valid")).toBe(false);
    expect(isDeadPlaceId(403, "place id")).toBe(false);
  });

  const DAY = 24 * 60 * 60 * 1000;
  const now = new Date("2026-12-25T09:00:00Z");
  const at = (days) => new Date(now - days * DAY).toISOString();

  it("takes the longest-unread cafes first, counting either kind of read", () => {
    const cafes = [
      { id: "new", reviews_checked_at: at(3) },
      { id: "may", reviews_checked_at: at(200) },
      { id: "refreshed", reviews_checked_at: at(200), reviews_refreshed_at: at(5) },
      { id: "july", reviews_checked_at: at(150) },
      { id: "never" },
    ];
    expect(reviewRefreshTargets(cafes, now, { usedThisMonth: 0 }).map((c) => c.id)).toEqual(["never", "may", "july"]);
  });

  it("stops at the daily cap, and at what is left of the month's budget", () => {
    const cafes = Array.from({ length: 100 }, (_, id) => ({ id }));
    const n = (opts) => reviewRefreshTargets(cafes, now, opts).length;
    expect(n({ usedThisMonth: 0 })).toBe(REVIEW_REFRESH_PER_DAY);
    expect(n({ usedThisMonth: 0, limit: 500 })).toBe(REVIEW_REFRESH_PER_DAY);
    expect(n({ usedThisMonth: REVIEW_CALLS_PER_MONTH - 3 })).toBe(3);
    expect(n({ usedThisMonth: REVIEW_CALLS_PER_MONTH + 40 })).toBe(0);
    // Both Google allowances this spends from are 1,000 a month.
    expect(REVIEW_CALLS_PER_MONTH).toBeLessThan(1000);
    expect(REVIEW_REFRESH_PER_DAY * 31).toBeLessThan(REVIEW_CALLS_PER_MONTH);
  });

  it("gets round the whole catalog about once a month", () => {
    const cafes = Array.from({ length: 540 }, (_, id) => ({ id }));
    for (let d = 0; d < 27; d++) {
      const day = new Date(now.getTime() + d * DAY);
      for (const c of reviewRefreshTargets(cafes, day, { usedThisMonth: 0 })) c.reviews_refreshed_at = day.toISOString();
    }
    expect(cafes.every((c) => c.reviews_refreshed_at)).toBe(true);
  });

  it("queues re-tagging only when something about working there changed", () => {
    const base = { storedTexts: ["Great latte."], freshTexts: ["Great  latte."], oldSummary: "Loved for pastries.", newSummary: "Loved for pastries." };
    expect(reviewsChanged(base)).toBe(false);
    expect(reviewsChanged({ ...base, freshTexts: ["Best croissant in town."] })).toBe(false);
    expect(reviewsChanged({ ...base, freshTexts: ["The wifi is fast and there are outlets."] })).toBe(true);
    expect(reviewsChanged({ ...base, newSummary: "People bring a laptop and study here." })).toBe(true);
    expect(reviewsChanged({ ...base, newSummary: "" })).toBe(false);

    const tagged = { llm_tagged_at: at(10), reviews_checked_at: at(200) };
    expect(taggingReason(tagged)).toBe(null);
    expect(taggingReason({ ...tagged, reviews_changed_at: at(1) })).toBe("new_reviews");
    expect(taggingReason({ ...tagged, reviews_changed_at: at(30) })).toBe(null);
  });
});
