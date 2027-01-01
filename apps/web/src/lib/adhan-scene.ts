/**
 * The 3D scene of the adhan screen: a minaret under the sky of that prayer's hour, turning slowly
 * while the call leaves it as rings of light. It is a film, because TV boxes play films with ease
 * and draw 3D themselves with difficulty. `scripts/scenes` makes the files.
 */

/** Raise this when the files change. A screen keeps its copy until the address changes. */
const VERSION = 1;

/** The darkest colour of each sky, which the scene fades into. The words stand on it. */
const GROUND: Record<string, string> = {
  fajr: "#050e24",
  dhuhr: "#031d19",
  asr: "#0b1b18",
  maghrib: "#0f0a1e",
  isha: "#030811",
};

export function adhanScene(prayer: string) {
  const address = (type: string) => `/scenes/adhan-${prayer}.${type}?v=${VERSION}`;
  return {
    film: address("mp4"),
    /** The first moment of the film, for before it plays or where it cannot. */
    still: address("webp"),
    ground: GROUND[prayer],
  };
}

export const ADHAN_SCENES = Object.keys(GROUND).map(adhanScene);
