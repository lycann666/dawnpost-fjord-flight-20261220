// The mail plane itself, drawn as a built machine in chase view: high wing with struts
// and red tips, cream fuselage with a cheatline and lit cabin glass, tundra tyres, a
// spinning prop disc, navigation lights and a ground shadow that sells the altitude.
// It banks and pitches with the flight model; flaps visibly droop when selected.

import { terrainHeight } from './fjord-terrain.js';
import { project } from './projection-camera.js';

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function glowDot(ctx, x, y, r, colour) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
  grad.addColorStop(0, colour);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, y, r * 4, 0, 6.284); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.284); ctx.fill();
}

/** The plane's shadow on the ground below, shrinking and fading with height. */
export function drawAircraftShadow(ctx, cam, plane) {
  const ground = terrainHeight(plane.x, plane.z);
  const agl = plane.y - ground;
  if (agl > 520) return;
  const p = project(cam, plane.x + agl * 0.32, ground + 0.6, plane.z - agl * 0.1);
  if (!p) return;
  const fade = Math.max(0, 0.42 - agl / 1400);
  const wHalf = Math.max(8, p.scale * 11 * (1 + agl / 900));
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(-plane.roll * 0.4);
  ctx.fillStyle = `rgba(24,30,44,${fade})`;
  ctx.beginPath(); ctx.ellipse(0, 0, wHalf, wHalf * 0.16, 0, 0, 6.284); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, wHalf * 0.05, wHalf * 0.16, wHalf * 0.3, 0, 0, 6.284); ctx.fill();
  ctx.restore();
}

/**
 * Draw the aircraft. `particles` are exhaust puffs in screen space, managed by main.
 * cameraMode 'close' draws it larger, low over the tail.
 */
export function drawAircraft(ctx, cam, plane, mission, time, cameraMode, particles) {
  const anchor = project(cam, plane.x, plane.y, plane.z);
  if (!anchor) return;
  const unit = cam.h / 720 * (cameraMode === 'close' ? 1.42 : 1.14);
  const bob = Math.sin(time * 7.3) * 1.6 + plane.gust * 3.2;

  // Exhaust puffs trailing behind.
  for (const puff of particles) {
    ctx.fillStyle = `rgba(238,232,226,${puff.alpha})`;
    ctx.beginPath(); ctx.arc(puff.x, puff.y, puff.r, 0, 6.284); ctx.fill();
  }

  ctx.save();
  ctx.translate(anchor.x, anchor.y + bob * unit - plane.pitch * 26 * unit);
  ctx.rotate(plane.roll * 0.86);
  ctx.scale(unit, unit * (1 - Math.abs(plane.pitch) * 0.12));

  // Wingtip vortices when working hard in a turn.
  if (Math.abs(plane.roll) > 0.42 && plane.speed > 34) {
    ctx.strokeStyle = 'rgba(255,244,230,0.4)';
    ctx.lineWidth = 2.4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 168, -8);
      ctx.quadraticCurveTo(side * 196, 26, side * 178, 74);
      ctx.stroke();
    }
  }

  // Propeller disc, ahead of the nose and seen through the cabin glass line.
  const noseX = 24, noseY = -44;
  ctx.beginPath(); ctx.ellipse(noseX, noseY, 57, 57, 0, 0, 6.284);
  ctx.fillStyle = 'rgba(52,48,58,0.16)'; ctx.fill();
  ctx.strokeStyle = 'rgba(70,64,76,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  ctx.translate(noseX, noseY);
  ctx.rotate(plane.propAngle);
  ctx.fillStyle = 'rgba(44,40,50,0.72)';
  for (const a of [0, Math.PI]) {
    ctx.save(); ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(-4.5, 0); ctx.lineTo(-3, -54); ctx.quadraticCurveTo(0, -58, 3.4, -54);
    ctx.lineTo(4.5, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8c85a'; ctx.fillRect(-3.2, -56, 6.4, 7);
    ctx.restore();
    ctx.fillStyle = 'rgba(44,40,50,0.72)';
  }
  ctx.restore();

  // Main wing: cream top surface, red tips, aileron and flap hinge lines.
  ctx.beginPath();
  ctx.moveTo(-172, -6);
  ctx.quadraticCurveTo(-174, -22, -158, -26);
  ctx.lineTo(158, -26);
  ctx.quadraticCurveTo(174, -22, 172, -6);
  ctx.lineTo(120, 4);
  ctx.lineTo(-120, 4);
  ctx.closePath();
  ctx.fillStyle = '#ecdcbe'; ctx.fill();
  ctx.strokeStyle = 'rgba(120,96,66,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  // Red wingtips.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 172, -6);
    ctx.quadraticCurveTo(side * 174, -22, side * 158, -26);
    ctx.lineTo(side * 132, -26);
    ctx.lineTo(side * 132, 2);
    ctx.lineTo(side * 150, 2);
    ctx.closePath();
    ctx.fillStyle = '#c33d2e'; ctx.fill();
  }
  // Panel lines, ailerons, and flaps that droop with selection.
  ctx.strokeStyle = 'rgba(122,100,70,0.5)'; ctx.lineWidth = 1.3;
  for (const x of [-104, -64, 64, 104]) {
    ctx.beginPath(); ctx.moveTo(x, -25); ctx.lineTo(x, 3); ctx.stroke();
  }
  const flapDrop = plane.flaps * 7;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 34, 3);
    ctx.lineTo(side * 96, 3 + flapDrop);
    ctx.lineTo(side * 96, 9 + flapDrop);
    ctx.lineTo(side * 34, 8);
    ctx.closePath();
    ctx.fillStyle = '#dcc7a2'; ctx.fill();
    ctx.strokeStyle = 'rgba(122,100,70,0.6)'; ctx.stroke();
  }
  // Wing struts down to the fuselage.
  ctx.strokeStyle = '#8a6f4d'; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 96, -4); ctx.lineTo(side * 20, 34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 78, -4); ctx.lineTo(side * 20, 34); ctx.stroke();
  }

  // Fuselage: tapered tail to cabin to engine cowling, dawn light on the east side.
  const bodyGrad = ctx.createLinearGradient(-34, 0, 40, 0);
  bodyGrad.addColorStop(0, '#d9c8a6');
  bodyGrad.addColorStop(0.45, '#f7efdb');
  bodyGrad.addColorStop(1, '#fff6e2');
  ctx.beginPath();
  ctx.moveTo(-13, 62);
  ctx.quadraticCurveTo(-30, 30, -33, -2);
  ctx.quadraticCurveTo(-34, -30, -16, -42);
  ctx.quadraticCurveTo(2, -52, noseX, -50);
  ctx.quadraticCurveTo(42, -46, 40, -24);
  ctx.quadraticCurveTo(38, 12, 24, 40);
  ctx.quadraticCurveTo(16, 56, 9, 62);
  ctx.closePath();
  ctx.fillStyle = bodyGrad; ctx.fill();
  ctx.strokeStyle = 'rgba(110,88,60,0.6)'; ctx.lineWidth = 1.7; ctx.stroke();
  // Red cheatline sweeping to the tail.
  ctx.beginPath();
  ctx.moveTo(-31, 12);
  ctx.quadraticCurveTo(2, 2, 39, -4);
  ctx.lineTo(38, 6);
  ctx.quadraticCurveTo(2, 13, -27, 24);
  ctx.closePath();
  ctx.fillStyle = '#c33d2e'; ctx.fill();
  // Cabin glass with dawn reflection and the pilot's silhouette.
  const glass = ctx.createLinearGradient(-24, -40, 30, -12);
  glass.addColorStop(0, '#7fb2c9');
  glass.addColorStop(0.5, '#2e4a63');
  glass.addColorStop(1, '#f2b183');
  roundedRect(ctx, -25, -40, 56, 27, 9);
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = 'rgba(60,48,40,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3, -40); ctx.lineTo(3, -13); ctx.stroke();
  ctx.fillStyle = 'rgba(28,30,44,0.85)';
  ctx.beginPath(); ctx.arc(16, -25, 6.4, 0, 6.284); ctx.fill();
  ctx.beginPath(); ctx.ellipse(16, -14, 8.5, 5, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,214,0.75)';
  ctx.beginPath();
  ctx.moveTo(-20, -38); ctx.lineTo(-4, -38); ctx.lineTo(-14, -15); ctx.lineTo(-22, -15);
  ctx.closePath(); ctx.fill();
  // Door outline, handle, rivets, exhaust stub.
  roundedRect(ctx, -27, -8, 30, 38, 5);
  ctx.strokeStyle = 'rgba(110,88,60,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = 'rgba(90,70,48,0.8)';
  for (let i = 0; i < 6; i += 1) ctx.fillRect(-30 + i * 11, 30, 1.8, 1.8);
  ctx.fillStyle = '#5c5148';
  ctx.fillRect(34, 14, 9, 4.5);
  // Engine cowling intakes and spinner.
  ctx.fillStyle = '#3c3644';
  ctx.beginPath(); ctx.ellipse(12, -46, 6, 4.4, 0, 0, 6.284); ctx.fill();
  ctx.beginPath(); ctx.ellipse(36, -46, 6, 4.4, 0, 0, 6.284); ctx.fill();
  ctx.beginPath(); ctx.arc(noseX, noseY, 7.5, 0, 6.284);
  ctx.fillStyle = '#c33d2e'; ctx.fill();
  ctx.strokeStyle = 'rgba(90,30,24,0.7)'; ctx.stroke();

  // Parcel crate slung under the belly on the drop leg.
  if (mission.leg === 1 && mission.parcels > 0) {
    ctx.fillStyle = '#b9824e';
    roundedRect(ctx, -13, 40, 27, 19, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(90,58,30,0.85)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-13, 49.5); ctx.lineTo(14, 49.5);
    ctx.moveTo(0.5, 40); ctx.lineTo(0.5, 59);
    ctx.stroke();
  }

  // Landing gear: sprung legs and fat tundra tyres.
  ctx.strokeStyle = '#6e5a42'; ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 16, 30); ctx.lineTo(side * 34, 56); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(side * 37, 63, 10.5, 13, side * 0.1, 0, 6.284);
    ctx.fillStyle = '#2c2c30'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(side * 37, 63, 5, 6.4, side * 0.1, 0, 6.284);
    ctx.fillStyle = '#9aa0a8'; ctx.fill();
  }

  // Tailplane and fin with registration.
  ctx.beginPath();
  ctx.moveTo(-82, 52); ctx.quadraticCurveTo(-84, 42, -70, 41);
  ctx.lineTo(70, 41); ctx.quadraticCurveTo(84, 42, 82, 52);
  ctx.lineTo(52, 60); ctx.lineTo(-52, 60);
  ctx.closePath();
  ctx.fillStyle = '#ecdcbe'; ctx.fill();
  ctx.strokeStyle = 'rgba(120,96,66,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 82, 52); ctx.quadraticCurveTo(side * 84, 42, side * 70, 41);
    ctx.lineTo(side * 58, 41); ctx.lineTo(side * 58, 58); ctx.lineTo(side * 68, 58);
    ctx.closePath(); ctx.fillStyle = '#c33d2e'; ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-6, 58);
  ctx.quadraticCurveTo(-10, 18, 2, 2);
  ctx.quadraticCurveTo(14, -2, 17, 10);
  ctx.quadraticCurveTo(18, 34, 12, 58);
  ctx.closePath();
  const finGrad = ctx.createLinearGradient(-8, 0, 18, 0);
  finGrad.addColorStop(0, '#a93226'); finGrad.addColorStop(1, '#d94f3d');
  ctx.fillStyle = finGrad; ctx.fill();
  ctx.strokeStyle = 'rgba(90,30,24,0.65)'; ctx.stroke();
  ctx.save();
  ctx.translate(5, 34); ctx.rotate(-0.06);
  ctx.font = '700 12.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3dc';
  ctx.fillText('DP-7', 0, 0);
  ctx.restore();

  // Navigation lights, tail strobe and anti-collision beacon.
  glowDot(ctx, -170, -10, 3.6, '#ff4a3c');
  glowDot(ctx, 170, -10, 3.6, '#3ce882');
  if (Math.sin(time * 6.2) > 0.86) glowDot(ctx, 0, 60, 3.2, '#ffffff');
  const beacon = 0.45 + 0.55 * Math.max(0, Math.sin(time * 4.4));
  glowDot(ctx, 8, 4, 3 * beacon + 1.2, 'rgba(255,70,50,0.95)');

  ctx.restore();
}
