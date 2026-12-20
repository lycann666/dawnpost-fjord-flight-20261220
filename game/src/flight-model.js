// The bush plane's flight model: throttle against drag and climb, banked turns, a stall
// that bites when slow and nose-high, valley gusts, fuel burn and damage. Units inside the
// model are metres and metres/second; the HUD converts to knots and feet for the pilot.

import { terrainHeight, surfaceKind, RUNWAY } from './fjord-terrain.js';

export const KNOTS = 1.94384;
export const FEET = 3.28084;

export function makePlane() {
  return {
    x: -30, y: 315, z: -1250,
    heading: 0.03, pitch: 0.02, roll: 0,
    speed: 47, throttle: 0.72, verticalSpeed: 0,
    fuel: 100, damage: 0, flaps: 0, brakes: false,
    stalled: false, onGround: false, crashed: false, landed: false,
    propAngle: 0, gust: 0, windDir: 0.7, windSpeed: 4.5,
    touchdown: null,
  };
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Advance the plane one step. input: {pitch -1..1 (pull), roll -1..1, throttleDelta,
 * brake}. Returns event flags: 'stall-start', 'touchdown', 'crash', 'splash'.
 */
export function stepFlight(plane, input, dt, time) {
  const events = [];
  if (plane.crashed) { plane.propAngle += dt * 2; return events; }

  // Controls: authority grows with airspeed, so slow flight feels heavy and honest.
  const authority = clamp(plane.speed / 46, 0.35, 1.25);
  const targetRoll = input.roll * 0.92;
  plane.roll += (targetRoll - plane.roll) * Math.min(1, dt * (2.6 * authority));
  plane.pitch += input.pitch * dt * 0.62 * authority;
  plane.pitch += (-plane.pitch * 0.16) * dt; // gentle pitch stability
  plane.pitch = clamp(plane.pitch, -0.62, 0.55);
  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  plane.brakes = Boolean(input.brake);

  // Stall: below the wing's speed with the nose up, lift goes and the nose drops.
  const stallSpeed = 24 - plane.flaps * 3.2;
  const wasStalled = plane.stalled;
  plane.stalled = !plane.onGround && plane.speed < stallSpeed + Math.max(0, plane.pitch) * 16;
  if (plane.stalled && !wasStalled) events.push('stall-start');
  if (plane.stalled) plane.pitch -= dt * 0.85;

  // Energy: engine thrust, drag (flaps and brakes add), gravity along the flight path.
  const thrust = plane.fuel > 0 ? plane.throttle * 13.5 : 0;
  const drag = 0.0042 * plane.speed * plane.speed * (1 + plane.flaps * 0.55)
    + (plane.brakes && plane.onGround ? 6.5 : plane.brakes ? 2.2 : 0);
  const gravityAlongPath = Math.sin(plane.pitch) * 9.81;
  plane.speed += (thrust - drag - gravityAlongPath) * dt;
  plane.speed = clamp(plane.speed, 0, 92);
  if (plane.fuel > 0) plane.fuel = Math.max(0, plane.fuel - dt * (0.14 + plane.throttle * 0.5));

  // Banked turn: rate from bank and speed, the discipline the ring run rewards.
  if (!plane.onGround) {
    const turnRate = Math.tan(clamp(plane.roll, -1.1, 1.1)) * 9.81 / Math.max(plane.speed, 18);
    plane.heading += turnRate * dt * (plane.stalled ? 0.45 : 1);
  } else {
    plane.heading += input.roll * dt * 0.35 * clamp(plane.speed / 22, 0, 1); // rudder on the roll
  }

  // Valley gusts: layered sines, stronger low over the lake and in the ring corridor.
  plane.gust = Math.sin(time * 0.9 + plane.z * 0.004) * 0.6 + Math.sin(time * 2.7 + plane.x * 0.01) * 0.4;
  const gustLift = plane.gust * dt * (plane.y < 420 ? 2.6 : 1.1);
  const windX = Math.sin(plane.windDir) * plane.windSpeed;
  const windZ = Math.cos(plane.windDir) * plane.windSpeed;

  const liftFactor = plane.stalled ? 0.35 : 1;
  plane.verticalSpeed = Math.sin(plane.pitch) * plane.speed * liftFactor
    - (plane.stalled ? 7.5 : 0) + gustLift / Math.max(dt, 0.001) * dt;
  const groundSpeed = Math.cos(plane.pitch) * plane.speed;
  plane.x += (Math.sin(plane.heading) * groundSpeed + windX * (plane.onGround ? 0 : 0.55)) * dt;
  plane.z += (Math.cos(plane.heading) * groundSpeed + windZ * (plane.onGround ? 0 : 0.55)) * dt;
  plane.y += plane.verticalSpeed * dt;
  plane.propAngle += dt * (6 + plane.throttle * 46) * (plane.fuel > 0 ? 1 : 0.25);

  // Ground contact: runway and meadow can be landed on, water and rock cannot.
  const ground = terrainHeight(plane.x, plane.z);
  const kind = surfaceKind(plane.x, plane.z, ground);
  const gearHeight = 2.6;
  if (plane.y <= ground + gearHeight) {
    const sink = -plane.verticalSpeed;
    const headingError = Math.abs(Math.atan2(Math.sin(plane.heading), Math.cos(plane.heading)));
    if (kind === 'water') {
      plane.crashed = true; plane.y = ground + 1; events.push('splash');
    } else if (!plane.onGround && (sink > 7.5 || Math.abs(plane.roll) > 0.55 || (kind !== 'runway' && plane.speed > 34))) {
      plane.crashed = true; plane.damage = 100; plane.y = ground + gearHeight;
      events.push('crash');
    } else {
      if (!plane.onGround) {
        plane.touchdown = {
          sink, speedKnots: plane.speed * KNOTS, kind,
          centreOffset: Math.abs(plane.x - RUNWAY.x),
          headingErrorDeg: headingError * 180 / Math.PI,
          onRunway: kind === 'runway' && plane.z > RUNWAY.z0 && plane.z < RUNWAY.z1,
        };
        if (sink > 4.2) plane.damage = Math.min(100, plane.damage + (sink - 4.2) * 9);
        events.push('touchdown');
      }
      plane.onGround = true;
      plane.y = ground + gearHeight;
      plane.pitch += (0 - plane.pitch) * Math.min(1, dt * 6);
      plane.roll += (0 - plane.roll) * Math.min(1, dt * 6);
      plane.verticalSpeed = 0;
      if (plane.speed < 1.2 && plane.throttle < 0.25) plane.landed = true;
    }
  } else if (plane.y > ground + gearHeight + 1.5) {
    plane.onGround = false;
    plane.landed = false;
  }

  // Flying into a mountainside at speed is a crash even before the gear touches.
  if (!plane.crashed && !plane.onGround && plane.y < ground + 1 && plane.speed > 20) {
    plane.crashed = true; plane.damage = 100; events.push('crash');
  }
  return events;
}

/** Altitude above the ground directly below, in metres. */
export function heightAboveGround(plane) {
  return plane.y - terrainHeight(plane.x, plane.z);
}
