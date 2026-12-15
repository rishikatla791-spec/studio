/* fx/effects/drivable-world/physics.js: the tiny custom physics behind the drivable world. No library.
 * A top-down arcade car (throttle, brake, speed-scaled steering, lateral grip that lets go a little = drift) and a pile
 * of cubes (velocity, gravity, ground friction, box-box pushes, stacking, sleep). Pure data: no three.js in here. */

export const CUBE = 0.55;                  /* cube edge */
const G = 22;                              /* gravity */
const CAR_R = 1.15;                        /* car collision radius */
const CAR_TOP = 1.25;                      /* cubes above this height pass over the car */
const ACCEL = 15; const BRAKE = 26; const REVERSE = 9;
const MAX_SPEED = 13; const MAX_REVERSE = 6;
const DRAG = 0.9;                          /* rolling drag per second */
const GRIP = 7.5; const DRIFT_GRIP = 2.2;  /* lateral grip per second: normal, and with the handbrake */
const STEER_RATE = 2.5;                    /* rad/s at full lock and full speed */
const STEER_FULL_AT = 5;                   /* speed at which steering reaches full rate */
const PUSH = 0.85;                         /* how much of the car's velocity a cube takes */
const POP = 2.6;                           /* upward kick per unit of car speed share */
const GROUND_FRICTION = 4.2; const ANG_FRICTION = 2.6;
const SETTLE_RATE = 9;                     /* how fast a resting cube eases flat */
const SLEEP_V = 0.06; const SLEEP_TIME = 0.4;
const SLOW_V = 0.35; const SLOW_TIME = 1.5;
const RESTITUTION = 0.25;
const CONTACT_EPS = 0.01;
const STACK_DT = 1 / 120;
const HALF_PI = Math.PI / 2;

/* ------------------------------------------------------------------ the word as cubes: a 3 x 5 pixel font */
const FONT = {
  H: ['101', '101', '111', '101', '101'], E: ['111', '100', '110', '100', '111'], L: ['100', '100', '100', '100', '111'],
  O: ['111', '101', '101', '101', '111'], Y: ['101', '101', '010', '010', '010'], A: ['010', '101', '111', '101', '101'],
};

export function makeCubes(word, z) {
  const cubes = [];
  const width = word.length * 4 - 1;
  [...word].forEach((ch, li) => {
    (FONT[ch] || FONT.O).forEach((row, r) => [...row].forEach((bit, c) => {
      if (bit !== '1') return;
      const x = (li * 4 + c - (width - 1) / 2) * CUBE;
      const y = (4 - r) * CUBE + CUBE / 2;
      cubes.push({ home: [x, y, z], p: [x, y, z], v: [0, 0, 0], r: [0, 0, 0], w: [0, 0, 0], asleep: true, still: 0 });
    }));
  });
  return cubes;
}

export function resetCubes(cubes) {
  cubes.forEach((c) => { c.p = [...c.home]; c.v = [0, 0, 0]; c.r = [0, 0, 0]; c.w = [0, 0, 0]; c.asleep = true; c.still = 0; c.slow = 0; });
}

export function makeCar(x, z, heading) {
  return { x, z, vx: 0, vz: 0, heading, steer: 0, wheel: 0, roll: 0, pitch: 0, speed: 0 };
}

/* ------------------------------------------------------------------ the car */
export function stepCar(car, input, dt, colliders, limit) {
  const fx = Math.sin(car.heading); const fz = Math.cos(car.heading);
  const rx = Math.cos(car.heading); const rz = -Math.sin(car.heading);
  let vf = car.vx * fx + car.vz * fz; let vr = car.vx * rx + car.vz * rz;
  const t = input.throttle;
  if (t > 0) vf += ACCEL * t * dt;
  else if (t < 0) vf += (vf > 0.2 ? -BRAKE : -REVERSE) * -t * dt;
  vf -= vf * DRAG * dt;
  vf = Math.max(-MAX_REVERSE, Math.min(MAX_SPEED, vf));
  const before = vr;
  vr *= Math.exp(-(input.drift ? DRIFT_GRIP : GRIP) * dt);
  car.steer += (input.steer - car.steer) * Math.min(1, dt * 10);
  car.heading -= car.steer * STEER_RATE * Math.max(-1, Math.min(1, vf / STEER_FULL_AT)) * dt;
  car.vx = fx * vf + rx * vr; car.vz = fz * vf + rz * vr;
  car.x += car.vx * dt; car.z += car.vz * dt;
  car.wheel += (vf * dt) / 0.36;
  car.roll += ((before - vr) / Math.max(dt, 1e-3) * 0.006 + car.steer * vf * 0.004 - car.roll) * Math.min(1, dt * 8);
  car.pitch += (-t * 0.05 * (Math.abs(vf) > 0.3 ? 1 : 0) - car.pitch) * Math.min(1, dt * 6);
  collideCar(car, colliders, limit);
  car.speed = Math.hypot(car.vx, car.vz);
}

function collideCar(car, colliders, limit) {
  colliders.forEach((o) => {
    const dx = car.x - o.x; const dz = car.z - o.z; const d = Math.hypot(dx, dz); const min = CAR_R + o.r;
    if (d >= min || d === 0) return;
    const nx = dx / d; const nz = dz / d;
    car.x = o.x + nx * min; car.z = o.z + nz * min;
    const vn = car.vx * nx + car.vz * nz;
    if (vn < 0) { car.vx -= vn * nx * 1.35; car.vz -= vn * nz * 1.35; }
  });
  const d = Math.hypot(car.x, car.z);
  if (d > limit) {
    const nx = car.x / d; const nz = car.z / d; car.x = nx * limit; car.z = nz * limit;
    const vn = car.vx * nx + car.vz * nz; if (vn > 0) { car.vx -= vn * nx * 1.5; car.vz -= vn * nz * 1.5; }
  }
}

/* ------------------------------------------------------------------ cubes */
function hitByCar(c, car) {
  if (c.p[1] - CUBE / 2 > CAR_TOP) return false;
  const dx = c.p[0] - car.x; const dz = c.p[2] - car.z; const d = Math.hypot(dx, dz); const min = CAR_R + CUBE * 0.5;
  if (d >= min - CONTACT_EPS) return false;             /* resting against the car is not a hit */
  const nx = dx / (d || 1); const nz = dz / (d || 1);
  const vn = car.vx * nx + car.vz * nz;
  c.p[0] = car.x + nx * min; c.p[2] = car.z + nz * min;
  if (vn > 0) {
    c.v[0] += car.vx * PUSH * 0.6 + nx * vn * PUSH; c.v[2] += car.vz * PUSH * 0.6 + nz * vn * PUSH;
    c.v[1] += Math.min(7, vn * POP * 0.35 + 0.5);
    c.w[0] += (Math.random() - 0.5) * vn * 1.6; c.w[1] += (Math.random() - 0.5) * vn; c.w[2] += (Math.random() - 0.5) * vn * 1.6;
    car.vx *= 0.985; car.vz *= 0.985;
  }
  c.asleep = false; c.still = 0;
  return true;
}

function integrate(c, dt) {
  c.v[1] -= G * dt;
  for (let k = 0; k < 3; k++) { c.p[k] += c.v[k] * dt; c.r[k] += c.w[k] * dt; }
  if (c.p[1] > CUBE / 2) return;
  c.p[1] = CUBE / 2;
  c.v[1] = c.v[1] < -2 ? -c.v[1] * RESTITUTION : 0;
  groundRest(c, dt);
}

function groundRest(c, dt) {
  const f = Math.exp(-GROUND_FRICTION * dt);
  c.v[0] *= f; c.v[2] *= f;
  const a = Math.exp(-ANG_FRICTION * dt);
  c.w = c.w.map((w) => w * a);
  const k = Math.min(1, dt * SETTLE_RATE);
  c.r[0] += (Math.round(c.r[0] / HALF_PI) * HALF_PI - c.r[0]) * k;   /* ease onto a face, never balance on an edge */
  c.r[2] += (Math.round(c.r[2] / HALF_PI) * HALF_PI - c.r[2]) * k;
}

/* push two overlapping cubes apart along the axis of least overlap (treating them as boxes) */
function separate(a, b) {
  const o = [0, 1, 2].map((k) => CUBE - Math.abs(a.p[k] - b.p[k]));
  if (o[0] <= 0 || o[1] <= 0 || o[2] <= 0) return;
  const k = o[0] < o[1] ? (o[0] < o[2] ? 0 : 2) : (o[1] < o[2] ? 1 : 2);
  const s = Math.sign(a.p[k] - b.p[k]) || 1;
  const rel = (a.v[k] - b.v[k]) * s;
  const moveA = b.asleep ? 1 : a.asleep ? 0 : 0.5;
  if (k === 1) {                                         /* stacking: only the upper cube moves */
    const up = s > 0 ? a : b; up.p[1] += o[1]; up.v[1] = Math.max(0, up.v[1]); if (up.p[1] - CUBE / 2 > 0) groundRestOnTop(up);
    return;
  }
  a.p[k] += s * o[k] * moveA; b.p[k] -= s * o[k] * (1 - moveA);
  if (rel < 0) {
    const j = -rel * (1 + RESTITUTION) / 2;
    a.v[k] += s * j; b.v[k] -= s * j;
    if (Math.abs(rel) > 0.6) { a.asleep = false; b.asleep = false; a.still = 0; b.still = 0; }
  }
}

/* resting on another cube: the same friction and flattening as the ground, at a fixed step */
function groundRestOnTop(c) { groundRest(c, STACK_DT); }

function supported(c, cubes) {
  if (c.p[1] <= CUBE / 2 + 0.02) return true;
  return cubes.some((o) => o !== c && Math.abs(o.p[0] - c.p[0]) < CUBE * 0.98 && Math.abs(o.p[2] - c.p[2]) < CUBE * 0.98
    && Math.abs(c.p[1] - o.p[1] - CUBE) < 0.08);
}

function sleepCheck(c, dt, cubes) {
  const speed = Math.hypot(...c.v) + Math.hypot(...c.w);
  c.slow = speed < SLOW_V ? (c.slow || 0) + dt : 0;      /* crawling for too long (wedged between others): put it to sleep */
  const moving = speed > SLEEP_V;
  if ((moving || !supported(c, cubes)) && c.slow < SLOW_TIME) { c.still = 0; return; }
  c.still += dt;
  if (c.still > SLEEP_TIME || c.slow >= SLOW_TIME) { c.slow = 0; c.asleep = true; c.v = [0, 0, 0]; c.w = [0, 0, 0]; c.r = c.r.map((r, i) => (i === 1 ? r : Math.round(r / HALF_PI) * HALF_PI)); }
}

/* returns how many cubes are awake after the step */
export function stepCubes(cubes, car, dt) {
  let awake = 0;
  cubes.forEach((c) => hitByCar(c, car));
  cubes.forEach((c) => { if (!c.asleep) integrate(c, dt); });
  for (let i = 0; i < cubes.length; i++) {
    for (let j = i + 1; j < cubes.length; j++) {
      if (cubes[i].asleep && cubes[j].asleep) continue;
      separate(cubes[i], cubes[j]);
    }
  }
  const any = cubes.some((c) => !c.asleep);
  cubes.forEach((c) => {
    if (c.asleep) { if (any && !supported(c, cubes)) { c.asleep = false; c.still = 0; } return; }   /* lost what held it up */
    sleepCheck(c, dt, cubes); if (!c.asleep) awake++;
  });
  return awake;
}

export function knockedCount(cubes) {
  return cubes.filter((c) => Math.hypot(c.p[0] - c.home[0], c.p[1] - c.home[1], c.p[2] - c.home[2]) > CUBE * 0.6).length;
}
