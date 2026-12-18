export const select = (selector) => document.querySelector(selector);
export const selectAll = (selector) => Array.from(document.querySelectorAll(selector));
const icons = {
  alignment: "M4 4h16v16H4z M12 2v20 M7 15l2-2-2-2 M17 15l-2-2 2-2",
  draw: "M3 4h18v16H3z M6 8h12v8H6z M9 6v12M15 6v12 M6 12h12",
  photos: "M3 6h15v15H3z M6 3h15v15 M3 17l5-5 4 4 2-2 4 4 M13 10a1 1 0 1 0 2 0a1 1 0 1 0-2 0",
  day: "M12 1v3M1 12h3M12 20v3M20 12h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2 M7 12a5 5 0 1 1 10 0a5 5 0 1 1-10 0",
  wide: "M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6",
  small: "M8 3v5H3M16 3v5h5M8 21v-5H3M16 21v-5h5",
  layers: "M12 3 1.5 8 12 13 22.5 8Z M2 12l10 5 10-5M2 16l10 5 10-5",
  pins: "M8 10a4 4 0 1 1 8 0a4 4 0 1 1-8 0 M5 18H3v3h18v-3h-2 M12 14v4",
  rotate: "M4.1 14a9 5.4 0 1 1 4.3 2.96M4.1 14V9.8M4.1 14h4.3M12 3v4m0 10v4",
  home: "M3 4v6h6M3.5 10A8.5 8.5 0 1 1 5 17",
  about: "M2 12a10 10 0 1 1 20 0a10 10 0 1 1-20 0M11.9 7.6h.2M11 11h1v5h1",
  v0: "M12 2 3 7v10l9 5 9-5V7L12 2 M3 7l9 5 9-5 M12 12v10",
  v1: "M2 8.5Q6 8 8 4h8q2 4 6 4.5V10H2z M6 10v8m12-8v8M9 18v-5h6v5M3 18h18M2 21h20",
  v2: "M2 10q5-1 10-7 5 6 10 7M5 10v9h14v-9M3 19h18M8 12v5M12 12v5M16 12v5",
  v3: "M2 17q6-3 7-10h6q1 7 7 10H2ZM9 7 7 4M15 7l2-3 M11 9l-2 8m4-8 2 8 M3 20h18",
  v4: "M1 4h22M3 4v3q0 3 4 3h10q4 0 4-3V4 M7 4v4m10-4v4M5 10q0 5 5 5h4q5 0 5-5M9 15v6m6-6v6 M12 4v8",
  v5: "M2 12l10-9 10 9M5 10v11m14-11v11M5 12h14M8 9h8M9 12v9m6-9v9 M2 21h20",
  plus: "M4 12h16M12 4v16",
  minus: "M4 12h16",
};
export const icon = (i) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[i]}"/></svg>`;
const toolButton = (i, e) =>
  `<button id="${i}" aria-label="${e}" title="${e}">${icon(i)}<span>${e}</span></button>`;

export function initToolbar() {
  select("#tools").innerHTML =
    toolButton("alignment", "实景叠合") +
    toolButton("draw", "图纸对照") +
    toolButton("photos", "图册") +
    toolButton("day", "日照") +
    `<i class="sep"></i><button id="wide" aria-label="全屏" title="全屏">${icon("wide")}</button>`;
  select("#stack").innerHTML = ["layers", "pins", "rotate", "home"]
    .map(
      (i, e) =>
        `<button id="${i}" aria-label="${["构件分层", "构件标注", "自动旋转", "恢复全景"][e]}">${icon(i)}</button>`,
    )
    .join("");
  select("#about").innerHTML = icon("about") + "<span>图录说明</span>";
  select("nav").innerHTML = ["全景", "正面", "山面", "屋顶", "斗栱", "殿内"]
    .map((i, e) => `<button data-view="${e}" class="${e ? "" : "on"}">${icon("v" + e)}${i}</button>`)
    .join("");
  if (matchMedia("(pointer:coarse)").matches) {
    select("#help").innerHTML = "单指旋转<i></i>双指缩放与平移";
  }
}

export function drawBackground() {
  const width = innerWidth;
  const height = innerHeight;
  const land = select("#land");
  const context = land.getContext("2d");
  land.width = width * 2;
  land.height = height * 2;
  context.scale(2, 2);
  let seed = 2464;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const noise = Array.from(
    {
      length: 8192,
    },
    random,
  );
  function o(f) {
    const p = Math.floor(f);
    const g = f - p;
    return noise[p % 8192] * (1 - g) + noise[(p + 1) % 8192] * g;
  }
  const c = context.createRadialGradient(
    width * 0.54,
    height * 0.29,
    0,
    width * 0.54,
    height * 0.32,
    width * 0.8,
  );
  c.addColorStop(0, "#fffdf4");
  c.addColorStop(0.56, "#f5f3e866");
  c.addColorStop(1, "#dcddd200");
  context.fillStyle = c;
  context.fillRect(0, 0, width, height);
  for (let f = 0; f < 5; f++) {
    const p = 0.34 + f * 0.062;
    const g = 0.66 + f * 0.024;
    const b = context.createLinearGradient(0, height * p, 0, height * g);
    b.addColorStop(0, ["#919e9a", "#969e98", "#7e928b", "#889187", "#92896f"][f]);
    b.addColorStop(1, "#edefe200");
    context.globalAlpha = 0.28 + f * 0.019;
    context.fillStyle = b;
    context.beginPath();
    context.moveTo(-2, height * g);
    for (let m = -2; m <= width + 2; m += 0.65) {
      const d = m / width;
      const w = 10 + 120 * f + 5.5 * d;
      const y =
        0.64 * o(w) +
        (o(w * 2.9) - 0.4) * 0.37 +
        (o(w * 6.6) - 0.5) * 0.2 +
        (o(w * 19) - 0.5) * 0.1 +
        (o(w * 65) - 0.5) * 0.055 +
        (o(w * 149) - 0.5) * 0.035;
      let x = height * (p + 0.09 + (0.19 - 0.04 * f) * Math.sin(d * Math.PI) - 0.22 * y) + random() * 1.9;
      if (width < 620) {
        x = height * 0.48 + (x - height * 0.55) * 0.61;
      }
      context.lineTo(m, x);
    }
    context.lineTo(width + 2, height * g);
    context.closePath();
    context.fill();
  }
  context.globalAlpha = 0.42;
  context.strokeStyle = "#72796c";
  context.lineWidth = 1.2;
  if (width > 720)
    for (let [f, p, g] of [
      [0.804, 0.22, 6.4],
      [0.826, 0.2, 5],
      [0.852, 0.209, 4],
      [0.863, 0.186, 3.1],
    ]) {
      const b = f * width;
      const m = p * height;
      context.beginPath();
      context.moveTo(b - g, m - 0.23 * g);
      context.quadraticCurveTo(b - 0.26 * g, m - 0.26 * g, b, m + 0.32 * g);
      context.quadraticCurveTo(b + 0.26 * g, m - 0.45 * g, b + g, m - 0.64 * g);
      context.stroke();
    }
  const paper = select("#paper");
  const paperContext = paper.getContext("2d");
  paper.width = width;
  paper.height = height;
  const pixels = paperContext.createImageData(width, height);
  for (let f = 0; f < pixels.data.length; f += 4) {
    const p = random() * 217 + 20;
    pixels.data[f] = pixels.data[f + 1] = pixels.data[f + 2] = p;
    pixels.data[f + 3] = 205;
  }
  paperContext.putImageData(pixels, 0, 0);
}
