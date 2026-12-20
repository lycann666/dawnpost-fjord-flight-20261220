// The dawn mail run in three legs with different goals: thread the climbing ring line,
// drop parcels over the village green, then put the plane down gently on the lakeside
// strip. Score rewards clean flying; fuel and damage carry across all three legs.

import { MAIL_RINGS, DROP_ZONE, RUNWAY, VILLAGE } from './fjord-terrain.js';

export const LEG_RINGS = 0;
export const LEG_DROP = 1;
export const LEG_LAND = 2;
export const LEG_DONE = 3;

export function makeMission() {
  return {
    leg: LEG_RINGS,
    ringIndex: 0,
    ringsCleared: 0,
    parcels: 3,
    parcelsDelivered: 0,
    fallingParcels: [],
    score: 0,
    startedAt: 0,
    finishedAt: null,
    banner: '',
    bannerUntil: 0,
    landingGrade: '',
    prevRingSide: null,
  };
}

export function legTitle(leg) {
  return ['Leg 1 · Mail rings', 'Leg 2 · Parcel drop', 'Leg 3 · Lakeside landing', 'Mail run complete'][leg];
}

export function legBrief(leg) {
  return [
    'Thread each glowing ring up the valley. Bank early, mind the climb.',
    'Fly over the village green and press X to drop a parcel. Low and slow scores best.',
    'Land northbound on the dirt strip by the lake. Flaps F, brakes B, gentle sink.',
    'The valley has its mail. Press Enter to fly the dawn run again.',
  ][leg];
}

/** The point the objective marker and distance readout point at. */
export function objectivePoint(mission) {
  if (mission.leg === LEG_RINGS) {
    const ring = MAIL_RINGS[mission.ringIndex];
    return { x: ring.x, y: ring.y, z: ring.z, label: `RING ${mission.ringIndex + 1}/${MAIL_RINGS.length}` };
  }
  if (mission.leg === LEG_DROP) return { x: DROP_ZONE.x, y: 60, z: DROP_ZONE.z, label: 'DROP ZONE' };
  if (mission.leg === LEG_LAND) return { x: RUNWAY.x, y: RUNWAY.altitude + 8, z: (RUNWAY.z0 + RUNWAY.z1) / 2, label: 'RUNWAY 36' };
  return { x: VILLAGE.x, y: 80, z: VILLAGE.z, label: 'VILLAGE' };
}

function setBanner(mission, text, time, seconds = 3.2) {
  mission.banner = text;
  mission.bannerUntil = time + seconds;
}

/**
 * Advance mission logic. `actions.drop` is true on the frame the pilot releases a parcel.
 * Returns event names for sound: 'ring', 'parcel-away', 'parcel-hit', 'parcel-miss',
 * 'leg', 'complete'.
 */
export function updateMission(mission, plane, actions, dt, time) {
  const events = [];
  if (mission.leg === LEG_RINGS) {
    const ring = MAIL_RINGS[mission.ringIndex];
    const prev = MAIL_RINGS[mission.ringIndex - 1] || { x: plane.x, y: plane.y, z: plane.z - 600 };
    // Ring plane normal points along the route; crossing it inside the radius counts.
    let nx = ring.x - prev.x, ny = ring.y - prev.y, nz = ring.z - prev.z;
    const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
    const side = (plane.x - ring.x) * nx + (plane.y - ring.y) * ny + (plane.z - ring.z) * nz;
    const radial = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
    if (mission.prevRingSide !== null && mission.prevRingSide < 0 && side >= 0 && radial < ring.radius + 26) {
      const centred = 1 - Math.min(1, radial / ring.radius);
      const points = Math.round(300 + centred * 500);
      mission.score += points;
      mission.ringsCleared += 1;
      mission.ringIndex += 1;
      mission.prevRingSide = null;
      events.push('ring');
      if (mission.ringIndex >= MAIL_RINGS.length) {
        mission.leg = LEG_DROP;
        setBanner(mission, 'Ring line clear — parcels for the village', time);
        events.push('leg');
      } else {
        setBanner(mission, `Ring ${mission.ringsCleared}/${MAIL_RINGS.length}  +${points}`, time, 2.2);
      }
    } else {
      mission.prevRingSide = side;
    }
  }

  if (mission.leg === LEG_DROP && actions.drop && mission.parcels > 0 && !plane.onGround) {
    mission.parcels -= 1;
    mission.fallingParcels.push({
      x: plane.x, y: plane.y - 3, z: plane.z,
      vx: Math.sin(plane.heading) * plane.speed * 0.55,
      vz: Math.cos(plane.heading) * plane.speed * 0.55,
      vy: -2, sway: Math.random() * 6.28,
    });
    events.push('parcel-away');
    setBanner(mission, `Parcel away — ${mission.parcels} left`, time, 2);
  }

  // Parcels fall under a little canopy and drift with the valley wind.
  for (let i = mission.fallingParcels.length - 1; i >= 0; i -= 1) {
    const p = mission.fallingParcels[i];
    p.vy = Math.max(p.vy - dt * 3.2, -8.5);
    p.sway += dt * 2.1;
    p.x += (p.vx + Math.sin(plane.windDir) * plane.windSpeed * 0.7 + Math.sin(p.sway) * 1.6) * dt;
    p.z += (p.vz + Math.cos(plane.windDir) * plane.windSpeed * 0.7) * dt;
    p.y += p.vy * dt;
    p.vx *= (1 - dt * 0.55); p.vz *= (1 - dt * 0.55);
    if (p.y <= 36) {
      const miss = Math.hypot(p.x - DROP_ZONE.x, p.z - DROP_ZONE.z);
      mission.fallingParcels.splice(i, 1);
      if (miss < DROP_ZONE.radius) {
        const points = Math.round(900 - miss * 3.4);
        mission.score += Math.max(250, points);
        mission.parcelsDelivered += 1;
        events.push('parcel-hit');
        setBanner(mission, `Parcel on the green  +${Math.max(250, points)}`, time);
        mission.leg = LEG_LAND;
        events.push('leg');
      } else {
        events.push('parcel-miss');
        setBanner(mission, mission.parcels > 0 ? 'Parcel in the pines — circle back' : 'No parcels left — land anyway', time);
        if (mission.parcels === 0) mission.leg = LEG_LAND;
      }
    }
  }

  if (mission.leg === LEG_LAND && plane.landed && plane.touchdown) {
    const t = plane.touchdown;
    let grade = 'Rough arrival';
    let points = 200;
    if (t.onRunway && t.sink < 2.2 && t.centreOffset < 14 && t.speedKnots < 78) { grade = 'Greased it on'; points = 1500; }
    else if (t.onRunway && t.sink < 4) { grade = 'Firm but fair'; points = 950; }
    else if (t.onRunway) { grade = 'Heavy touchdown'; points = 520; }
    else if (t.kind === 'meadow') { grade = 'Field landing'; points = 340; }
    const fuelBonus = Math.round(plane.fuel * 4);
    const damagePenalty = Math.round(plane.damage * 6);
    mission.score += Math.max(0, points + fuelBonus - damagePenalty);
    mission.landingGrade = grade;
    mission.leg = LEG_DONE;
    mission.finishedAt = time;
    setBanner(mission, `${grade} — mail run complete`, time, 6);
    events.push('complete');
  }
  return events;
}
