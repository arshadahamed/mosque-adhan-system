import { GOLD, INK, Screen, UrgentBar, type MomentProps } from "./kiosk-notice";
import { u, ut } from "./kiosk-theme";

/** Said by the Prophet, peace be upon him: al-Bukhari 723, Muslim 433. */
const HADITH = "سَوُّوا صُفُوفَكُمْ، فَإِنَّ تَسْوِيَةَ الصُّفُوفِ مِنْ إِقَامَةِ الصَّلَاةِ";

const STEPS = ["Heels on the line", "Close the gaps", "Shoulder to shoulder"];

/**
 * How to straighten the rows, just before the prayer starts. The picture shows the carpet from
 * above: one worshipper steps up to the line, the gap closes and the shoulders meet, and each
 * instruction lights up as it happens. Only soles and shoulders are drawn, no person.
 */
export function RowsOverlay({ alert, simulated }: Pick<MomentProps, "alert" | "simulated">) {
  return (
    <Screen
      simulated={simulated && "Rows"}
      className="rows-scene"
      style={{ padding: `${u(1.6)} 0 0`, justifyContent: "space-between" }}
    >
      <header className="relative" style={{ padding: `0 ${u(2)}` }}>
        <h1 className="font-bold leading-none" style={{ fontSize: ut(6.6) }}>
          Straighten your rows
        </h1>
        <p lang="ar" dir="rtl" className="font-arabic text-balance font-bold" style={{ fontSize: u(4), lineHeight: 1.7, marginTop: u(0.6), color: GOLD }}>
          {HADITH}
        </p>
      </header>
      <Carpet />
      <ol className="rows-steps relative" style={{ fontSize: ut(3.1), color: INK }}>
        {STEPS.map((step, i) => (
          <li key={step} className="flex items-center font-semibold leading-tight" style={{ gap: u(1.1) }}>
            <span className={`rows-number rows-number-${i + 1}`}>{i + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      {alert && (
        <UrgentBar className="relative self-stretch" style={{ fontSize: ut(alert.length > 120 ? 2.3 : 3) }}>
          {alert}
        </UrgentBar>
      )}
    </Screen>
  );
}

// ── The carpet, seen from above. One place is 13.2 wide, the heels stand on y = 22. ──

const PLACE = 13.2;
const PLACES = [-3, -2, -1, 0, 1, 2, 3];
const LATE = -1;

function Carpet() {
  return (
    <svg className="rows-carpet relative" viewBox="-50 0 100 30" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect x="-90" width="180" height="30" className="rows-pile" />
      <path d="M-90 .5H90M-90 29.5H90" className="rows-border" />
      {[-5, -4, ...PLACES, 4, 5].map((n) => (
        <path
          key={n}
          transform={`translate(${n * PLACE})`}
          d="M-5.7 21.4V10C-5.7 7-2 6 0 3C2 6 5.7 7 5.7 10V21.4Z"
          className="rows-niche"
        />
      ))}
      <rect x="-90" y="21.4" width="180" height="1.5" className="rows-line" />
      <g className="rows-gap" transform={`translate(${PLACE / 2 + 2.75} 18.1)`}>
        <rect x="-2.75" y="-4.4" width="5.5" height="8.8" rx="1.4" />
        <path d="M-1.8-1.5L-.4 0L-1.8 1.5M1.8-1.5L.4 0L1.8 1.5" />
      </g>
      <g className="rows-people">
        {PLACES.map((n) => (
          <g key={n} transform={`translate(${n * PLACE} 22.4)`}>
            <g className={n === LATE ? "rows-late" : n > 0 ? "rows-apart" : undefined}>
              <Sole x={2.7} />
              <Sole x={-2.7} left />
              <ellipse cy="-4.3" rx={PLACE / 2 - 0.2} ry="3.3" className="rows-shoulders" />
            </g>
          </g>
        ))}
      </g>
    </svg>
  );
}

const TOES = [
  [-1.05, -7.85, 0.78],
  [0.12, -7.9, 0.5],
  [0.86, -7.52, 0.43],
  [1.42, -6.98, 0.38],
  [1.8, -6.35, 0.33],
];

const Sole = ({ x, left }: { x: number; left?: boolean }) => (
  <g transform={`translate(${x})${left ? " scale(-1 1)" : ""}`} className="rows-sole">
    <path d="M-1.25-1.3C-1.25.15 1.3.15 1.4-1.3C1.45-2.8 1.95-4 1.95-5.1C1.95-6.5.9-6.95-.2-6.95C-1.4-6.95-1.95-6.2-1.75-5C-1.55-3.8-1.25-2.8-1.25-1.3Z" />
    {TOES.map(([cx, cy, r]) => (
      <circle key={cx} cx={cx} cy={cy} r={r} />
    ))}
  </g>
);
