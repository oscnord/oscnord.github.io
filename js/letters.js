const RED = "#ff2e00";
const YELLOW = "#ffd319";
const BLUE = "#0014f6";
const PINK = "#ff9bdc";
const INK = "#0a0538";
const GREEN = "#00c26e";

// Each letter keeps its ground, so that neighbors never melt together. A tap picks its next color.
const letter = (char, ground, ...colors) => ({ char, ground, colors, color: 0, size: 1, speed: 0, tapped: -Infinity });
const letters = [
  letter("O", PINK, RED, BLUE),
  letter("S", BLUE, YELLOW, PINK),
  letter("C", YELLOW, RED, BLUE, INK),
  letter("A", INK, GREEN, PINK, YELLOW),
  letter("R", RED, YELLOW, INK),
  letter("N", YELLOW, INK, RED, BLUE),
  letter("O", PINK, BLUE, RED),
  letter("R", GREEN, INK, BLUE),
  letter("D", BLUE, PINK, YELLOW),
];
const row = (from, to) => ({ letters: letters.slice(from, to), size: 1, speed: 0 });
const TWO_ROWS = [row(0, 5), row(5, 9)];
const THREE_ROWS = [row(0, 2), row(2, 5), row(5, 9)];

// The smallest part of an even share that a letter or a row can shrink to
const LEAST = { wide: { letter: 0.56, row: 0.66 }, tall: { letter: 0.74, row: 0.8 } };

// Thickness of the lines, as parts of the width and the height. S and R stack three lines, so theirs are thinner.
const WEIGHTS = {
  O: [0.25, 0.24],
  S: [0.32, 0.215],
  C: [0.34, 0.24],
  A: [0.32, 0.23],
  R: [0.31, 0.215],
  N: [0.28, 0.24],
  D: [0.32, 0.24],
};

const canvas = document.querySelector("canvas");
const c = canvas.getContext("2d");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const pointer = { x: 0.5, y: 0.5, used: false };
const gaze = { x: 0.5, y: 0.5 };
let width, height, rows;
let now = 0;
let nextBlink = 2500;
let nextGlance = 1200;
let press = null;

// Letters are lines of one thickness (t) in a box (w × h) of any shape, so they stretch without distorting.
// i is half the thickness: how far inside the edge the middle of a line runs.

const DRAW = {
  O(w, h, t, i, { tapped }) {
    c.beginPath();
    c.roundRect(i, i, w - t, h - t, Math.min(w, h) / 2 - i);
    c.stroke();
    drawEye(w / 2, h / 2, w - 2 * t, h - 2 * t, openness(tapped));
  },
  S(w, h, t, i) {
    const middle = h / 2;
    const r = Math.min(w / 2 - i, (middle - i) / 2);
    c.beginPath();
    c.moveTo(w, i);
    c.arcTo(i, i, i, middle, r);
    c.arcTo(i, middle, w - i, middle, r);
    c.arcTo(w - i, middle, w - i, h - i, r);
    c.arcTo(w - i, h - i, 0, h - i, r);
    c.lineTo(0, h - i);
    c.stroke();
  },
  C(w, h, t, i) {
    const r = Math.min(w, h) / 2 - i;
    c.beginPath();
    c.moveTo(w, i);
    c.arcTo(i, i, i, h, r);
    c.arcTo(i, h - i, w, h - i, r);
    c.lineTo(w, h - i);
    c.stroke();
  },
  A(w, h, t, i) {
    const r = Math.min(w, h) / 2 - i;
    c.beginPath();
    c.moveTo(i, h);
    c.arcTo(i, i, w, i, r);
    c.arcTo(w - i, i, w - i, h, r);
    c.lineTo(w - i, h);
    c.moveTo(i, h * 0.64);
    c.lineTo(w - i, h * 0.64);
    c.stroke();
  },
  R(w, h, t, i) {
    const waist = h * 0.54;
    const r = Math.min(w / 2 - i, (waist - i) / 2);
    const leg = Math.max(t, w * 0.42, w - 1.4 * t - (h - waist));
    const foot = across(t, w - leg - t, h - waist);
    c.beginPath();
    c.moveTo(i, h);
    c.lineTo(i, i);
    c.arcTo(w - i, i, w - i, waist, r);
    c.arcTo(w - i, waist, i, waist, r);
    c.lineTo(i, waist);
    c.stroke();
    fillShape([leg - t * 0.15, waist], [leg - t * 0.15 + foot, waist], [w, h], [w - foot, h]);
  },
  N(w, h, t) {
    const slant = across(t, w - t, h);
    c.fillRect(0, 0, t, h);
    c.fillRect(w - t, 0, t, h);
    fillShape([0, 0], [slant, 0], [w, h], [w - slant, h]);
  },
  D(w, h, t, i) {
    const r = Math.min(w - i - t, h / 2 - i);
    c.beginPath();
    c.moveTo(i, i);
    c.arcTo(w - i, i, w - i, h / 2, r);
    c.arcTo(w - i, h - i, i, h - i, r);
    c.lineTo(i, h - i);
    c.closePath();
    c.stroke();
  },
};

// How wide a diagonal line of thickness t is when measured straight across
const across = (t, dx, dy) => (t * Math.hypot(dx, dy)) / dy;

function fillShape(...corners) {
  c.beginPath();
  corners.forEach((corner) => c.lineTo(...corner));
  c.fill();
}

// Fills the hole of an O. In a tall O the eye stays an eye, and the rest of the hole is eyelid.
function drawEye(x, y, w, holeHeight, open) {
  const h = Math.min(holeHeight, w * 4.5);
  const visible = Math.max(h * open, 3);
  c.fillRect(x - w / 2 - 1, y - holeHeight / 2 - 1, w + 2, holeHeight + 2);
  c.save();
  c.fillStyle = "#fff";
  c.beginPath();
  c.roundRect(x - w / 2, y - visible / 2, w, visible, Math.min(w, visible) / 2);
  c.fill();
  c.clip();
  drawPupil(x, y, w, h);
  c.restore();
}

// A cat's pupil in a tall eye, a goat's in a wide one
function drawPupil(x, y, w, h) {
  const short = Math.min(w, h) * 0.34;
  const long = short * Math.sqrt(Math.max(w, h) / Math.min(w, h));
  const [rx, ry] = w > h ? [long, short] : [short, long];
  const gap = short * 0.18;
  const { e, f } = c.getTransform();
  const dx = gaze.x * width - e / devicePixelRatio - x;
  const dy = gaze.y * height - f / devicePixelRatio - y;
  const far = Math.max(Math.hypot(dx, dy), 140);
  c.fillStyle = INK;
  c.beginPath();
  c.ellipse(x + (dx / far) * (w / 2 - rx - gap), y + (dy / far) * (h / 2 - ry - gap), rx, ry, 0, 0, 2 * Math.PI);
  c.fill();
}

// 1 is open, 0 is closed
function openness(tapped) {
  if (calm.matches) return 1;
  const blink = Math.abs(now - nextBlink - 90) / 90;
  const wink = Math.abs(now - tapped - 160) / 160;
  return Math.min(1, blink, wink);
}

// Splits a length by the sizes of the items, and gives each at least its smallest part
function split(items, length, least) {
  const smallest = (least * length) / items.length;
  const total = items.reduce((sum, { size }) => sum + size, 0);
  return items.map(({ size }) => smallest + ((length - smallest * items.length) * size) / total);
}

function boxes() {
  const least = height > width ? LEAST.tall : LEAST.wide;
  const heights = split(rows, height, least.row);
  let y = 0;
  return rows.flatMap((row, r) => {
    let x = 0;
    const line = split(row.letters, width, least.letter).map((w, i) => {
      const box = { letter: row.letters[i], x, y, w, h: heights[r] };
      x += w;
      return box;
    });
    y += heights[r];
    return line;
  });
}

function paint() {
  const margin = Math.min(width, height) * 0.018;
  for (const { letter, x, y, w, h } of boxes()) {
    c.fillStyle = letter.ground;
    c.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w) + 1, Math.ceil(h) + 1);
    const inset = Math.min(margin, w * 0.09);
    const [iw, ih] = [w - 2 * inset, h - 2 * inset];
    const [ofWidth, ofHeight] = WEIGHTS[letter.char];
    const t = Math.min(iw * ofWidth, ih * ofHeight);
    c.save();
    c.translate(x + inset, y + inset);
    c.fillStyle = c.strokeStyle = letter.colors[letter.color];
    c.lineWidth = t;
    DRAW[letter.char](iw, ih, t, t / 2, letter);
    c.restore();
  }
}

// 1 when the pointer is on the middle of an item, less the further away it is
const closeness = (at, index, count) => Math.exp(-((((at - (index + 0.5) / count) * count) / 0.8) ** 2));

function spring(item, target, dt) {
  if (calm.matches) return Object.assign(item, { size: target, speed: 0 });
  item.speed += ((target - item.size) * 150 - item.speed * 12) * dt;
  item.size = Math.max(0.05, item.size + item.speed * dt);
}

// Everything is even until someone has pointed at something
function stretch(dt) {
  rows.forEach((row, r) => {
    const near = closeness(pointer.y, r, rows.length);
    spring(row, pointer.used ? 0.4 + 1.6 * near : 1, dt);
    row.letters.forEach((letter, i) => {
      const nearLetter = near * closeness(pointer.x, i, row.letters.length);
      spring(letter, pointer.used ? 0.35 + 2.8 * nearLetter : 1, dt);
    });
  });
}

// The eyes follow the pointer. Before there is one, they look around.
function look(dt) {
  if (!pointer.used && !calm.matches && now > nextGlance) {
    nextGlance = now + 900 + Math.random() * 1600;
    Object.assign(pointer, { x: Math.random(), y: Math.random() });
  }
  const pace = calm.matches ? 1 : Math.min(1, dt * 18);
  gaze.x += (pointer.x - gaze.x) * pace;
  gaze.y += (pointer.y - gaze.y) * pace;
  if (now > nextBlink + 180) nextBlink = now + 1800 + Math.random() * 4200;
}

function frame(time) {
  const dt = Math.min(time - now, 32) / 1000;
  now = time;
  look(dt);
  // Two short steps keep the springs steady
  stretch(dt / 2);
  stretch(dt / 2);
  paint();
  requestAnimationFrame(frame);
}

function resize() {
  // Not the canvas: Safari can run this before the styles have loaded
  width = document.documentElement.clientWidth;
  height = document.documentElement.clientHeight;
  rows = height > width * 1.25 ? THREE_ROWS : TWO_ROWS;
  canvas.width = width * devicePixelRatio;
  canvas.height = height * devicePixelRatio;
  c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}

function follow({ clientX, clientY }) {
  Object.assign(pointer, { x: clientX / width, y: clientY / height, used: true });
  if (press) press.moved = Math.max(press.moved, Math.hypot(clientX - press.x, clientY - press.y));
}

function tap(letter) {
  letter.color = (letter.color + 1) % letter.colors.length;
  letter.tapped = now;
  letter.speed += 16;
}

addEventListener("resize", resize);
addEventListener("pointermove", (event) => event.isPrimary && follow(event));
addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button) return;
  press = { x: event.clientX, y: event.clientY, moved: 0 };
  follow(event);
});
addEventListener("pointerup", ({ isPrimary, clientX, clientY }) => {
  if (!isPrimary) return;
  const isTap = press && press.moved < 8;
  press = null;
  if (!isTap) return;
  const box = boxes().find(({ x, y, w, h }) => clientX >= x && clientX < x + w && clientY >= y && clientY < y + h);
  if (box) tap(box.letter);
});
addEventListener("pointercancel", () => (press = null));
addEventListener("keydown", ({ key, repeat, metaKey, ctrlKey, altKey }) => {
  if (repeat || metaKey || ctrlKey || altKey) return;
  letters.filter(({ char }) => char === key.toUpperCase()).forEach(tap);
});

resize();
document.body.classList.add("drawn");
requestAnimationFrame(frame);
