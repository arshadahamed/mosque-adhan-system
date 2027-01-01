/** Raise this when the pictures change. A screen keeps its copy until the address changes. */
const VERSION = 1;
const address = (name: string) => `/scenes/ramadan-${name}.webp?v=${VERSION}`;

/** The 3D pictures of the Tharaweeh countdown. `scripts/scenes/ramadan.py` makes them. */
export const RAMADAN_PICTURES = {
  lantern: address("lantern"),
  crescent: address("crescent"),
};
