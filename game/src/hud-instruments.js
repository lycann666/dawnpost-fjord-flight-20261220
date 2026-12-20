// Cockpit presentation over the chase view: compass strip, altitude and airspeed tapes,
// mission card, objective marker, and a lit instrument panel along the bottom — airspeed,
// altimeter, attitude and RPM gauges with throttle, fuel, damage, wind and flap readouts.
// Altitude, speed and heading are always on screen, readable at a glance.

import { KNOTS, FEET, heightAboveGround } from './flight-model.js';
import { legTitle, legBrief, objectivePoint } from './missions.js';
import { projectClamped } from './projection-camera.js';

const AMBER = '#ffc454';
const CREAM = '#fff3dc';
const PANEL = 'rgba(16,20,34,0.82)';

function panelBox(ctx, x, y, w, h, r = 10) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,84,0.4)'; ctx.lineWidth = 1.2; ctx.stroke();
}

function text(ctx, value, x, y, size, colour = CREAM, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(value, x, y);
}

export function headingDegrees(plane) {
  return ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
}

function drawCompassStrip(ctx, cam, plane) {
  const w = Math.min(460, cam.w * 0.42), x = cam.cx - w / 2, y = 14, h = 40;
  panelBox(ctx, x, y, w, h, 9);
  const heading = headingDegrees(plane);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 4, y + 3, w - 8, h - 6); ctx.clip();
  for (let deg = -60; deg <= 60; deg += 5) {
    const value = Math.round((heading + deg) / 5) * 5;
    const offset = ((value - heading + 540) % 360) - 180;
    const sx = cam.cx + offset * (w / 110);
    const norm = ((value % 360) + 360) % 360;
    const major = norm % 30 === 0;
    ctx.strokeStyle = major ? AMBER : 'rgba(255,243,220,0.55)';
    ctx.lineWidth = major ? 2 : 1.2;
    ctx.beginPath(); ctx.moveTo(sx, y + h - 8); ctx.lineTo(sx, y + h - (major ? 18 : 13)); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[norm] || String(norm / 10).padStart(2, '0');
      text(ctx, label, sx, y + 13, 13, norm % 90 === 0 ? AMBER : CREAM, 'center');
    }
  }
  ctx.restore();
  // Fixed lubber line and digital heading.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cam.cx - 7, y + h + 1); ctx.lineTo(cam.cx + 7, y + h + 1); ctx.lineTo(cam.cx, y + h + 11);
  ctx.closePath(); ctx.fill();
  panelBox(ctx, cam.cx - 52, y + h + 12, 104, 30, 7);
  text(ctx, `HDG ${String(Math.round(heading)).padStart(3, '0')}°`, cam.cx, y + h + 27, 16, CREAM, 'center');
}

function drawTape(ctx, x, y, h, value, step, label, unit, colour) {
  panelBox(ctx, x, y, 86, h, 9);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 3, y + 26, 80, h - 32); ctx.clip();
  const pxPerUnit = h / (step * 7);
  const first = Math.floor((value - step * 3.5) / step) * step;
  for (let v = first; v <= value + step * 3.6; v += step) {
    const sy = y + h / 2 - (v - value) * pxPerUnit;
    ctx.strokeStyle = 'rgba(255,243,220,0.6)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(x + 8, sy); ctx.lineTo(x + 24, sy); ctx.stroke();
    if (sy > y + 36) text(ctx, String(Math.round(v)), x + 76, sy, 13, 'rgba(255,243,220,0.85)', 'right', 600);
  }
  ctx.restore();
  text(ctx, label, x + 43, y + 14, 12, colour, 'center');
  // Current value box at the centre of the tape.
  ctx.fillStyle = '#0d1120';
  ctx.strokeStyle = colour; ctx.lineWidth = 1.6;
  const boxY = y + h / 2 - 17;
  ctx.beginPath(); ctx.rect(x + 6, boxY, 74, 34); ctx.fill(); ctx.stroke();
  text(ctx, `${Math.round(value)}`, x + 50, boxY + 15, 20, CREAM, 'center');
  text(ctx, unit, x + 50, boxY + 28, 9.5, colour, 'center', 600);
}

function drawMissionCard(ctx, cam, mission, elapsed) {
  const x = 16, y = 14, w = 308, h = 104;
  panelBox(ctx, x, y, w, h, 11);
  text(ctx, 'DAWNPOST FJORD', x + 16, y + 19, 13, AMBER, 'left');
  const mins = Math.floor(elapsed / 60), secs = Math.floor(elapsed % 60);
  text(ctx, `${mins}:${String(secs).padStart(2, '0')}`, x + w - 16, y + 19, 14, CREAM, 'right');
  text(ctx, legTitle(mission.leg), x + 16, y + 42, 19, CREAM, 'left');
  ctx.font = '500 12.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,243,220,0.82)';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  wrapText(ctx, legBrief(mission.leg), x + 16, y + 62, w - 32, 15, 2);
  // Progress pips and score.
  const total = mission.leg === 0 ? 6 : mission.leg === 1 ? 3 : 1;
  const done = mission.leg === 0 ? mission.ringsCleared
    : mission.leg === 1 ? 3 - mission.parcels : mission.leg === 3 ? 1 : 0;
  for (let i = 0; i < total; i += 1) {
    ctx.beginPath(); ctx.arc(x + 22 + i * 22, y + h - 15, 6.5, 0, 6.284);
    ctx.fillStyle = i < done ? AMBER : 'rgba(255,243,220,0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,196,84,0.7)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  text(ctx, `SCORE ${mission.score}`, x + w - 16, y + h - 15, 15, AMBER, 'right');
  void cam;
}

function wrapText(ctx, value, x, y, maxWidth, lineHeight, maxLines) {
  const words = value.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1; line = word;
      if (lines >= maxLines) return;
    } else line = trial;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

function drawObjectiveMarker(ctx, cam, plane, mission) {
  if (mission.leg === 3) return;
  const target = objectivePoint(mission);
  const p = projectClamped(cam, target.x, target.y, target.z);
  const distance = Math.hypot(target.x - plane.x, target.y - plane.y, target.z - plane.z);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = AMBER; ctx.lineWidth = 2.6;
  ctx.strokeRect(-10, -10, 20, 20);
  ctx.fillStyle = AMBER;
  ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
  ctx.restore();
  const label = `${target.label} · ${distance > 950 ? `${(distance / 1000).toFixed(1)} km` : `${Math.round(distance)} m`}`;
  ctx.font = '700 13.5px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 20;
  panelBox(ctx, p.x - w / 2, p.y + 20, w, 26, 7);
  text(ctx, label, p.x, p.y + 33, 13.5, CREAM, 'center');
}

function drawGauge(ctx, cx, cy, r, label, drawFace) {
  const bezel = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r);
  bezel.addColorStop(0, '#3a4157'); bezel.addColorStop(1, '#141926');
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.284);
  ctx.fillStyle = bezel; ctx.fill();
  ctx.strokeStyle = 'rgba(255,196,84,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.86, 0, 6.284);
  ctx.fillStyle = '#0b0f1c'; ctx.fill();
  drawFace(cx, cy, r * 0.86);
  text(ctx, label, cx, cy + r * 0.62, Math.max(9, r * 0.21), AMBER, 'center', 700);
  // Glass highlight.
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.34, cy - r * 0.44, r * 0.4, r * 0.18, -0.6, 0, 6.284);
  ctx.fillStyle = 'rgba(255,240,214,0.13)'; ctx.fill();
}

function needle(ctx, cx, cy, r, angle, colour = '#ffd98a') {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-r * 0.16, r * 0.07); ctx.lineTo(r * 0.78, 0); ctx.lineTo(-r * 0.16, -r * 0.07);
  ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.1, 0, 6.284);
  ctx.fillStyle = '#e8e2d4'; ctx.fill();
}

function arcTicks(ctx, cx, cy, r, from, to, count, labels) {
  for (let i = 0; i <= count; i += 1) {
    const a = from + (to - from) * i / count;
    const major = i % 2 === 0;
    ctx.strokeStyle = major ? CREAM : 'rgba(255,243,220,0.5)';
    ctx.lineWidth = major ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * (major ? 0.78 : 0.84), cy + Math.sin(a) * r * (major ? 0.78 : 0.84));
    ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
    ctx.stroke();
    if (labels && labels[i] !== undefined) {
      text(ctx, labels[i], cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.6,
        Math.max(9, r * 0.24), CREAM, 'center', 700);
    }
  }
}

function drawInstrumentPanel(ctx, cam, plane, mission) {
  const panelH = Math.min(132, cam.h * 0.19);
  const y = cam.h - panelH;
  const grad = ctx.createLinearGradient(0, y, 0, cam.h);
  grad.addColorStop(0, 'rgba(24,29,46,0.92)');
  grad.addColorStop(1, 'rgba(10,13,24,0.96)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, y, cam.w, panelH);
  ctx.fillStyle = 'rgba(255,196,84,0.65)';
  ctx.fillRect(0, y, cam.w, 2);
  // Panel screws.
  ctx.fillStyle = 'rgba(220,214,198,0.5)';
  for (const sx of [14, cam.w - 14]) {
    ctx.beginPath(); ctx.arc(sx, y + 13, 3.4, 0, 6.284); ctx.fill();
    ctx.beginPath(); ctx.arc(sx, cam.h - 13, 3.4, 0, 6.284); ctx.fill();
  }

  const cy = y + panelH / 2 + 2;
  const r = panelH * 0.4;
  const speedKnots = plane.speed * KNOTS;
  const altFeet = plane.y * FEET;
  const startX = cam.cx - r * 4.35;

  // Airspeed with green/yellow arcs and a redline.
  drawGauge(ctx, startX, cy, r, 'KNOTS', (gx, gy, gr) => {
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    ctx.lineWidth = gr * 0.11;
    ctx.strokeStyle = '#3fae62';
    ctx.beginPath(); ctx.arc(gx, gy, gr * 0.9, a0 + (a1 - a0) * 0.22, a0 + (a1 - a0) * 0.68); ctx.stroke();
    ctx.strokeStyle = '#e8c85a';
    ctx.beginPath(); ctx.arc(gx, gy, gr * 0.9, a0 + (a1 - a0) * 0.68, a0 + (a1 - a0) * 0.9); ctx.stroke();
    ctx.strokeStyle = '#e4572e';
    ctx.beginPath(); ctx.arc(gx, gy, gr * 0.9, a0 + (a1 - a0) * 0.9, a1); ctx.stroke();
    arcTicks(ctx, gx, gy, gr, a0, a1, 12, ['0', '', '40', '', '80', '', '120', '', '160']);
    const frac = Math.min(1, speedKnots / 180);
    needle(ctx, gx, gy, gr, a0 + (a1 - a0) * frac);
    text(ctx, `${Math.round(speedKnots)}`, gx, gy + gr * 0.34, gr * 0.3, CREAM, 'center');
  });

  // Altimeter: long needle hundreds of feet, window for thousands.
  drawGauge(ctx, startX + r * 2.25, cy, r, 'ALT FT', (gx, gy, gr) => {
    arcTicks(ctx, gx, gy, gr, -Math.PI / 2, Math.PI * 1.5, 10,
      ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '']);
    needle(ctx, gx, gy, gr, -Math.PI / 2 + (altFeet % 1000) / 1000 * Math.PI * 2);
    needle(ctx, gx, gy, gr * 0.62, -Math.PI / 2 + (altFeet % 10000) / 10000 * Math.PI * 2, '#9fd8e8');
    ctx.fillStyle = '#0d1120';
    ctx.strokeStyle = 'rgba(255,196,84,0.6)'; ctx.lineWidth = 1;
    ctx.fillRect(gx - gr * 0.42, gy + gr * 0.18, gr * 0.84, gr * 0.3);
    ctx.strokeRect(gx - gr * 0.42, gy + gr * 0.18, gr * 0.84, gr * 0.3);
    text(ctx, `${Math.round(altFeet)}`, gx, gy + gr * 0.33, gr * 0.26, CREAM, 'center');
  });

  // Attitude indicator: sky/ground ball that rolls and pitches against the fixed wings.
  drawGauge(ctx, startX + r * 4.5, cy, r, 'ATTITUDE', (gx, gy, gr) => {
    ctx.save();
    ctx.beginPath(); ctx.arc(gx, gy, gr * 0.94, 0, 6.284); ctx.clip();
    ctx.translate(gx, gy); ctx.rotate(-plane.roll);
    const pitchPx = plane.pitch * gr * 1.15;
    ctx.fillStyle = '#4a7fa5'; ctx.fillRect(-gr, -gr + pitchPx, gr * 2, gr);
    ctx.fillStyle = '#7a5a3c'; ctx.fillRect(-gr, pitchPx, gr * 2, gr);
    ctx.fillStyle = CREAM; ctx.fillRect(-gr, pitchPx - 1.2, gr * 2, 2.4);
    ctx.strokeStyle = 'rgba(255,243,220,0.75)'; ctx.lineWidth = 1.4;
    for (const off of [-0.42, -0.21, 0.21, 0.42]) {
      ctx.beginPath();
      ctx.moveTo(-gr * 0.3, pitchPx + off * gr);
      ctx.lineTo(gr * 0.3, pitchPx + off * gr);
      ctx.stroke();
    }
    ctx.restore();
    // Fixed aircraft symbol.
    ctx.strokeStyle = AMBER; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx - gr * 0.62, gy); ctx.lineTo(gx - gr * 0.18, gy); ctx.lineTo(gx - gr * 0.18, gy + gr * 0.14);
    ctx.moveTo(gx + gr * 0.62, gy); ctx.lineTo(gx + gr * 0.18, gy); ctx.lineTo(gx + gr * 0.18, gy + gr * 0.14);
    ctx.stroke();
    ctx.fillStyle = AMBER;
    ctx.beginPath(); ctx.arc(gx, gy, 3.2, 0, 6.284); ctx.fill();
  });

  // RPM with the red arc.
  drawGauge(ctx, startX + r * 6.75, cy, r, 'RPM x100', (gx, gy, gr) => {
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    ctx.lineWidth = gr * 0.11; ctx.strokeStyle = '#e4572e';
    ctx.beginPath(); ctx.arc(gx, gy, gr * 0.9, a0 + (a1 - a0) * 0.86, a1); ctx.stroke();
    arcTicks(ctx, gx, gy, gr, a0, a1, 10, ['0', '', '10', '', '20', '', '30']);
    const rpm = plane.fuel > 0 ? 6 + plane.throttle * 24 : 0;
    needle(ctx, gx, gy, gr, a0 + (a1 - a0) * Math.min(1, rpm / 32));
  });

  // Left cluster: throttle quadrant, fuel and damage bars.
  const lx = 34;
  text(ctx, 'THR', lx + 12, y + 20, 11, AMBER, 'center');
  ctx.fillStyle = '#0d1120';
  ctx.strokeStyle = 'rgba(255,196,84,0.5)';
  ctx.fillRect(lx, y + 30, 24, panelH - 52);
  ctx.strokeRect(lx, y + 30, 24, panelH - 52);
  const thrH = (panelH - 52) * plane.throttle;
  ctx.fillStyle = AMBER;
  ctx.fillRect(lx + 3, y + 30 + (panelH - 52) - thrH, 18, thrH);
  text(ctx, `${Math.round(plane.throttle * 100)}%`, lx + 12, cam.h - 12, 11.5, CREAM, 'center');

  const bar = (bx, by, bw, label, frac, colour, value) => {
    text(ctx, label, bx, by - 9, 11, AMBER, 'left');
    text(ctx, value, bx + bw, by - 9, 11.5, CREAM, 'right');
    ctx.fillStyle = '#0d1120'; ctx.fillRect(bx, by, bw, 11);
    ctx.strokeStyle = 'rgba(255,196,84,0.45)'; ctx.strokeRect(bx, by, bw, 11);
    ctx.fillStyle = colour;
    ctx.fillRect(bx + 1.5, by + 1.5, (bw - 3) * Math.max(0, Math.min(1, frac)), 8);
  };
  const barX = lx + 52, barW = Math.max(120, cam.cx - r * 5.6 - barX);
  bar(barX, y + 34, barW, 'FUEL', plane.fuel / 100,
    plane.fuel < 22 ? '#e4572e' : '#e8c85a', `${Math.round(plane.fuel)}%`);
  bar(barX, y + 72, barW, 'DAMAGE', plane.damage / 100,
    plane.damage > 55 ? '#e4572e' : '#8fa3b8', `${Math.round(plane.damage)}%`);
  text(ctx, plane.flaps ? `FLAPS ${plane.flaps}/2 · F` : 'FLAPS UP · F', barX, y + 104, 12, CREAM, 'left');

  // Right cluster: wind, vertical speed, height above ground.
  const rx = cam.w - 34;
  const windDeg = Math.round(((plane.windDir * 180 / Math.PI) % 360 + 360) % 360);
  text(ctx, 'WIND', rx, y + 20, 11, AMBER, 'right');
  text(ctx, `${String(windDeg).padStart(3, '0')}° / ${Math.round(plane.windSpeed * KNOTS)} kt`,
    rx, y + 40, 15, CREAM, 'right');
  const vsFpm = Math.round(plane.verticalSpeed * FEET * 60 / 50) * 50;
  text(ctx, 'VERT SPEED', rx, y + 64, 11, AMBER, 'right');
  text(ctx, `${vsFpm > 0 ? '+' : ''}${vsFpm} fpm`, rx, y + 84,
    15, vsFpm < -650 ? '#ff8a70' : CREAM, 'right');
  const agl = Math.max(0, heightAboveGround(plane) * FEET);
  text(ctx, `AGL ${Math.round(agl)} ft`, rx, y + 108, 13,
    agl < 260 && !plane.onGround ? '#ffb08a' : 'rgba(255,243,220,0.8)', 'right');
  void mission;
}

function drawWarnings(ctx, cam, plane, time) {
  const warnings = [];
  if (plane.stalled) warnings.push(['STALL — nose down, add power', '#ff5a44']);
  if (plane.fuel < 18 && plane.fuel > 0) warnings.push(['LOW FUEL', '#ffb04a']);
  if (plane.fuel <= 0) warnings.push(['ENGINE STARVED — glide to the strip', '#ff5a44']);
  if (plane.damage > 60) warnings.push(['AIRFRAME DAMAGED', '#ffb04a']);
  warnings.forEach(([label, colour], i) => {
    if (label.startsWith('STALL') && Math.sin(time * 9) < -0.25) return;
    ctx.font = '800 17px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 34;
    const x = cam.cx - w / 2, y = 196 + i * 40;
    ctx.fillStyle = 'rgba(60,16,12,0.82)';
    ctx.strokeStyle = colour; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.rect(x, y, w, 32); ctx.fill(); ctx.stroke();
    text(ctx, label, cam.cx, y + 16, 17, colour, 'center', 800);
  });
}

/** The full HUD over the flying view. */
export function drawHud(ctx, cam, plane, mission, time, elapsed) {
  // Soft vignette to seat the frame.
  const vignette = ctx.createRadialGradient(cam.cx, cam.cy, cam.h * 0.42, cam.cx, cam.cy, cam.h * 0.95);
  vignette.addColorStop(0, 'rgba(8,10,20,0)');
  vignette.addColorStop(1, 'rgba(8,10,20,0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, cam.w, cam.h);

  drawMissionCard(ctx, cam, mission, elapsed);
  drawCompassStrip(ctx, cam, plane);
  const tapeY = cam.h * 0.2, tapeH = Math.min(300, cam.h * 0.42);
  drawTape(ctx, 16, tapeY, tapeH, plane.y * FEET, 200, 'ALT', 'FEET', AMBER);
  drawTape(ctx, cam.w - 102, tapeY, tapeH, plane.speed * KNOTS, 20, 'SPD', 'KNOTS', '#9fd8e8');
  drawObjectiveMarker(ctx, cam, plane, mission);
  drawInstrumentPanel(ctx, cam, plane, mission);
  drawWarnings(ctx, cam, plane, time);

  if (mission.banner && time < mission.bannerUntil) {
    ctx.font = '800 24px system-ui, sans-serif';
    const w = ctx.measureText(mission.banner).width + 48;
    panelBox(ctx, cam.cx - w / 2, 138, w, 44, 11);
    text(ctx, mission.banner, cam.cx, 160, 24, CREAM, 'center', 800);
  }
}

/** Title / briefing card over the live valley (the game behind it is already flying). */
export function drawBriefingOverlay(ctx, cam, mission) {
  const w = Math.min(560, cam.w * 0.52), h = 372;
  const x = cam.w * 0.055, y = cam.h * 0.16;
  panelBox(ctx, x, y, w, h, 16);
  text(ctx, 'DAWNPOST FJORD', x + 30, y + 44, 34, CREAM, 'left', 800);
  text(ctx, 'The alpine mail run, first light', x + 30, y + 78, 17, AMBER, 'left', 600);
  const legs = [
    ['1 · Mail rings', 'Thread six glowing rings climbing the valley.'],
    ['2 · Parcel drop', 'Drop a parcel on the village green — X to release.'],
    ['3 · Lakeside landing', 'Grease it onto runway 36 before the fuel runs dry.'],
  ];
  legs.forEach(([title, body], i) => {
    const ly = y + 122 + i * 52;
    text(ctx, title, x + 30, ly, 18, i === mission.leg ? AMBER : CREAM, 'left');
    text(ctx, body, x + 30, ly + 22, 14, 'rgba(255,243,220,0.82)', 'left', 500);
  });
  text(ctx, 'Arrows / WASD fly · Shift/Ctrl throttle · mouse steers · wheel power',
    x + 30, y + h - 76, 13.5, 'rgba(255,243,220,0.85)', 'left', 600);
  text(ctx, 'F flaps · B brakes · C camera · P pause · M mute',
    x + 30, y + h - 54, 13.5, 'rgba(255,243,220,0.85)', 'left', 600);
  text(ctx, 'Press Enter to fly', x + w - 30, y + h - 24, 17, AMBER, 'right', 800);
}

/** Crash / completion card. */
export function drawResultOverlay(ctx, cam, plane, mission, elapsed) {
  const crashed = plane.crashed;
  const w = Math.min(540, cam.w * 0.5), h = 300;
  const x = cam.cx - w / 2, y = cam.h * 0.2;
  panelBox(ctx, x, y, w, h, 16);
  text(ctx, crashed ? 'DOWN IN THE FJORD' : 'MAIL DELIVERED', cam.cx, y + 52, 34,
    crashed ? '#ff8a70' : CREAM, 'center', 800);
  const mins = Math.floor(elapsed / 60), secs = Math.floor(elapsed % 60);
  const rows = [
    ['Rings threaded', `${mission.ringsCleared} / 6`],
    ['Parcels delivered', `${mission.parcelsDelivered} / 1`],
    ['Landing', mission.landingGrade || (crashed ? '—' : 'still rolling')],
    ['Fuel remaining', `${Math.round(plane.fuel)}%`],
    ['Airframe damage', `${Math.round(plane.damage)}%`],
    ['Time', `${mins}:${String(secs).padStart(2, '0')}`],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 98 + i * 27;
    text(ctx, label, x + 42, ry, 15, 'rgba(255,243,220,0.8)', 'left', 600);
    text(ctx, value, x + w - 42, ry, 15, CREAM, 'right');
  });
  text(ctx, `SCORE ${mission.score}`, cam.cx, y + h - 52, 26, AMBER, 'center', 800);
  text(ctx, 'Press Enter to fly the dawn run again', cam.cx, y + h - 24, 14.5,
    'rgba(255,243,220,0.85)', 'center', 600);
}

export function drawPausedOverlay(ctx, cam) {
  panelBox(ctx, cam.cx - 190, cam.h * 0.3, 380, 120, 14);
  text(ctx, 'PAUSED', cam.cx, cam.h * 0.3 + 42, 30, CREAM, 'center', 800);
  text(ctx, 'P to resume · R to restart the run', cam.cx, cam.h * 0.3 + 82, 15,
    'rgba(255,243,220,0.85)', 'center', 600);
}
