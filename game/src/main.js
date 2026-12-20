// Dawnpost Fjord — boot, game loop and screen flow. The valley, flight model, missions,
// rendering, HUD, input and sound each live in their own module; this file wires them
// together, runs a fixed-step simulation, and routes events to sound and banners.

import { makePlane, stepFlight } from './flight-model.js';
import { makeMission, updateMission, legTitle } from './missions.js';
import { makeCamera, updateCamera, snapCamera, project } from './projection-camera.js';
import { drawWorld } from './terrain-renderer.js';
import { drawAircraft, drawAircraftShadow } from './aircraft-renderer.js';
import { drawHud, drawBriefingOverlay, drawResultOverlay, drawPausedOverlay } from './hud-instruments.js';
import { makeInput } from './input-controls.js';
import { makeSound } from './sound-synth.js';
import { stageShot } from './shot-states.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const input = makeInput(canvas);
const sound = makeSound();

const state = {
  plane: makePlane(),
  mission: makeMission(),
  cam: makeCamera(),
  mode: 'briefing', // briefing | flying | paused | result
  cameraMode: 'chase',
  time: 0,
  elapsed: 0,
  particles: [],
  resultTimer: 0,
  dropQueued: false,
  shot: null,
};

let viewW = 1280, viewH = 720;
function resize() {
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  viewW = window.innerWidth; viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function resetRun(startFlying) {
  state.plane = makePlane();
  state.mission = makeMission();
  state.elapsed = 0;
  state.resultTimer = 0;
  state.particles = [];
  state.mode = startFlying ? 'flying' : 'briefing';
  snapCamera(state.cam, state.plane, state.cameraMode, viewW, viewH);
  announce(legTitle(0));
}

function announce(message) { statusLine.textContent = message; }

window.addEventListener('keydown', () => sound.unlock());
canvas.addEventListener('pointerdown', () => sound.unlock());

function handleActions() {
  for (const action of input.takeActions()) {
    if (action === 'confirm') {
      if (state.mode === 'briefing') { resetRun(true); }
      else if (state.mode === 'result') { resetRun(true); }
    } else if (action === 'restart' && state.mode !== 'briefing') {
      resetRun(true);
    } else if (action === 'pause') {
      if (state.mode === 'flying') state.mode = 'paused';
      else if (state.mode === 'paused') state.mode = 'flying';
    } else if (action === 'help') {
      if (state.mode === 'flying') state.mode = 'paused';
    } else if (action === 'camera') {
      state.cameraMode = state.cameraMode === 'chase' ? 'close' : 'chase';
    } else if (action === 'mute') {
      announce(sound.toggleMute() ? 'Sound muted' : 'Sound on');
    } else if (action === 'flaps' && state.mode === 'flying') {
      state.plane.flaps = (state.plane.flaps + 1) % 3;
      announce(`Flaps ${state.plane.flaps}`);
    } else if (action === 'drop' && state.mode === 'flying') {
      state.dropQueued = true;
    }
  }
}

function routeEvents(flightEvents, missionEvents) {
  for (const event of flightEvents) {
    if (event === 'stall-start') sound.stall();
    else if (event === 'touchdown') { sound.touchdown(); announce('Touchdown'); }
    else if (event === 'crash' || event === 'splash') {
      sound.crash();
      announce(event === 'splash' ? 'Ditched in the lake' : 'Crashed');
    }
  }
  for (const event of missionEvents) {
    if (event === 'ring') { sound.ring(); announce(state.mission.banner); }
    else if (event === 'parcel-away') sound.parcelAway();
    else if (event === 'parcel-hit') { sound.parcelHit(); announce(state.mission.banner); }
    else if (event === 'parcel-miss') sound.parcelMiss();
    else if (event === 'leg') announce(legTitle(state.mission.leg));
    else if (event === 'complete') { sound.complete(); announce(state.mission.banner); }
  }
}

function updateExhaust(dt) {
  const plane = state.plane;
  if (!plane.crashed && plane.throttle > 0.12 && plane.fuel > 0 && Math.random() < dt * 26) {
    const anchor = project(state.cam, plane.x, plane.y, plane.z);
    if (anchor) {
      state.particles.push({
        x: anchor.x + 34, y: anchor.y + 18, r: 3.2,
        alpha: 0.15, vx: 16 + Math.random() * 12, vy: 26 + Math.random() * 14,
      });
    }
  }
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const puff = state.particles[i];
    puff.x += puff.vx * dt; puff.y += puff.vy * dt;
    puff.r += dt * 13; puff.alpha -= dt * 0.16;
    if (puff.alpha <= 0) state.particles.splice(i, 1);
  }
}

function simulate(dt) {
  state.time += dt;
  let controls;
  if (state.mode === 'briefing') {
    // The valley flies itself behind the briefing card: gentle S-turns up the fjord.
    controls = {
      roll: Math.sin(state.time * 0.22) * 0.34,
      pitch: Math.sin(state.time * 0.16 + 1) * 0.16,
      throttleDelta: (0.68 - state.plane.throttle) * 1.4,
      brake: false,
    };
    if (state.plane.z > 2400 || state.plane.y < 190) resetRun(false);
  } else {
    controls = input.flight(viewW, viewH);
    state.elapsed += dt;
  }
  const flightEvents = stepFlight(state.plane, controls, dt, state.time);
  const missionEvents = state.mode === 'flying'
    ? updateMission(state.mission, state.plane, { drop: state.dropQueued }, dt, state.time)
    : [];
  state.dropQueued = false;
  routeEvents(flightEvents, missionEvents);
  updateCamera(state.cam, state.plane, dt, state.cameraMode, viewW, viewH);
  updateExhaust(dt);
  sound.update(state.plane, state.mode === 'flying');

  if (state.mode === 'flying' && (state.plane.crashed || state.mission.leg === 3)) {
    state.resultTimer += dt;
    if (state.resultTimer > 2.4) state.mode = 'result';
  }
}

function render() {
  // Keep the camera frame synced with the live viewport (headless shots resize late).
  state.cam.w = viewW; state.cam.h = viewH;
  state.cam.cx = viewW / 2; state.cam.cy = viewH * 0.45;
  state.cam.focal = viewH * 1.18;
  drawWorld(ctx, state.cam, state.plane, state.mission, state.time);
  drawAircraftShadow(ctx, state.cam, state.plane);
  drawAircraft(ctx, state.cam, state.plane, state.mission, state.time, state.cameraMode, state.particles);
  drawHud(ctx, state.cam, state.plane, state.mission, state.time, state.elapsed);
  if (state.mode === 'briefing') drawBriefingOverlay(ctx, state.cam, state.mission);
  else if (state.mode === 'result') drawResultOverlay(ctx, state.cam, state.plane, state.mission, state.elapsed);
  else if (state.mode === 'paused') drawPausedOverlay(ctx, state.cam);
}

// Screenshot scenes: stage once, then render the frozen frame.
const params = new URLSearchParams(window.location.search);
if (params.has('shot')) {
  state.shot = params.get('shot');
  stageShot(state.shot, state, viewW, viewH);
} else {
  snapCamera(state.cam, state.plane, state.cameraMode, viewW, viewH);
}

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 120;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  handleActions();
  if (state.shot) { render(); return; }
  if (state.mode !== 'paused' && state.mode !== 'result') {
    accumulator += dt;
    while (accumulator >= STEP) {
      simulate(STEP);
      accumulator -= STEP;
    }
  } else {
    sound.update(state.plane, false);
  }
  render();
}
requestAnimationFrame(frame);
