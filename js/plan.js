// 1986 年设计图与 1980 年实测柱心，坐标按同一比例投影。

export function drawPlan() {
  const paper = "#faf8f1";
  const ink = "#363732";
  const accent = "#9e3929";
  const muted = "#66675e";
  const guide = "#9f9d8f";
  const toX = (D) => 419 + 26 * D;
  const toY = (D) => 395 - 26 * D;
  const planX = [-7.92, -3.26, 3.26, 7.92];
  const planY = [7.35, 3.5, 0, -3.5, -7.35];
  const modelX = [-7.935, -3.255, 3.255, 7.935];
  const modelY = [7.34, 3.5, 0, -3.5, -7.34];
  const path = (D, X = 1.5, k = ink, Z = "") =>
    `<path d="${D}" stroke="${k}" fill="none" stroke-width="${X}" ${Z}/>`;
  const rect = (D, X, k, Z, ee = paper, ae = ink, me = 1.5) =>
    `<rect x="${D}" y="${X}" width="${k}" height="${Z}" fill="${ee}" stroke="${ae}" stroke-width="${me}"/>`;
  const circle = (D, X, k, Z = paper, ee = ink, ae = 1.5) =>
    `<circle cx="${D}" cy="${X}" r="${k}" fill="${Z}" stroke="${ee}" stroke-width="${ae}"/>`;
  const text = (D, X, k, Z = 19, ee = ink, ae = "") =>
    `<text x="${D}" y="${X}" fill="${ee}" stroke="none" font-size="${Z}" text-anchor="middle" dominant-baseline="central" ${ae}>${k}</text>`;
  const dimension = (D, X, k, Z, ee = false) => {
    const ae = D[0];
    const me = D.at(-1);
    let Ae = path(`M${ae - 6} ${X}H${me + 6}`, 1.3, muted);
    if (ee) {
      Ae += `<path fill="${ink}" d="M${ae} ${X}l13 -3v6Z M${me} ${X}l-13 -3v6Z"/>`;
    }
    for (let [We, De] of D.entries()) {
      Ae += path(`M${De} ${X - 8}V${k}`, 0.95, guide);
      Ae += path(`M${De - 4} ${X + 4}l8 -8`, 2.2);
      if (We) {
        Ae += text((D[We - 1] + De) / 2, X - 16, Z[We - 1], ee ? 22 : 19, ink, ee ? 'font-weight="600"' : "");
      }
    }
    return Ae;
  };
  const y = 11.42;
  const x = 10.85;
  const E = 3.475;
  const R = 12.95;
  let svg = rect(0, 0, 780, 823, paper, "none");
  const U = toX(-y);
  const S = toY(x);
  const M = toY(-x);
  const I = toY(-R);
  svg += rect(toX(-y - 0.8), toY(x + 0.8), 26 * (y * 2 + 1.6), 26 * (x * 2 + 1.6), "#f0eee5", "#a5a294", 1.1);
  svg += rect(U, S, 52 * y, 52 * x, "#e8e5d9", ink, 2.4);
  svg += rect(U + 11, S + 11, 52 * y - 22, 52 * x - 22, paper, muted, 1.15);
  svg += rect(toX(-E), M, 52 * E, 26 * 2.1, paper, ink, 2.1);
  for (let D = 1; D <= 5; D++) svg += path(`M${toX(-3)} ${M + (2.1 * 26 * D) / 6}H${toX(3)}`, 1.3, muted);
  for (let D of [-E, 3]) svg += rect(toX(D), M, 0.475 * 26, 2.1 * 26, "#e8e5d9", ink, 1.7);
  svg += dimension([U, toX(y)], 36, toY(x + 0.88), ["2284"], true);
  svg += dimension(planX.map(toX), 80, toY(7.9), ["466", "652", "466"]);
  svg += text((U + toX(planX[0])) / 2, 64, "350") + text((toX(planX[3]) + toX(y)) / 2, 64, "350");
  svg += path(`M${U} 80H${toX(planX[0])} M${toX(planX[3])} 80H${toX(y)}`, 1.3, muted);
  for (let D of [U, toX(y)]) svg += path(`M${D - 4} 84l8 -8`, 2.2) + path(`M${D} 85V${S}`, 0.9, guide);
  svg +=
    '<g transform="rotate(-90)">' +
    dimension([-M, -S], 36, U - 21, ["2170"], true) +
    dimension(
      planY
        .slice()
        .reverse()
        .map((D) => -toY(D)),
      78,
      toX(-8.5),
      ["385", "350", "350", "385"],
    );
  for (let D of [-M, -S]) svg += path(`M${D - 4} 82l8 -8`, 2.2) + path(`M${D} 71V${U}`, 0.9, guide);
  svg +=
    text(-(M + toY(-7.35)) / 2, 62, "350") +
    text(-(S + toY(7.35)) / 2, 62, "350") +
    path(`M${-M} 78H${-toY(-7.35)} M${-toY(7.35)} 78H${-S}`, 1.3, muted) +
    "</g>";
  svg += dimension([toX(-E), toX(E)], I + 38, I, ["695"]);
  svg += rect(toX(planX[0]), toY(planY[0]), 26 * 15.84, 26 * 10.85, "#f4f1e7", "none");
  for (let D of planX)
    svg += path(`M${toX(D)} ${toY(7.9)}V${toY(-8.34)}`, 1, guide, 'stroke-dasharray="12 4 2 4"');
  for (let D of planY)
    svg += path(`M${toX(-8.5)} ${toY(D)}H${toX(8.8)}`, 1, guide, 'stroke-dasharray="12 4 2 4"');
  svg += path(`M419 ${toY(9.9)}V${I + 2}`, 1.05, "#b7b4a8", 'stroke-dasharray="16 5 2 5"');
  const B = (D, X, k, Z, ee) => {
    const ae = toX(D);
    const me = toY(X);
    const Ae = toX(k) - ae;
    const We = toY(Z) - me;
    let De = rect(ae - (Ae ? 0 : 3.3), me - (We ? 0 : 3.3), Ae || 6.6, We || 6.6, "#d8d5c7", ink, 1.65);
    for (let q = 1; q < ee; q++)
      De += rect(ae + (Ae * q) / ee - 3.1, me + (We * q) / ee - 3.1, 6.2, 6.2, muted, ink, 0.95);
    return De;
  };
  for (let D of [planX[0], planX[3]])
    for (let X = 0; X < 3; X++) svg += B(D, planY[X], D, planY[X + 1], X ? 4 : 3);
  const V = (D, X, k, Z) => {
    const ee = toX(D);
    const ae = toY(X);
    const me = (k * 26) / 2;
    let Ae = path(`M${ee - me} ${ae}h${2 * me}`, 1.4, muted);
    for (let We of [-1, 1]) {
      const De = ee + We * me;
      Ae += rect(De - 3.7, ae - 4.3, 7.4, 8.6, ink);
      Ae += path(`M${De} ${ae}v${Z * me}`, 2.6);
      Ae += path(
        `M${De} ${ae + Z * me} A${me} ${me} 0 0 ${Z * We > 0 ? 1 : 0} ${ee} ${ae}`,
        1.15,
        muted,
        'stroke-dasharray="4 3"',
      );
    }
    return Ae;
  };
  for (let D = 0; D < 3; D++) {
    const X = planX[D];
    const k = planX[D + 1];
    const Z = (X + k) / 2;
    const ee = D === 1 ? 3.1 : 3.64;
    svg += B(X, -3.5, Z - ee / 2, -3.5, 2) + B(Z + ee / 2, -3.5, k, -3.5, 2) + V(Z, -3.5, ee, -1);
    if (D !== 1) {
      svg += B(X, 7.35, k, 7.35, 4);
    }
  }
  svg += B(-3.26, 7.35, -1.91, 7.35, 2) + B(1.91, 7.35, 3.26, 7.35, 2) + V(0, 7.35, 3.82, 1);
  let overlay = "";
  for (let [D, X] of planX.entries())
    for (let [k, Z] of planY.entries()) {
      if (k === 2 && (D === 1 || D === 2)) continue;
      const ee = toX(X);
      const ae = toY(Z);
      const me = toX(modelX[D]);
      const Ae = toY(modelY[k]);
      svg +=
        circle(ee, ae, 11.35, paper, muted, 1.6) +
        circle(ee, ae, 8.2, paper, ink, 2.25) +
        path(`M${ee - 15} ${ae}h30M${ee} ${ae - 15}v30`, 1.05, muted);
      overlay += circle(me, Ae, 6.15, "none", accent, 1.8) + circle(me, Ae, 3.4, accent, "none");
    }
  const K = (D, X, k) =>
    text(
      toX(D),
      toY(X),
      k,
      20,
      ink,
      'letter-spacing="5" paint-order="stroke" style="stroke:#faf8f1;stroke-width:8;stroke-linejoin:round;"',
    );
  svg += K(0, 1.55, "殿身") + K(0, -5.42, "前廊");
  svg +=
    text(toX(-5.59), toY(-8.93), "次间", 18, muted) +
    text(419, toY(-8.93), "明间", 18, muted) +
    text(toX(5.59), toY(-8.93), "次间", 18, muted);
  svg += `<g transform="translate(675 150)">${text(0, 0, "北", 18)}${path("M0 13V55M-12 41H12M0 13L-8 40L0 34L8 40Z", 1.45)}<path fill="${ink}" d="M0 13L-8 40L0 34Z"/></g>`;
  svg += `<g id="planOverlay">${overlay}</g>`;
  svg += `<g transform="translate(126 737)">${rect(0, 0, 130, 7)}${rect(0, 0, 26, 7, ink)}${rect(52, 0, 26, 7, ink)}${rect(104, 0, 26, 7, ink)}${text(0, -16, 0, 16)}${text(130, -16, "5 m", 16)}</g>`;
  svg += text(658, 737, "标注单位  cm", 18, muted);
  svg +=
    circle(121, 800, 8, paper, ink, 2.3) +
    text(245, 799, "1986 年设计图柱位", 19, ink) +
    circle(436, 800, 6.15, "none", accent, 1.8) +
    circle(436, 800, 3.4, accent, "none") +
    text(579, 799, "模型柱心（1980 年实测）", 19, accent);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 780 823" width="100%" height="100%" role="img" aria-label="华林寺大殿柱网，1986 年平面设计图与模型柱心叠合" font-family="system-ui, sans-serif" style="font-variant-numeric:tabular-nums">${svg}</svg>`;
}
