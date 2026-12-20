// Deterministic screenshot scenes behind ?shot=cover|rings|landing|panel. Each stages the
// real plane, mission and camera at a chosen moment of the mail run and freezes time, so
// the frame is exactly what that moment of play renders — same seed, same picture.

import { snapCamera, project } from './projection-camera.js';

function placePlane(state, fields) {
  Object.assign(state.plane, {
    pitch: 0.02, roll: 0, verticalSpeed: 0, fuel: 88, damage: 0,
    flaps: 0, brakes: false, stalled: false, onGround: false,
    crashed: false, landed: false, touchdown: null, gust: 0.2,
    windDir: 0.7, windSpeed: 4.5, propAngle: 0.7,
  }, fields);
}

function seedExhaust(state) {
  const anchor = project(state.cam, state.plane.x, state.plane.y, state.plane.z);
  state.particles = [];
  if (!anchor) return;
  for (let i = 0; i < 9; i += 1) {
    state.particles.push({
      x: anchor.x + 30 + i * 9 + Math.sin(i * 2.4) * 5,
      y: anchor.y + 26 + i * 7,
      r: 3.5 + i * 1.7,
      alpha: 0.16 - i * 0.014,
      vx: 14, vy: 22,
    });
  }
}

/** Stage the named scene on the shared game state. Returns the screen mode to render. */
export function stageShot(name, state, viewW, viewH) {
  const { plane, mission } = state;
  mission.banner = '';
  mission.fallingParcels = [];
  state.cameraMode = 'chase';
  state.resultTimer = 0;

  if (name === 'rings') {
    // Banked into the third ring, lake falling away to the left.
    Object.assign(mission, { leg: 0, ringIndex: 2, ringsCleared: 2, parcels: 3, score: 1480 });
    placePlane(state, {
      x: -118, y: 414, z: 512, heading: -0.13, pitch: 0.07, roll: -0.4,
      speed: 52, throttle: 0.86, fuel: 81, propAngle: 2.1,
    });
    state.time = 74.6; state.elapsed = 74;
    mission.banner = 'Ring 2/6  +720';
    mission.bannerUntil = state.time + 3;
    state.mode = 'flying';
  } else if (name === 'landing') {
    // Short final for runway 36: flaps full, strip lights ahead, lake on the left.
    Object.assign(mission, { leg: 2, ringIndex: 6, ringsCleared: 6, parcels: 2, parcelsDelivered: 1, score: 3260 });
    placePlane(state, {
      x: -56, y: 134, z: 3652, heading: 0.012, pitch: -0.035, roll: 0.06,
      speed: 31.5, throttle: 0.34, flaps: 2, fuel: 47, verticalSpeed: -2.4, propAngle: 4.4,
    });
    state.time = 231.2; state.elapsed = 231;
    mission.banner = 'Runway 36 — gentle sink, centreline';
    mission.bannerUntil = state.time + 3;
    state.mode = 'flying';
  } else if (name === 'panel') {
    // Parcel leg over the village: close camera, a parcel already falling to the green.
    Object.assign(mission, { leg: 1, ringIndex: 6, ringsCleared: 6, parcels: 2, score: 2910 });
    placePlane(state, {
      x: 38, y: 344, z: 2746, heading: 0.52, pitch: -0.03, roll: 0.24,
      speed: 41, throttle: 0.52, fuel: 63, propAngle: 1.3,
    });
    mission.fallingParcels = [{
      x: 302, y: 226, z: 3224, vx: 6, vz: 14, vy: -8, sway: 1.2,
    }];
    state.time = 158.9; state.elapsed = 158;
    mission.banner = 'Parcel away — 2 left';
    mission.bannerUntil = state.time + 3;
    state.cameraMode = 'chase';
    state.mode = 'flying';
  } else {
    // Cover: first light, first ring ahead, the whole valley and panel in frame.
    Object.assign(mission, { leg: 0, ringIndex: 0, ringsCleared: 0, parcels: 3, score: 0 });
    placePlane(state, {
      x: -34, y: 318, z: -1148, heading: 0.035, pitch: 0.035, roll: -0.09,
      speed: 47, throttle: 0.74, fuel: 96, propAngle: 0.7,
    });
    state.time = 12.4; state.elapsed = 12;
    state.mode = 'flying';
  }
  void plane;
  snapCamera(state.cam, state.plane, state.cameraMode, viewW, viewH);
  seedExhaust(state);
  return state.mode;
}
