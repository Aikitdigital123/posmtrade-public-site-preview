// The floor display and its assembly, as a function of time (seconds). Pure numbers, no DOM: the page renders it,
// the tests check it (collisions, hinges, floor, continuity).
//
// Construction (designer's model 2026-12-10, unchanged): back panel with two sides hinged on its vertical edges,
// three shelves hinged on the back with a lip on the free edge, a base hinged on the lowest shelf, a header (B).
// Owner 2026-12-10: the sides travel folded flat behind the back and the whole kit comes out of one shipping box.
//
// Order (every step waits for the one before; nothing fades – every part is carried):
//   1  the closed box, the lids open
//   2  part A is lifted out and stood up (held, as by the assembler); header B is laid on the floor in front;
//      the lids close and the empty box is slid away
//   3  the shelves rise to horizontal, top one first; each lip folds up
//   4  the sides swing out from behind the back to 90° (outer one first), the stand is set on the floor,
//      the base folds down under the lowest shelf
//   5  the header is lifted, turned upright, carried over the stand and lowered into its slot from above
//   6  the products go on, one shelf at a time, slid in from the front over the lip
//   7  the finished stand (the camera goes round it)
//
// Units: millimetres of the real stand, y up, the floor is y = 0, z towards the viewer.

import { e, ease, ID, lerp, mul, RAD, rx, ry, rz, seg, smoothTrack, tr } from "./kit.js";

export const D = { W: 442, ts: 24, Hs: 1300, Dp: 384.5, Hb: 1300, tb: 8, L: [310, 720, 1120], sd: 345, sT: 8, lip: 55, lt: 6 };
export const HEADER = { h: 370, bottom: 1190, t: 6 };
export const ZP = -D.Dp / 2 + D.tb; // front face of the back panel = plane of the hinges
export const BOX = { w: 640, l: 1520, h: 140, t: 5, z: -240, away: -3000 };
export const PRODUCT = { w: 118, d: 190, gap: 150, z: ZP + D.sd / 2 - 15, fromX: 1800 };
export const PRODUCT_H = [
  [250, 300, 270],
  [290, 240, 280],
  [150, 165, 140],
];
export const COLORS = [
  ["#ff7a59", "#ffc94d", "#3ddc97"],
  ["#7c6cff", "#ff7a59", "#ffc94d"],
  ["#3ddc97", "#ff5fa2", "#7c6cff"],
];

// ---------- the timeline (seconds) ----------
export const TL = {
  open: { 1: [1.0, 2.6], [-1]: [1.3, 2.9] }, // the two lids, one just after the other
  rise: [3.0, 4.8], // A comes up out of the box …
  stand: [3.9, 6.4], // … and stands up in one movement
  header: [6.0, 6.8, 7.6, 8.2, 8.6], // header out of the box: up, to the front, onto the floor
  slide: [7.9, 10.5], // the empty box goes at once (lids open: closing them would sweep through A)
  shelf: [
    [12.6, 13.8, 14.3], // shelf 0 (lowest): rise, lip
    [11.3, 12.5, 13.0],
    [10.0, 11.2, 11.7], // top shelf first: its hanging lip reaches down to the next shelf's hinge
  ],
  side: { [-1]: [14.4, 16.0], 1: [15.5, 17.1] }, // the outer (left, rear-most) side first
  down: [17.1, 18.3],
  base: [18.4, 19.6],
  install: [19.8, 20.8, 22.0, 23.0, 23.8], // header: raise, upright & up, over the slot, down into it
  products: 24.0, // they come in, one shelf after the other, from beside the picture
  end: 29.2,
};
export const DUR = TL.end;
// first second of each step (captions 1…7); step 7 = the finished stand
export const STEP_T = [0, 3.0, 10.0, 14.4, 19.8, 24.0, 29.0];
export const stepAt = (t) => STEP_T.findLastIndex((s) => t >= s - 1e-9);

const LOW = 115; // mm: the lowest shelf and its lip hang 98 mm below the stand
const LIFT = 520; // mm: A is held this high while it unfolds, so the hanging shelves never touch the floor
const SIDE_BEHIND = { 1: -(D.tb + D.ts + 1), [-1]: -(D.tb + 2 * D.ts + 2) }; // hinge offset when folded behind
export const ZR = ZP + SIDE_BEHIND[-1]; // rear-most plane of A in transport: the line A is stood up about
const A_IN_BOX = { y: 60, z: 380 };

const at = (t, [a, b]) => e(t, a, b);
// held high over the box; once the box is gone, lowered to just clear the floor with the hanging shelves
export const liftAt = (t) => (LIFT - (LIFT - LOW) * e(t, 9.8, 10.8)) * (1 - at(t, TL.down));
export const boxDx = (t) => BOX.away * at(t, TL.slide);

// A list of moves applied one after the other: {rx|ry|rz: angle} turns about the origin, {t: [x,y,z]} moves.
export function ops(list) {
  let m = ID;
  for (const o of list) {
    if (o.rz) m = mul(rz(o.rz), m);
    if (o.rx) m = mul(rx(o.rx), m);
    if (o.ry) m = mul(ry(o.ry), m);
    if (o.t) m = mul(tr(...o.t), m);
  }
  return m;
}

// Part A out of the box: lifted, then stood up about its rear-most line and held at LIFT until it is set down.
function transport(t) {
  const rise = at(t, TL.rise);
  const stand = at(t, TL.stand);
  const y = lerp(A_IN_BOX.y + 300 * rise, liftAt(t), stand);
  const z = lerp(A_IN_BOX.z, ZR, stand);
  return [{ t: [0, 0, -ZR] }, { rx: -(1 - stand) * 90 * RAD }, { t: [0, y, z] }];
}
const onA = (t, list) => [...list, ...transport(t)];
const shelfPose = (i) => (t) =>
  onA(t, [{ rx: -at(t, TL.shelf[i]) * 90 * RAD }, { t: [0, D.L[i] - D.sT, ZP] }]);

// ---------- the blank ----------
// One face of a slab: size w×h (mm), where it sits on the slab (matrix), its print.
// Faces: f front (+z), b back (-z), r/l right/left (±x), t/u top/bottom (±y).
// `flipBack` turns the back face about x instead of y, so its print is upright once the part is folded over.
function slab(w, h, d, [cx, cy, cz], cls, html = {}, flipBack = false) {
  const faces = [
    ["f", w, h, tr(cx, cy, cz + d / 2)],
    ["b", w, h, mul(tr(cx, cy, cz - d / 2), flipBack ? rx(Math.PI) : ry(Math.PI))],
    ["r", d, h, mul(tr(cx + w / 2, cy, cz), ry(Math.PI / 2))],
    ["l", d, h, mul(tr(cx - w / 2, cy, cz), ry(-Math.PI / 2))],
    ["t", w, d, mul(tr(cx, cy + h / 2, cz), rx(-Math.PI / 2))],
    ["u", w, d, mul(tr(cx, cy - h / 2, cz), rx(Math.PI / 2))],
  ].map(([k, fw, fh, m]) => ({ cls: cls[k] ?? cls.edge ?? "p-cut", w: fw, h: fh, m, html: html[k] ?? "" }));
  faces.box = { c: [cx, cy, cz], h: [w / 2, h / 2, d / 2] }; // the solid, for the collision checks
  return faces;
}

export function buildModel() {
  const parts = [];
  const add = (name, faces, pose, extra = {}) => parts.push({ name, faces, box: faces.box, pose, ...extra });

  // ----- the shipping box: bottom, four walls, two lids opening outwards; slid away when empty -----
  const B = BOX;
  const away = (t) => boxDx(t) < BOX.away + 300; // far out of the picture: not drawn
  const box = (name, faces, pose = () => []) =>
    add(name, faces, (t) => [...pose(t), { t: [boxDx(t), 0, 0] }], { group: "box", away });
  box("box-bottom", slab(B.w - 2 * B.t, B.t, B.l - 2 * B.t, [0, B.t / 2, B.z], { t: "p-carton-in", edge: "p-carton" }));
  for (const s of [1, -1]) {
    box(
      s > 0 ? "box-wall-right" : "box-wall-left",
      slab(B.t, B.h, B.l, [(s * (B.w - B.t)) / 2, B.h / 2, B.z], {
        [s > 0 ? "r" : "l"]: "p-carton",
        [s > 0 ? "l" : "r"]: "p-carton-in",
        edge: "p-carton-cut",
      }),
    );
    box(
      s > 0 ? "box-wall-front" : "box-wall-back",
      slab(
        B.w - 2 * B.t,
        B.h,
        B.t,
        [0, B.h / 2, B.z + (s * (B.l - B.t)) / 2],
        { [s > 0 ? "f" : "b"]: "p-carton", [s > 0 ? "b" : "f"]: "p-carton-in", edge: "p-carton-cut" },
        { [s > 0 ? "f" : "b"]: "<i></i>" },
      ),
    );
    // lid hinged on the top of a long wall; closed it covers half the box
    box(
      s > 0 ? "box-lid-right" : "box-lid-left",
      slab(
        B.w / 2,
        B.t,
        B.l,
        [(-s * B.w) / 4, B.t / 2, 0],
        { t: s > 0 ? "p-carton p-carton-lid" : "p-carton p-carton-lid p-carton-lid-l", u: "p-carton-in", edge: "p-carton-cut" },
        { t: "<i></i><b>POSM TRADE</b>" },
      ),
      (t) => [{ rz: -s * 125 * RAD * at(t, TL.open[s]) }, { t: [(s * B.w) / 2, B.h, B.z] }],
    );
  }

  // ----- part A -----
  add(
    "back",
    slab(D.W, D.Hb, D.tb, [0, D.Hb / 2, 0], { f: "p-back", b: "p-rear" }),
    (t) => onA(t, [{ t: [0, 0, -D.Dp / 2 + D.tb / 2] }]),
    { hinge: null },
  );

  // sides: folded flat behind the back (right one first, left one behind it); they swing out backwards, round
  // the outside and forward to 90° – 270° about the hinge at the back panel's edge
  for (const s of [1, -1]) {
    const outer = s > 0 ? "b" : "f";
    const inner = s > 0 ? "f" : "b";
    const faces = slab(
      D.Dp,
      D.Hs,
      D.ts,
      [D.Dp / 2, D.Hs / 2, s > 0 ? -D.ts / 2 : D.ts / 2],
      { [outer]: "p-side", [inner]: "p-side-in", r: "p-edge", edge: "p-cut" },
      { [outer]: "<i></i>" },
    );
    add(s > 0 ? "side-right" : "side-left", faces, (t) => {
      const u = at(t, TL.side[s]);
      const ang = s > 0 ? 180 - 270 * u : 270 * u;
      const dz = SIDE_BEHIND[s] * (1 - ease(seg(u, 0.25, 0.6)));
      return onA(t, [{ ry: ang * RAD }, { t: [(s * D.W) / 2, 0, ZP + dz] }]);
    });
  }

  // shelves: hang down in front of the back, rise to horizontal; the lip on the free edge folds up
  D.L.forEach((_, i) => {
    const pose = shelfPose(i);
    const [, up, lipUp] = TL.shelf[i]; // the lip starts up while its shelf still rises
    add(`shelf-${i}`, slab(D.W, D.sd, D.sT, [0, -D.sd / 2, D.sT / 2], { f: "p-shelf", b: "p-under" }), pose);
    add(
      `lip-${i}`,
      slab(D.W, D.lip, D.lt, [0, -D.lip / 2, D.lt / 2], { b: "p-strip", f: "p-lip-in" }, { b: "<i></i><b></b>" }, true),
      (t) => [{ rx: -e(t, up - 0.35, lipUp) * 90 * RAD }, { t: [0, -D.sd, 0] }, ...pose(t)],
    );
  });

  // base: hinged on the lowest shelf's front edge, folded up onto that shelf, folds down to the floor
  const baseH = D.L[0] - D.sT;
  add(
    "base",
    slab(D.W, baseH, 6, [0, baseH / 2, D.sT + 3], { b: "p-base", f: "p-under" }, { b: "<i></i><b></b>" }, true),
    (t) => [{ rx: -at(t, TL.base) * 90 * RAD }, { t: [0, -D.sd - 5, 0] }, ...shelfPose(0)(t)],
  );

  // header (B): printed front, plain back. Lies in the box under A; laid on the floor in front of the stand;
  // later lifted, turned upright, carried high over the stand and lowered into its slot in front of the back.
  const hy = HEADER.bottom + HEADER.h / 2;
  const hz = ZP + 3.5;
  const header = [
    { cls: "p-topper", w: D.W, h: HEADER.h, m: tr(0, 0, HEADER.t / 2), html: "<i></i><b>POSM TRADE</b><u></u>" },
    { cls: "p-topper-rear", w: D.W, h: HEADER.h, m: mul(tr(0, 0, -HEADER.t / 2), ry(Math.PI)), html: "" },
  ];
  header.box = { c: [0, 0, 0], h: [D.W / 2, HEADER.h / 2, HEADER.t / 2] };
  const ht = HEADER.t / 2;
  const [o0, o1, o2, o3, o4] = TL.header;
  const [i0, i1, i2, i3, i4] = TL.install;
  // smooth curves through the keys: the part slows down only where it is picked up and set down
  const out = smoothTrack([
    [o0, [0, 14 + ht, -620]],
    [o1, [0, 240, -450]], // just over the box walls, under A (held above)
    [o2, [150, 230, 720]], // out in front of the box
    [o3, [560, 120, 720]],
    [o4, [620, ht, 720]], // on the floor, front right of the stand
  ]);
  const fit = smoothTrack([
    [i0, [620, ht, 720]],
    [i1, [560, 520, 700]],
    [i2, [0, 1900, 600]], // upright, high over everything
    [i3, [0, hy + 420, hz]], // right over its slot
    [i4, [0, hy, hz]], // lowered into it
  ]);
  add("header", header, (t) => [{ rx: -(1 - e(t, i1 - 0.2, i2 + 0.2)) * 90 * RAD }, { t: t < i0 ? out(t) : fit(t) }]);

  // products: one shelf at a time (bottom first, each a little after the one before) – they come in from beside
  // the picture, swing round in front of their shelf, slide in over the lip and are set down
  D.L.forEach((L, i) => {
    const s = productStart(i);
    const dzFront = 520 - PRODUCT.z;
    const path = smoothTrack([
      [s, [PRODUCT.fromX, i < 2 ? 500 : 200, 700 - PRODUCT.z]], // the top row comes in lower, under the header
      [s + 1.5, [0, 70, dzFront]],
      [s + 2.05, [0, 70, 0]],
      [s + 2.45, [0, 0, 0]],
    ]);
    PRODUCT_H[i].forEach((h, j) => {
      const x = (j - 1) * PRODUCT.gap;
      const faces = slab(
        PRODUCT.w,
        h,
        PRODUCT.d,
        [x, L + h / 2, PRODUCT.z],
        { f: "p-box p-box-front", t: "p-box p-box-top", edge: "p-box" },
        { f: "<i></i><s></s>" },
      );
      const styled = faces.map((q) => ({ ...q, style: `background-color:${COLORS[i][j]}` }));
      styled.box = faces.box;
      add(`product-${i}-${j}`, styled, (t) => [{ t: path(t) }], {
        group: `row-${i}`,
        away: (t) => t < s, // waiting far beside the picture: not drawn
        offstage: (t) => t < s + 0.9, // still coming in: the camera does not frame it
      });
    });
  });
  // soft contact shadows on the floor (no solid): under the stand (lighter while it is held up) and under the box
  const floor = (name, w, d, y, pose, strength, extra = {}) =>
    add(name, [{ cls: "p-shadow", w, h: d, m: mul(tr(0, y, 0), rx(-Math.PI / 2)), html: "" }], pose, {
      decal: true,
      strength,
      ...extra,
    });
  floor("shadow-stand", 980, 820, 0.4, () => [], (t) => at(t, TL.stand) * (1 - (0.6 * liftAt(t)) / LIFT));
  floor("shadow-box", B.w + 160, B.l + 160, 3, (t) => [{ t: [boxDx(t), 0, B.z] }], () => 1, { away });
  return parts;
}

const productStart = (i) => TL.products + i * 1.1;

// Pose matrix of a part at time t (seconds, 0 = closed box … DUR = complete with products).
export const poseAt = (part, t) => ops(part.pose(t));

// World corners (mm) of every face at time t – used by the tests.
export function facesAt(t, parts = buildModel()) {
  const out = [];
  for (const part of parts) {
    const P = poseAt(part, t);
    for (const q of part.faces) {
      const M = mul(P, q.m);
      const corners = [
        [-q.w / 2, -q.h / 2, 0],
        [q.w / 2, -q.h / 2, 0],
        [q.w / 2, q.h / 2, 0],
        [-q.w / 2, q.h / 2, 0],
      ].map((c) => [
        M[0] * c[0] + M[4] * c[1] + M[12],
        M[1] * c[0] + M[5] * c[1] + M[13],
        M[2] * c[0] + M[6] * c[1] + M[14],
      ]);
      out.push({ part: part.name, cls: q.cls, corners, decal: !!part.decal, shown: !(part.away && part.away(t)) });
    }
  }
  return out;
}

// The solid of every part at time t: centre, three axes (unit), half sizes – for the collision checks.
export function solidsAt(t, parts = buildModel()) {
  return parts.filter((p) => !p.decal).map((part) => {
    const P = poseAt(part, t);
    const { c, h } = part.box;
    const center = [
      P[0] * c[0] + P[4] * c[1] + P[8] * c[2] + P[12],
      P[1] * c[0] + P[5] * c[1] + P[9] * c[2] + P[13],
      P[2] * c[0] + P[6] * c[1] + P[10] * c[2] + P[14],
    ];
    const axes = [0, 1, 2].map((k) => [P[k * 4], P[k * 4 + 1], P[k * 4 + 2]]);
    return { name: part.name, group: part.group, center, axes, half: h, shown: !(part.away && part.away(t)) };
  });
}

