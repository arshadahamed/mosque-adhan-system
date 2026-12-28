/**
 * Multi-layered 3D-shaded Bodymovin / Lottie v5.9 vector animations.
 * Uses radial & linear 3D specular gradients ("ty": "gf"), ambient occlusion shadows,
 * extruded bevel layers, and smooth 60fps cubic-bezier keyframe interpolation.
 */

export type Lottie3DIconName =
  | "crescent"
  | "mosque"
  | "clock"
  | "display"
  | "security"
  | "lantern"
  | "sun"
  | "weather-cloud"
  | "weather-rain"
  | "compass"
  | "adhan"
  | "silence-phone"
  | "tasbih"
  | "media-reel";

const ease = {
  o: { x: [0.42], y: [0] },
  i: { x: [0.58], y: [1] },
};

function makeTransform(opts?: {
  p?: unknown;
  a?: [number, number, number];
  s?: unknown;
  r?: unknown;
  o?: unknown;
}) {
  return {
    o: opts?.o ?? { a: 0, k: 100 },
    r: opts?.r ?? { a: 0, k: 0 },
    p: opts?.p ?? { a: 0, k: [100, 100, 0] },
    a: { a: 0, k: opts?.a ?? [0, 0, 0] },
    s: opts?.s ?? { a: 0, k: [100, 100, 100] },
  };
}

function radial3DFill(
  name: string,
  start: [number, number],
  end: [number, number],
  stops: [number, number, number, number][] // [offset, r, g, b]
) {
  const flat: number[] = [];
  for (const [off, r, g, b] of stops) {
    flat.push(off, r, g, b);
  }
  return {
    ty: "gf",
    nm: name,
    o: { a: 0, k: 100 },
    r: 1,
    bm: 0,
    g: { p: stops.length, k: { a: 0, k: flat } },
    s: { a: 0, k: start },
    e: { a: 0, k: end },
    t: 2, // Radial 3D lighting
  };
}

function linear3DFill(
  name: string,
  start: [number, number],
  end: [number, number],
  stops: [number, number, number, number][]
) {
  const flat: number[] = [];
  for (const [off, r, g, b] of stops) {
    flat.push(off, r, g, b);
  }
  return {
    ty: "gf",
    nm: name,
    o: { a: 0, k: 100 },
    r: 1,
    bm: 0,
    g: { p: stops.length, k: { a: 0, k: flat } },
    s: { a: 0, k: start },
    e: { a: 0, k: end },
    t: 1, // Linear bevel lighting
  };
}

function solidFill(rgb: [number, number, number], opacity = 100) {
  return {
    ty: "fl",
    c: { a: 0, k: [...rgb, 1] },
    o: { a: 0, k: opacity },
    r: 1,
    bm: 0,
  };
}

function groupTransform(p: [number, number] = [0, 0], r = 0, s: [number, number] = [100, 100], o = 100) {
  return {
    ty: "tr",
    p: { a: 0, k: p },
    a: { a: 0, k: [0, 0] },
    s: { a: 0, k: s },
    r: { a: 0, k: r },
    o: { a: 0, k: o },
    sk: { a: 0, k: 0 },
    sa: { a: 0, k: 0 },
  };
}

function shadowLayer(ind: number, y = 172, width = 92) {
  return {
    ddd: 0,
    ind,
    ty: 4,
    nm: "3D Drop Shadow",
    sr: 1,
    ks: makeTransform({
      p: { a: 0, k: [100, y, 0] },
      s: {
        a: 1,
        k: [
          { t: 0, s: [100, 100, 100], ...ease },
          { t: 90, s: [76, 72, 100], ...ease },
          { t: 180, s: [100, 100, 100] },
        ],
      },
      o: {
        a: 1,
        k: [
          { t: 0, s: [34], ...ease },
          { t: 90, s: [18], ...ease },
          { t: 180, s: [34] },
        ],
      },
    }),
    ao: 0,
    shapes: [
      {
        ty: "gr",
        it: [
          { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [width, 18] } },
          solidFill([0.04, 0.16, 0.12], 80),
          groupTransform(),
        ],
      },
    ],
    ip: 0,
    op: 180,
    st: 0,
    bm: 0,
  };
}

const floatPosition = (baseY = 96, amp = 9) => ({
  a: 1,
  k: [
    { t: 0, s: [100, baseY, 0], ...ease },
    { t: 90, s: [100, baseY - amp, 0], ...ease },
    { t: 180, s: [100, baseY, 0] },
  ],
});

const gentleTilt = (deg = 5) => ({
  a: 1,
  k: [
    { t: 0, s: [-deg], ...ease },
    { t: 90, s: [deg], ...ease },
    { t: 180, s: [-deg] },
  ],
});

// 1. 3D Crescent & Orbiting Star
const crescent3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Crescent",
  ddd: 0,
  assets: [],
  layers: [
    // Orbiting 3D Gold Star
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "3D Star",
      sr: 1,
      ks: makeTransform({
        p: {
          a: 1,
          k: [
            { t: 0, s: [132, 68, 0], ...ease },
            { t: 90, s: [138, 56, 0], ...ease },
            { t: 180, s: [132, 68, 0] },
          ],
        },
        r: {
          a: 1,
          k: [
            { t: 0, s: [0] },
            { t: 180, s: [360] },
          ],
        },
        s: {
          a: 1,
          k: [
            { t: 0, s: [92, 92, 100], ...ease },
            { t: 90, s: [112, 112, 100], ...ease },
            { t: 180, s: [92, 92, 100] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            {
              ty: "sr",
              sy: 1,
              d: 1,
              pt: { a: 0, k: 5 },
              p: { a: 0, k: [0, 0] },
              r: { a: 0, k: 0 },
              ir: { a: 0, k: 9 },
              is: { a: 0, k: 0 },
              or: { a: 0, k: 21 },
              os: { a: 0, k: 0 },
            },
            radial3DFill("Star 3D", [-6, -6], [18, 18], [
              [0, 1.0, 0.96, 0.78],
              [0.45, 0.93, 0.75, 0.32],
              [1, 0.65, 0.45, 0.1],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    // Volumetric 3D Crescent Body (Emerald Sphere Core + Golden 3D Rim)
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "3D Crescent Sphere",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 9),
        r: gentleTilt(4),
      }),
      ao: 0,
      shapes: [
        // Back 3D Extruded Brass Bevel
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [-4, 4] }, s: { a: 0, k: [112, 112] } },
            linear3DFill("Brass Extrusion", [-55, -55], [55, 55], [
              [0, 0.96, 0.82, 0.44],
              [0.5, 0.76, 0.56, 0.18],
              [1, 0.48, 0.33, 0.08],
            ]),
            groupTransform(),
          ],
        },
        // Lit 3D Golden Sphere
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [108, 108] } },
            radial3DFill("Gold Lit", [-26, -28], [56, 56], [
              [0, 1.0, 0.95, 0.76],
              [0.42, 0.9, 0.71, 0.29],
              [0.82, 0.69, 0.49, 0.14],
              [1, 0.46, 0.31, 0.07],
            ]),
            groupTransform(),
          ],
        },
        // Inner Carved 3D Emerald Orb (creates rich 3D jewel crescent)
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [18, -12] }, s: { a: 0, k: [86, 86] } },
            radial3DFill("Emerald Jewel", [4, -28], [52, 34], [
              [0, 0.18, 0.74, 0.54],
              [0.55, 0.06, 0.38, 0.27],
              [1, 0.03, 0.17, 0.13],
            ]),
            groupTransform(),
          ],
        },
        // Specular Glass Highlight
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [-28, -22] }, s: { a: 0, k: [16, 30] } },
            solidFill([1, 0.99, 0.92], 45),
            groupTransform([0, 0], 28),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    // Ambient Halo
    {
      ddd: 0,
      ind: 3,
      ty: 4,
      nm: "Halo",
      sr: 1,
      ks: makeTransform({
        p: { a: 0, k: [100, 96, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [92, 92, 100], ...ease },
            { t: 90, s: [108, 108, 100], ...ease },
            { t: 180, s: [92, 92, 100] },
          ],
        },
        o: {
          a: 1,
          k: [
            { t: 0, s: [22], ...ease },
            { t: 90, s: [38], ...ease },
            { t: 180, s: [22] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [142, 142] } },
            radial3DFill("Glow", [0, 0], [71, 0], [
              [0, 0.92, 0.74, 0.34],
              [1, 0.06, 0.36, 0.26],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(4, 174, 88),
  ],
};

// 2. 3D Mosque Dome & Minarets
const mosque3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Mosque",
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "3D Mosque Structure",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(98, 7),
      }),
      ao: 0,
      shapes: [
        // Finial Gold Orb
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, -56] }, s: { a: 0, k: [14, 14] } },
            radial3DFill("Finial", [-3, -59], [7, -50], [
              [0, 1, 0.96, 0.78],
              [0.5, 0.9, 0.7, 0.26],
              [1, 0.55, 0.38, 0.08],
            ]),
            groupTransform(),
          ],
        },
        // Main 3D Emerald Dome
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, -14] }, s: { a: 0, k: [86, 76] } },
            radial3DFill("Emerald Dome 3D", [-18, -34], [46, 16], [
              [0, 0.32, 0.88, 0.66],
              [0.45, 0.08, 0.56, 0.4],
              [0.85, 0.04, 0.32, 0.23],
              [1, 0.02, 0.18, 0.13],
            ]),
            groupTransform(),
          ],
        },
        // Dome Specular Highlight
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [-18, -26] }, s: { a: 0, k: [24, 14] } },
            solidFill([0.85, 1, 0.94], 42),
            groupTransform([0, 0], -24),
          ],
        },
        // Left & Right 3D Minaret Towers
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [-54, -2] }, s: { a: 0, k: [18, 82] }, r: { a: 0, k: 9 } },
            linear3DFill("Left Minaret", [-63, 0], [-45, 0], [
              [0, 0.99, 0.96, 0.88],
              [0.55, 0.88, 0.82, 0.7],
              [1, 0.68, 0.61, 0.49],
            ]),
            groupTransform(),
          ],
        },
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [-54, -44] }, s: { a: 0, k: [20, 22] } },
            radial3DFill("Left Cap", [-58, -48], [-46, -36], [
              [0, 1, 0.94, 0.72],
              [1, 0.68, 0.48, 0.14],
            ]),
            groupTransform(),
          ],
        },
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [54, -2] }, s: { a: 0, k: [18, 82] }, r: { a: 0, k: 9 } },
            linear3DFill("Right Minaret", [45, 0], [63, 0], [
              [0, 0.99, 0.96, 0.88],
              [0.55, 0.88, 0.82, 0.7],
              [1, 0.68, 0.61, 0.49],
            ]),
            groupTransform(),
          ],
        },
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [54, -44] }, s: { a: 0, k: [20, 22] } },
            radial3DFill("Right Cap", [50, -48], [62, -36], [
              [0, 1, 0.94, 0.72],
              [1, 0.68, 0.48, 0.14],
            ]),
            groupTransform(),
          ],
        },
        // Sanctuary Limestone 3D Base Facade
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 18] }, s: { a: 0, k: [104, 52] }, r: { a: 0, k: 12 } },
            linear3DFill("Stone Facade", [-52, -8], [52, 44], [
              [0, 1, 0.98, 0.93],
              [0.6, 0.91, 0.86, 0.76],
              [1, 0.76, 0.69, 0.56],
            ]),
            groupTransform(),
          ],
        },
        // Glowing Golden Mihrab Archway Door
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 24] }, s: { a: 0, k: [28, 38] }, r: { a: 0, k: 14 } },
            radial3DFill("Portal Glow", [0, 16], [20, 42], [
              [0, 1, 0.92, 0.62],
              [0.6, 0.85, 0.62, 0.2],
              [1, 0.48, 0.32, 0.08],
            ]),
            groupTransform(),
          ],
        },
        // 3D Plinth Step
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 46] }, s: { a: 0, k: [138, 12] }, r: { a: 0, k: 6 } },
            linear3DFill("Gold Plinth", [-69, 46], [69, 46], [
              [0, 0.74, 0.54, 0.18],
              [0.5, 0.95, 0.79, 0.4],
              [1, 0.66, 0.47, 0.14],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(2, 174, 118),
  ],
};

// 3. 3D Adhan Chronometer / Horology Clock
const clock3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Clock",
  ddd: 0,
  assets: [],
  layers: [
    // Sweeping Minute Hand
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Minute Hand",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 8),
        r: {
          a: 1,
          k: [
            { t: 0, s: [0] },
            { t: 180, s: [360] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, -18] }, s: { a: 0, k: [6, 38] }, r: { a: 0, k: 3 } },
            solidFill([0.95, 0.78, 0.36]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    // Hour Hand + Center 3D Jewel Cap
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "Hour Hand",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 8),
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [11, 0] }, s: { a: 0, k: [26, 7] }, r: { a: 0, k: 3.5 } },
            solidFill([0.16, 0.82, 0.58]),
            groupTransform([0, 0], -25),
          ],
        },
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [14, 14] } },
            radial3DFill("Center Cap", [-3, -3], [8, 8], [
              [0, 1, 0.96, 0.78],
              [1, 0.72, 0.5, 0.14],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    // 3D Bevelled Brass & Emerald Watch Body
    {
      ddd: 0,
      ind: 3,
      ty: 4,
      nm: "3D Clock Case",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 8),
      }),
      ao: 0,
      shapes: [
        // Top Chronometer Crown
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, -64] }, s: { a: 0, k: [22, 12] }, r: { a: 0, k: 5 } },
            linear3DFill("Crown", [-11, -64], [11, -64], [
              [0, 0.98, 0.85, 0.48],
              [1, 0.65, 0.45, 0.12],
            ]),
            groupTransform(),
          ],
        },
        // Outer 3D Gold Bezel
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [118, 118] } },
            linear3DFill("Brass Bezel", [-55, -55], [55, 55], [
              [0, 1, 0.92, 0.62],
              [0.5, 0.84, 0.63, 0.22],
              [1, 0.5, 0.34, 0.08],
            ]),
            groupTransform(),
          ],
        },
        // Recessed 3D Deep Emerald Dial
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [96, 96] } },
            radial3DFill("Dial Face", [-18, -20], [54, 54], [
              [0, 0.09, 0.34, 0.26],
              [0.65, 0.04, 0.2, 0.15],
              [1, 0.02, 0.11, 0.08],
            ]),
            groupTransform(),
          ],
        },
        // 4 Cardinal Gold Markers
        ...[
          [0, -38],
          [38, 0],
          [0, 38],
          [-38, 0],
        ].map(([mx, my]) => ({
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [mx, my] }, s: { a: 0, k: [7, 7] } },
            solidFill([0.95, 0.8, 0.42]),
            groupTransform(),
          ],
        })),
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(4, 174, 92),
  ],
};

// 4. 3D Smart TV Display & Live Prayer Cards
const display3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Smart Display",
  ddd: 0,
  assets: [],
  layers: [
    // Pulsing Live Beacon Dot
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Live Pulse",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(94, 7),
        o: {
          a: 1,
          k: [
            { t: 0, s: [100], ...ease },
            { t: 45, s: [35], ...ease },
            { t: 90, s: [100], ...ease },
            { t: 135, s: [35], ...ease },
            { t: 180, s: [100] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [44, -26] }, s: { a: 0, k: [10, 10] } },
            solidFill([0.2, 0.92, 0.62]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    // 3D Bevelled TV Screen & Stand
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "3D TV Chassis",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(94, 7),
        r: gentleTilt(2.5),
      }),
      ao: 0,
      shapes: [
        // 3D Gold Extruded Frame
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [-3, 3] }, s: { a: 0, k: [140, 94] }, r: { a: 0, k: 16 } },
            linear3DFill("Frame Bevel", [-70, -45], [70, 48], [
              [0, 0.95, 0.8, 0.42],
              [0.5, 0.72, 0.52, 0.16],
              [1, 0.42, 0.29, 0.08],
            ]),
            groupTransform(),
          ],
        },
        // Lit Screen Surface
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [134, 88] }, r: { a: 0, k: 14 } },
            radial3DFill("Screen Glass", [-35, -25], [75, 55], [
              [0, 0.11, 0.4, 0.3],
              [0.55, 0.05, 0.22, 0.17],
              [1, 0.02, 0.11, 0.09],
            ]),
            groupTransform(),
          ],
        },
        // Left Active Prayer Hero Block on Screen
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [-28, -6] }, s: { a: 0, k: [54, 42] }, r: { a: 0, k: 8 } },
            linear3DFill("Hero Card", [-55, -27], [-1, 15], [
              [0, 0.96, 0.8, 0.38],
              [1, 0.74, 0.52, 0.15],
            ]),
            groupTransform(),
          ],
        },
        // Right Clock Module on Screen
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [28, -6] }, s: { a: 0, k: [48, 42] }, r: { a: 0, k: 8 } },
            solidFill([0.16, 0.78, 0.56], 32),
            groupTransform(),
          ],
        },
        // 5 Bottom Prayer Mini-Pills
        ...[-44, -22, 0, 22, 44].map((px, idx) => ({
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [px, 27] }, s: { a: 0, k: [17, 12] }, r: { a: 0, k: 4 } },
            solidFill(idx === 2 ? [0.95, 0.78, 0.36] : [0.22, 0.85, 0.62], idx === 2 ? 95 : 40),
            groupTransform(),
          ],
        })),
        // Brushed Brass Stand Neck & Pedestal
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 52] }, s: { a: 0, k: [16, 14] }, r: { a: 0, k: 3 } },
            solidFill([0.76, 0.57, 0.2]),
            groupTransform(),
          ],
        },
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 60] }, s: { a: 0, k: [58, 8] }, r: { a: 0, k: 4 } },
            linear3DFill("Stand Base", [-29, 60], [29, 60], [
              [0, 0.68, 0.48, 0.14],
              [0.5, 0.96, 0.82, 0.44],
              [1, 0.65, 0.45, 0.12],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(3, 175, 114),
  ],
};

// 5. 3D Security Shield & Verified Keyhole/Core (for Auth & RBAC)
const security3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Security Shield",
  ddd: 0,
  assets: [],
  layers: [
    // Breathing Inner Verified Core
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Verified Emblem",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(95, 8),
        s: {
          a: 1,
          k: [
            { t: 0, s: [94, 94, 100], ...ease },
            { t: 90, s: [108, 108, 100], ...ease },
            { t: 180, s: [94, 94, 100] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, -2] }, s: { a: 0, k: [42, 42] } },
            radial3DFill("Gold Seal", [-10, -12], [24, 20], [
              [0, 1, 0.96, 0.78],
              [0.5, 0.91, 0.72, 0.3],
              [1, 0.62, 0.42, 0.1],
            ]),
            groupTransform(),
          ],
        },
        // Keyhole / Lock Core
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, -6] }, s: { a: 0, k: [12, 12] } },
            { ty: "rc", d: 1, p: { a: 0, k: [0, 4] }, s: { a: 0, k: [7, 13] }, r: { a: 0, k: 3 } },
            solidFill([0.04, 0.24, 0.18]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    // 3D Faceted Shield Body
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "3D Shield Body",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(95, 8),
      }),
      ao: 0,
      shapes: [
        // Shield Bezier Contour (Outer Brass Rim)
        {
          ty: "gr",
          it: [
            {
              ty: "sh",
              d: 1,
              ks: {
                a: 0,
                k: {
                  c: true,
                  v: [
                    [0, -58],
                    [48, -40],
                    [44, 12],
                    [0, 58],
                    [-44, 12],
                    [-48, -40],
                  ],
                  i: [
                    [-18, 0],
                    [0, -14],
                    [10, -20],
                    [20, -10],
                    [0, 20],
                    [-14, 6],
                  ],
                  o: [
                    [18, 0],
                    [0, 20],
                    [-10, 20],
                    [-20, -10],
                    [-10, -20],
                    [14, -6],
                  ],
                },
              },
            },
            linear3DFill("Shield Gold Rim", [-48, -58], [48, 58], [
              [0, 1, 0.92, 0.6],
              [0.5, 0.82, 0.61, 0.21],
              [1, 0.48, 0.33, 0.08],
            ]),
            groupTransform(),
          ],
        },
        // Inner 3D Emerald Shield Plate
        {
          ty: "gr",
          it: [
            {
              ty: "sh",
              d: 1,
              ks: {
                a: 0,
                k: {
                  c: true,
                  v: [
                    [0, -49],
                    [40, -33],
                    [36, 10],
                    [0, 49],
                    [-36, 10],
                    [-40, -33],
                  ],
                  i: [
                    [-15, 0],
                    [0, -12],
                    [8, -16],
                    [16, -8],
                    [0, 16],
                    [-12, 5],
                  ],
                  o: [
                    [15, 0],
                    [0, 16],
                    [-8, 16],
                    [-16, -8],
                    [-8, -16],
                    [12, -5],
                  ],
                },
              },
            },
            radial3DFill("Emerald Plate", [-16, -26], [45, 48], [
              [0, 0.22, 0.82, 0.6],
              [0.5, 0.07, 0.46, 0.33],
              [1, 0.03, 0.2, 0.15],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(3, 174, 84),
  ],
};

// 6. 3D Fanoos / Sanctuary Brass Lantern
const lantern3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Lantern",
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Swinging 3D Lantern",
      sr: 1,
      ks: makeTransform({
        p: { a: 0, k: [100, 40, 0] },
        a: [0, -52, 0],
        r: gentleTilt(5),
      }),
      ao: 0,
      shapes: [
        // Top Ring & Chain
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, -48] }, s: { a: 0, k: [16, 16] } },
            solidFill([0.9, 0.71, 0.29]),
            groupTransform(),
          ],
        },
        // 3D Lantern Dome Cap
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, -24] }, s: { a: 0, k: [56, 36] } },
            radial3DFill("Lantern Dome", [-12, -34], [28, -10], [
              [0, 1, 0.94, 0.72],
              [0.5, 0.84, 0.63, 0.22],
              [1, 0.48, 0.32, 0.08],
            ]),
            groupTransform(),
          ],
        },
        // Glowing Glass Chamber
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 10] }, s: { a: 0, k: [54, 58] }, r: { a: 0, k: 14 } },
            radial3DFill("Chamber Glow", [0, 8], [34, 34], [
              [0, 1, 0.98, 0.84],
              [0.45, 0.98, 0.79, 0.32],
              [0.85, 0.12, 0.56, 0.4],
              [1, 0.05, 0.28, 0.2],
            ]),
            groupTransform(),
          ],
        },
        // Brass Lattice Ribs
        ...[-16, 0, 16].map((rx) => ({
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [rx, 10] }, s: { a: 0, k: [4, 56] }, r: { a: 0, k: 2 } },
            solidFill([0.55, 0.38, 0.1], 65),
            groupTransform(),
          ],
        })),
        // Bottom 3D Brass Base & Finial
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 42] }, s: { a: 0, k: [64, 12] }, r: { a: 0, k: 6 } },
            linear3DFill("Base", [-32, 42], [32, 42], [
              [0, 0.65, 0.45, 0.12],
              [0.5, 0.96, 0.82, 0.44],
              [1, 0.62, 0.42, 0.1],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(2, 174, 78),
  ],
};

// 7. 3D Radiant Golden Sun (Daytime Prayers & Clear Weather)
const sun3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Sun",
  ddd: 0,
  assets: [],
  layers: [
    // Slowly Rotating 3D Solar Corona Rays
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Solar Rays",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 6),
        r: {
          a: 1,
          k: [
            { t: 0, s: [0] },
            { t: 180, s: [90] },
          ],
        },
        s: {
          a: 1,
          k: [
            { t: 0, s: [96, 96, 100], ...ease },
            { t: 90, s: [106, 106, 100], ...ease },
            { t: 180, s: [96, 96, 100] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            {
              ty: "sr",
              sy: 1,
              d: 1,
              pt: { a: 0, k: 12 },
              p: { a: 0, k: [0, 0] },
              r: { a: 0, k: 0 },
              ir: { a: 0, k: 48 },
              is: { a: 0, k: 22 },
              or: { a: 0, k: 66 },
              os: { a: 0, k: 28 },
            },
            radial3DFill("Corona Rays", [0, 0], [66, 66], [
              [0, 1, 0.95, 0.62],
              [0.55, 0.98, 0.72, 0.2],
              [1, 0.88, 0.44, 0.08],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    // Volumetric 3D Sun Core Sphere + Specular Highlight
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "Sun Core",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 6),
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [84, 84] } },
            radial3DFill("Sun Sphere", [-20, -22], [44, 44], [
              [0, 1, 0.99, 0.88],
              [0.45, 1, 0.84, 0.32],
              [0.85, 0.94, 0.56, 0.1],
              [1, 0.78, 0.34, 0.06],
            ]),
            groupTransform(),
          ],
        },
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [-16, -18] }, s: { a: 0, k: [24, 14] } },
            solidFill([1, 1, 0.95], 55),
            groupTransform([0, 0], -28),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(3, 174, 86),
  ],
};

// 8. 3D Volumetric Cloud & Golden Sun (Fair / Cloudy / Misty Weather)
const weatherCloud3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Weather Cloud",
  ddd: 0,
  assets: [],
  layers: [
    // Peeking 3D Golden Sun Orb behind cloud
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Peeking Sun",
      sr: 1,
      ks: makeTransform({
        p: {
          a: 1,
          k: [
            { t: 0, s: [128, 74, 0], ...ease },
            { t: 90, s: [134, 66, 0], ...ease },
            { t: 180, s: [128, 74, 0] },
          ],
        },
        s: {
          a: 1,
          k: [
            { t: 0, s: [95, 95, 100], ...ease },
            { t: 90, s: [108, 108, 100], ...ease },
            { t: 180, s: [95, 95, 100] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [62, 62] } },
            radial3DFill("Sun Behind Cloud", [-14, -14], [32, 32], [
              [0, 1, 0.98, 0.82],
              [0.5, 0.99, 0.78, 0.24],
              [1, 0.88, 0.46, 0.08],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    // Soft Drifting 3D Sculpted Cloud
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "3D Cloud",
      sr: 1,
      ks: makeTransform({
        p: {
          a: 1,
          k: [
            { t: 0, s: [94, 114, 0], ...ease },
            { t: 90, s: [104, 108, 0], ...ease },
            { t: 180, s: [94, 114, 0] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [-30, 2] }, s: { a: 0, k: [54, 48] } },
            { ty: "el", p: { a: 0, k: [-2, -16] }, s: { a: 0, k: [68, 62] } },
            { ty: "el", p: { a: 0, k: [32, 2] }, s: { a: 0, k: [50, 44] } },
            { ty: "rc", d: 1, p: { a: 0, k: [0, 14] }, s: { a: 0, k: [94, 32] }, r: { a: 0, k: 16 } },
            radial3DFill("Cloud Pearl", [-18, -32], [58, 36], [
              [0, 1, 1, 1],
              [0.55, 0.89, 0.93, 0.97],
              [1, 0.68, 0.76, 0.86],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(3, 174, 108),
  ],
};

// 9. 3D Rain Cloud with Falling Luminous Droplets (Rain / Showers / Storm)
const weatherRain3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Rain Cloud",
  ddd: 0,
  assets: [],
  layers: [
    // Animated Falling 3D Cyan Raindrops
    ...[
      { ind: 1, x: 74, offset: 0 },
      { ind: 2, x: 100, offset: 30 },
      { ind: 3, x: 126, offset: 60 },
    ].map(({ ind, x, offset }) => ({
      ddd: 0,
      ind,
      ty: 4,
      nm: `Raindrop ${ind}`,
      sr: 1,
      ks: makeTransform({
        p: {
          a: 1,
          k: [
            { t: 0, s: [x, 124 + (offset % 18), 0], ...ease },
            { t: 90, s: [x - 5, 162, 0], ...ease },
            { t: 91, s: [x, 118, 0] },
            { t: 180, s: [x - 5, 158, 0] },
          ],
        },
        o: {
          a: 1,
          k: [
            { t: 0, s: [90], ...ease },
            { t: 80, s: [10], ...ease },
            { t: 91, s: [95], ...ease },
            { t: 175, s: [15] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [9, 22] }, r: { a: 0, k: 5 } },
            linear3DFill("Raindrop", [-4, -10], [4, 10], [
              [0, 0.72, 0.96, 1],
              [1, 0.16, 0.68, 0.96],
            ]),
            groupTransform([0, 0], 14),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    })),
    // 3D Storm-Slate Cloud
    {
      ddd: 0,
      ind: 4,
      ty: 4,
      nm: "3D Storm Cloud",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(84, 5),
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [-30, 4] }, s: { a: 0, k: [52, 46] } },
            { ty: "el", p: { a: 0, k: [-2, -14] }, s: { a: 0, k: [68, 60] } },
            { ty: "el", p: { a: 0, k: [32, 4] }, s: { a: 0, k: [50, 44] } },
            { ty: "rc", d: 1, p: { a: 0, k: [0, 14] }, s: { a: 0, k: [94, 30] }, r: { a: 0, k: 15 } },
            radial3DFill("Rain Cloud", [-18, -32], [58, 36], [
              [0, 0.88, 0.93, 0.98],
              [0.5, 0.56, 0.67, 0.8],
              [1, 0.3, 0.4, 0.54],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(5, 178, 92),
  ],
};

// 10. 3D Brass Qibla Astrolabe Compass (Qibla Bearing Telemetry)
const compass3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Qibla Compass",
  ddd: 0,
  assets: [],
  layers: [
    // Animated Oscillating Qibla Needle (Ruby North / Gold South)
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Compass Needle",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 6),
        r: {
          a: 1,
          k: [
            { t: 0, s: [32], ...ease },
            { t: 45, s: [48], ...ease },
            { t: 90, s: [36], ...ease },
            { t: 135, s: [44], ...ease },
            { t: 180, s: [32] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        // North Ruby-Gold Pointer
        {
          ty: "gr",
          it: [
            {
              ty: "sh",
              d: 1,
              ks: {
                a: 0,
                k: { c: true, v: [[0, -40], [10, 0], [-10, 0]], i: [[0, 0], [0, 0], [0, 0]], o: [[0, 0], [0, 0], [0, 0]] },
              },
            },
            linear3DFill("Needle North", [-10, -40], [10, 0], [
              [0, 1, 0.84, 0.36],
              [1, 0.92, 0.36, 0.28],
            ]),
            groupTransform(),
          ],
        },
        // South Emerald Pointer
        {
          ty: "gr",
          it: [
            {
              ty: "sh",
              d: 1,
              ks: {
                a: 0,
                k: { c: true, v: [[0, 40], [10, 0], [-10, 0]], i: [[0, 0], [0, 0], [0, 0]], o: [[0, 0], [0, 0], [0, 0]] },
              },
            },
            solidFill([0.2, 0.84, 0.62]),
            groupTransform(),
          ],
        },
        // Center Brass Pin
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [14, 14] } },
            radial3DFill("Center Pin", [-3, -3], [8, 8], [
              [0, 1, 0.97, 0.82],
              [1, 0.66, 0.45, 0.12],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    // 3D Beveled Gold Astrolabe Housing
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "Compass Body",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 6),
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [120, 120] } },
            linear3DFill("Astrolabe Gold", [-56, -56], [56, 56], [
              [0, 1, 0.94, 0.66],
              [0.5, 0.85, 0.64, 0.22],
              [1, 0.48, 0.32, 0.08],
            ]),
            groupTransform(),
          ],
        },
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [98, 98] } },
            radial3DFill("Compass Dial", [-18, -18], [52, 52], [
              [0, 0.1, 0.42, 0.32],
              [0.65, 0.04, 0.22, 0.17],
              [1, 0.02, 0.11, 0.08],
            ]),
            groupTransform(),
          ],
        },
        // 8-Point Cardinal Dots
        ...[
          [0, -40],
          [40, 0],
          [0, 40],
          [-40, 0],
        ].map(([cx, cy]) => ({
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [cx, cy] }, s: { a: 0, k: [6, 6] } },
            solidFill([0.96, 0.82, 0.44]),
            groupTransform(),
          ],
        })),
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(3, 174, 92),
  ],
};

// 11. 3D Adhan Acoustic Waves & Golden Sound Emblem (Adhan Calling & Pre-Adhan)
const adhan3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Adhan Waves",
  ddd: 0,
  assets: [],
  layers: [
    // 2 Expanding Concentric Acoustic Wave Rings
    ...[
      { ind: 1, startScale: 72, endScale: 138, startOp: 75 },
      { ind: 2, startScale: 52, endScale: 118, startOp: 90 },
    ].map(({ ind, startScale, endScale, startOp }) => ({
      ddd: 0,
      ind,
      ty: 4,
      nm: `Sound Wave ${ind}`,
      sr: 1,
      ks: makeTransform({
        p: { a: 0, k: [100, 96, 0] },
        s: {
          a: 1,
          k: [
            { t: 0, s: [startScale, startScale, 100], ...ease },
            { t: 90, s: [endScale, endScale, 100], ...ease },
            { t: 91, s: [startScale, startScale, 100] },
            { t: 180, s: [endScale, endScale, 100] },
          ],
        },
        o: {
          a: 1,
          k: [
            { t: 0, s: [startOp], ...ease },
            { t: 88, s: [0], ...ease },
            { t: 91, s: [startOp], ...ease },
            { t: 178, s: [0] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [110, 110] } },
            {
              ty: "st",
              c: { a: 0, k: ind === 1 ? [0.95, 0.78, 0.34, 1] : [0.2, 0.88, 0.62, 1] },
              o: { a: 0, k: 100 },
              w: { a: 0, k: 5 },
              lc: 2,
              lj: 2,
            },
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    })),
    // 3D Golden Sanctuary Bell / Acoustic Medallion Core
    {
      ddd: 0,
      ind: 3,
      ty: 4,
      nm: "Adhan Medallion",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 6),
        s: {
          a: 1,
          k: [
            { t: 0, s: [96, 96, 100], ...ease },
            { t: 45, s: [106, 106, 100], ...ease },
            { t: 90, s: [96, 96, 100], ...ease },
            { t: 135, s: [106, 106, 100], ...ease },
            { t: 180, s: [96, 96, 100] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [88, 88] } },
            radial3DFill("Adhan Gold Orb", [-20, -20], [44, 44], [
              [0, 1, 0.96, 0.78],
              [0.45, 0.94, 0.74, 0.28],
              [1, 0.56, 0.38, 0.1],
            ]),
            groupTransform(),
          ],
        },
        // Inner 3D Emerald Acoustic Cone + Sound Bars
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [-14, 0] }, s: { a: 0, k: [16, 20] }, r: { a: 0, k: 4 } },
            {
              ty: "sh",
              d: 1,
              ks: {
                a: 0,
                k: {
                  c: true,
                  v: [[-6, -10], [16, -24], [16, 24], [-6, 10]],
                  i: [[0, 0], [0, 0], [0, 0], [0, 0]],
                  o: [[0, 0], [0, 0], [0, 0], [0, 0]],
                },
              },
            },
            radial3DFill("Speaker Cone", [-14, -18], [22, 22], [
              [0, 0.16, 0.68, 0.48],
              [1, 0.04, 0.28, 0.2],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(4, 174, 86),
  ],
};

// 12. 3D Silence Mobile Phone Icon (Silence Overlay at Iqamah)
const silencePhone3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Silence Phone",
  ddd: 0,
  assets: [],
  layers: [
    // Diagonal 3D Prohibition Slash pulsing smoothly
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Silence Slash",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 6),
        s: {
          a: 1,
          k: [
            { t: 0, s: [96, 96, 100], ...ease },
            { t: 90, s: [106, 106, 100], ...ease },
            { t: 180, s: [96, 96, 100] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [118, 12] }, r: { a: 0, k: 6 } },
            linear3DFill("Alert Slash", [-59, 0], [59, 0], [
              [0, 0.98, 0.42, 0.42],
              [0.5, 0.98, 0.78, 0.34],
              [1, 0.92, 0.28, 0.32],
            ]),
            groupTransform([0, 0], -42),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    // 3D Smartphone Chassis with gentle vibration-tilt settle
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "3D Smartphone",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 6),
        r: {
          a: 1,
          k: [
            { t: 0, s: [-6], ...ease },
            { t: 18, s: [6], ...ease },
            { t: 36, s: [-5], ...ease },
            { t: 54, s: [0], ...ease },
            { t: 180, s: [0] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        // Gold Bezel Extrusion
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [-3, 3] }, s: { a: 0, k: [74, 122] }, r: { a: 0, k: 18 } },
            linear3DFill("Phone Rim", [-37, -61], [37, 61], [
              [0, 0.98, 0.84, 0.46],
              [0.5, 0.76, 0.56, 0.18],
              [1, 0.44, 0.3, 0.08],
            ]),
            groupTransform(),
          ],
        },
        // Deep Obsidian Screen Glass
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [64, 110] }, r: { a: 0, k: 14 } },
            radial3DFill("Phone Glass", [-16, -30], [36, 56], [
              [0, 0.14, 0.28, 0.24],
              [0.6, 0.05, 0.12, 0.1],
              [1, 0.02, 0.05, 0.05],
            ]),
            groupTransform(),
          ],
        },
        // Top Speaker Bar + Bottom Home Indicator
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, -44] }, s: { a: 0, k: [20, 4] }, r: { a: 0, k: 2 } },
            { ty: "rc", d: 1, p: { a: 0, k: [0, 44] }, s: { a: 0, k: [24, 4] }, r: { a: 0, k: 2 } },
            solidFill([0.95, 0.8, 0.42], 65),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(3, 174, 78),
  ],
};

// 13. 3D Illuminated Tasbih Prayer Beads (Post-Prayer Dhikr & Devotional Wisdom)
const tasbih3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Tasbih Beads",
  ddd: 0,
  assets: [],
  layers: [
    // Gently Rotating Ring of 12 Volumetric Emerald & Gold Beads
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Bead Ring",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(90, 6),
        r: {
          a: 1,
          k: [
            { t: 0, s: [0] },
            { t: 180, s: [360] },
          ],
        },
      }),
      ao: 0,
      shapes: Array.from({ length: 12 }).map((_, i) => {
        const angle = (i / 12) * Math.PI * 2;
        const bx = Math.round(Math.cos(angle) * 46);
        const by = Math.round(Math.sin(angle) * 46);
        const isGoldDivider = i % 4 === 0;
        return {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [bx, by] }, s: { a: 0, k: isGoldDivider ? [20, 20] : [17, 17] } },
            radial3DFill(
              `Bead ${i}`,
              [bx - 4, by - 4],
              [bx + 9, by + 9],
              isGoldDivider
                ? [
                    [0, 1, 0.96, 0.78],
                    [0.5, 0.92, 0.72, 0.28],
                    [1, 0.56, 0.38, 0.1],
                  ]
                : [
                    [0, 0.48, 0.96, 0.78],
                    [0.5, 0.1, 0.62, 0.44],
                    [1, 0.03, 0.26, 0.19],
                  ]
            ),
            groupTransform(),
          ],
        };
      }),
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    // Golden Imam Tassel Pendant at Bottom
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "Gold Tassel",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(90, 6),
        r: gentleTilt(4),
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 62] }, s: { a: 0, k: [14, 24] }, r: { a: 0, k: 7 } },
            linear3DFill("Tassel Gold", [-7, 50], [7, 74], [
              [0, 1, 0.94, 0.66],
              [0.5, 0.88, 0.68, 0.24],
              [1, 0.54, 0.36, 0.08],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(3, 176, 86),
  ],
};

// 14. 3D Cinema Media Broadcast Prism (Photo/Video Showcase & Live Broadcast)
const mediaReel3D = {
  v: "5.9.0",
  fr: 60,
  ip: 0,
  op: 180,
  w: 200,
  h: 200,
  nm: "3D Media Broadcast",
  ddd: 0,
  assets: [],
  layers: [
    // Breathing Play Prism Triangle
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Play Prism",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 7),
        s: {
          a: 1,
          k: [
            { t: 0, s: [94, 94, 100], ...ease },
            { t: 90, s: [110, 110, 100], ...ease },
            { t: 180, s: [94, 94, 100] },
          ],
        },
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            {
              ty: "sh",
              d: 1,
              ks: {
                a: 0,
                k: {
                  c: true,
                  v: [[-12, -22], [24, 0], [-12, 22]],
                  i: [[0, 0], [0, 0], [0, 0]],
                  o: [[0, 0], [0, 0], [0, 0]],
                },
              },
            },
            radial3DFill("Play Gold", [-8, -14], [24, 18], [
              [0, 1, 0.96, 0.78],
              [0.5, 0.94, 0.74, 0.28],
              [1, 0.62, 0.42, 0.1],
            ]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    // 3D Rounded Cinema Frame & Live Broadcast Dot
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "Media Chassis",
      sr: 1,
      ks: makeTransform({
        p: floatPosition(96, 7),
        r: gentleTilt(3),
      }),
      ao: 0,
      shapes: [
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [-3, 3] }, s: { a: 0, k: [132, 96] }, r: { a: 0, k: 22 } },
            linear3DFill("Cinema Rim", [-66, -48], [66, 48], [
              [0, 0.98, 0.84, 0.46],
              [0.5, 0.76, 0.56, 0.18],
              [1, 0.44, 0.3, 0.08],
            ]),
            groupTransform(),
          ],
        },
        {
          ty: "gr",
          it: [
            { ty: "rc", d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [122, 86] }, r: { a: 0, k: 18 } },
            radial3DFill("Cinema Glass", [-30, -24], [64, 48], [
              [0, 0.14, 0.52, 0.38],
              [0.55, 0.05, 0.26, 0.2],
              [1, 0.02, 0.12, 0.1],
            ]),
            groupTransform(),
          ],
        },
        {
          ty: "gr",
          it: [
            { ty: "el", p: { a: 0, k: [42, -26] }, s: { a: 0, k: [12, 12] } },
            solidFill([0.22, 0.94, 0.64]),
            groupTransform(),
          ],
        },
      ],
      ip: 0,
      op: 180,
      st: 0,
      bm: 0,
    },
    shadowLayer(3, 174, 106),
  ],
};

export const LOTTIE_3D_ICONS: Record<Lottie3DIconName, Record<string, unknown>> = {
  crescent: crescent3D,
  mosque: mosque3D,
  clock: clock3D,
  display: display3D,
  security: security3D,
  lantern: lantern3D,
  sun: sun3D,
  "weather-cloud": weatherCloud3D,
  "weather-rain": weatherRain3D,
  compass: compass3D,
  adhan: adhan3D,
  "silence-phone": silencePhone3D,
  tasbih: tasbih3D,
  "media-reel": mediaReel3D,
};

/**
 * Maps WMO Open-Meteo weather codes & day/night telemetry to a 3D animated Lottie weather icon.
 */
export function getWeatherLottieIcon(code: number | null, isDay?: boolean): Lottie3DIconName {
  if (code === null) return isDay === false ? "crescent" : "sun";
  if (code === 0) return isDay === false ? "crescent" : "sun";
  if (code <= 48) return "weather-cloud";
  return "weather-rain";
}
