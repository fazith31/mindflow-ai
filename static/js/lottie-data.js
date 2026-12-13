/**
 * Lightweight inline Lottie vector animation data for MindFlow AI
 * so Lottie animations render reliably even in offline environments.
 */
window.MINDFLOW_LOTTIE_ORBIT = {
  v: "5.7.4",
  fr: 30,
  ip: 0,
  op: 90,
  w: 120,
  h: 120,
  nm: "MindFlow Neural Pulse",
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "Outer Ring",
      sr: 1,
      ks: {
        o: { a: 0, k: 85 },
        r: { a: 1, k: [{ t: 0, s: [0] }, { t: 90, s: [360] }] },
        p: { a: 0, k: [60, 60, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] }
      },
      shapes: [
        {
          ty: "el",
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [88, 88] }
        },
        {
          ty: "st",
          c: { a: 0, k: [0.133, 0.827, 0.933, 1] },
          o: { a: 0, k: 85 },
          w: { a: 0, k: 3 },
          d: [{ n: "d", nm: "dash", v: { a: 0, k: 18 } }, { n: "g", nm: "gap", v: { a: 0, k: 12 } }]
        }
      ],
      ip: 0,
      op: 90,
      st: 0
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "Core Pulse",
      sr: 1,
      ks: {
        o: { a: 1, k: [{ t: 0, s: [60] }, { t: 45, s: [100] }, { t: 90, s: [60] }] },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [60, 60, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 1, k: [{ t: 0, s: [85, 85, 100] }, { t: 45, s: [110, 110, 100] }, { t: 90, s: [85, 85, 100] }] }
      },
      shapes: [
        {
          ty: "el",
          p: { a: 0, k: [0, 0] },
          s: { a: 0, k: [34, 34] }
        },
        {
          ty: "fl",
          c: { a: 0, k: [0.659, 0.333, 0.969, 1] },
          o: { a: 0, k: 90 }
        }
      ],
      ip: 0,
      op: 90,
      st: 0
    }
  ]
};
