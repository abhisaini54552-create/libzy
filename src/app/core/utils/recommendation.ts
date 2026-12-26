import {
  FACILITY_META,
  Library,
  LibraryRecommendation,
  RecommendationPreferences,
  SLOT_META,
} from '../models';

const INR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const QUIET_TAG = 'Silent zone';

/** Points each criterion can contribute; they add up to 100. */
export const RECOMMENDATION_WEIGHTS = {
  budget: 30,
  distance: 25,
  facilities: 20,
  rating: 10,
  exam: 10,
  availability: 5,
} as const;

/** Monthly price for the chosen slot (half-day slots cost less). */
export function monthlyPriceFor(library: Library, prefs: Pick<RecommendationPreferences, 'slot'>): number {
  return Math.round(library.pricePerMonth * SLOT_META[prefs.slot].priceFactor);
}

function examTag(library: Library, exam: string | null): string | null {
  if (!exam) return null;
  const wanted = exam.toLowerCase();
  return library.tags.find((t) => wanted.includes(t.toLowerCase()) || t.toLowerCase().includes(wanted)) ?? null;
}

/**
 * Transparent rule-based scoring used when no AI service is connected.
 * Every point awarded or lost is explained in `reasons` or `tradeOffs`.
 */
export function scoreLibrary(library: Library, prefs: RecommendationPreferences): LibraryRecommendation {
  const w = RECOMMENDATION_WEIGHTS;
  const reasons: string[] = [];
  const tradeOffs: string[] = [];
  let score = 0;

  const price = monthlyPriceFor(library, prefs);
  if (prefs.maxMonthlyBudget === null || price <= prefs.maxMonthlyBudget) {
    score += w.budget;
    reasons.push(
      prefs.maxMonthlyBudget === null
        ? `${INR.format(price)}/month`
        : `${INR.format(price)}/month, within your ${INR.format(prefs.maxMonthlyBudget)} budget`,
    );
  } else {
    score += w.budget * (prefs.maxMonthlyBudget / price) ** 2;
    tradeOffs.push(`${INR.format(price - prefs.maxMonthlyBudget)} over budget`);
  }

  const distance = library.distanceKm;
  if (distance !== undefined) {
    const km = `${distance.toFixed(1)} km away`;
    if (prefs.maxDistanceKm === null) {
      score += w.distance * Math.max(0, 1 - distance / 15);
      reasons.push(km);
    } else if (distance <= prefs.maxDistanceKm) {
      score += w.distance * (0.6 + 0.4 * (1 - distance / Math.max(prefs.maxDistanceKm, 0.1)));
      reasons.push(km);
    } else {
      tradeOffs.push(`${km}, beyond your ${prefs.maxDistanceKm} km limit`);
    }
  }

  const required = prefs.facilities;
  const missing = required.filter((f) => !library.facilities.includes(f));
  const quietMissing = prefs.needsQuiet && !library.tags.includes(QUIET_TAG);
  const wantedCount = required.length + (prefs.needsQuiet ? 1 : 0);
  const metCount = wantedCount - missing.length - (quietMissing ? 1 : 0);
  score += wantedCount ? w.facilities * (metCount / wantedCount) : w.facilities;
  const met = required.filter((f) => library.facilities.includes(f));
  if (met.length) reasons.push(`Has ${met.map((f) => FACILITY_META[f].label.toLowerCase()).join(', ')}`);
  if (prefs.needsQuiet && !quietMissing) reasons.push('Silent study zone');
  if (missing.length) tradeOffs.push(`No ${missing.map((f) => FACILITY_META[f].label.toLowerCase()).join(', ')}`);
  if (quietMissing) tradeOffs.push('No dedicated silent zone');

  score += w.rating * Math.min(1, Math.max(0, (library.rating - 3) / 2));
  if (library.rating >= 4.3) reasons.push(`Rated ${library.rating.toFixed(1)} by ${library.reviewCount} students`);

  const tag = examTag(library, prefs.exam);
  if (tag) {
    score += w.exam;
    reasons.push(`Popular with ${tag} aspirants`);
  } else if (!prefs.exam) {
    score += w.exam / 2;
  }

  if (library.availableSeats > 0) {
    score += w.availability;
  } else {
    tradeOffs.push('Currently full');
  }

  return { library, score: Math.round(score), reasons, tradeOffs };
}

export function rankLibraries(libraries: readonly Library[], prefs: RecommendationPreferences): LibraryRecommendation[] {
  return libraries
    .map((lib) => scoreLibrary(lib, prefs))
    .sort((a, b) => b.score - a.score || (a.library.distanceKm ?? 0) - (b.library.distanceKm ?? 0));
}
