// Drawing the dawn fjord: gradient sky with a low sun and snow-peak silhouettes, a
// projected heightfield mesh (lake, meadow, pine forest, rock, snow), the village with
// lit windows, the dirt strip with edge lights, glowing mail rings and the drop zone.
// Everything is painter-sorted far to near; there are no image assets.

import {
  terrainHeight, surfaceKind, valueNoise, pinesNear, villageHouses, dawnClouds,
  MAIL_RINGS, DROP_ZONE, RUNWAY, VILLAGE, riverCentreX, lerp,
} from './fjord-terrain.js';
import { project } from './projection-camera.js';

const HOUSES = villageHouses();
const CLOUDS = dawnClouds();
const HAZE = [232, 178, 158];

function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
function css(c, alpha = 1) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`; }
function fogged(color, depth) { return mix(color, HAZE, (1 - Math.exp(-depth / 4600)) * 0.82); }

const SURFACE_COLOURS = {
  water: [34, 102, 142], shore: [198, 174, 128], meadow: [92, 142, 70],
  forest: [36, 84, 52], rock: [104, 100, 112], snow: [246, 240, 242], runway: [128, 106, 84],
};

export function drawSky(ctx, cam, plane, time) {
  const { w, h } = cam;
  const horizonY = cam.cy + Math.tan(cam.pitch) * cam.focal;
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
  sky.addColorStop(0, '#232c52');
  sky.addColorStop(0.45, '#5d5f8e');
  sky.addColorStop(0.78, '#d98a6d');
  sky.addColorStop(1, '#f7c489');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Fading stars up high.
  ctx.fillStyle = 'rgba(255,244,220,0.55)';
  for (let i = 0; i < 70; i += 1) {
    const sx = ((i * 173.3 + cam.yaw * -420) % w + w) % w;
    const sy = (i * 61.7) % (h * 0.3);
    ctx.globalAlpha = 0.5 * (1 - sy / (h * 0.3));
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;

  // The sun, just clearing the eastern ridge; it slides across the sky as you turn.
  const sunAzimuth = 1.72;
  const rel = Math.atan2(Math.sin(sunAzimuth - cam.yaw), Math.cos(sunAzimuth - cam.yaw));
  if (Math.abs(rel) < 1.25) {
    const sunX = cam.cx + Math.tan(rel) * cam.focal;
    const sunY = horizonY - h * 0.085;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, h * 0.55);
    glow.addColorStop(0, 'rgba(255,226,160,0.95)');
    glow.addColorStop(0.12, 'rgba(255,190,120,0.55)');
    glow.addColorStop(1, 'rgba(255,170,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath(); ctx.arc(sunX, sunY, h * 0.032, 0, 6.284);
    ctx.fillStyle = '#fff0c8'; ctx.fill();
  }

  // Two silhouette ranges on the horizon, parallaxed by heading.
  for (const layer of [{ lift: 0.16, colour: 'rgba(96,92,138,0.75)', seed: 3.1 },
    { lift: 0.1, colour: 'rgba(70,72,112,0.85)', seed: 7.7 }]) {
    ctx.beginPath();
    ctx.moveTo(-4, horizonY + 4);
    for (let sx = -4; sx <= w + 24; sx += 24) {
      const ridge = valueNoise((sx + cam.yaw * 900) * 0.9, layer.seed * 100, 190);
      const peak = valueNoise((sx + cam.yaw * 900) * 2.2, layer.seed * 57, 90);
      ctx.lineTo(sx, horizonY - h * layer.lift * (0.35 + ridge * 0.85 + peak * 0.35));
    }
    ctx.lineTo(w + 4, horizonY + 4);
    ctx.closePath();
    ctx.fillStyle = layer.colour;
    ctx.fill();
  }

  // A skein of geese crossing the dawn, for life.
  ctx.strokeStyle = 'rgba(40,38,64,0.8)';
  ctx.lineWidth = 1.8;
  const flockX = ((time * 26) % (w + 420)) - 210;
  const flockY = h * 0.2 + Math.sin(time * 0.7) * 12;
  for (let i = 0; i < 7; i += 1) {
    const bx = flockX + (i % 2 ? i * 17 : -i * 17);
    const by = flockY + Math.abs(i - 3) * 7 + Math.sin(time * 6 + i) * 2.4;
    ctx.beginPath();
    ctx.moveTo(bx - 8, by - 3); ctx.lineTo(bx, by + 2); ctx.lineTo(bx + 8, by - 3);
    ctx.stroke();
  }
  void plane;
}

export function drawTerrainMesh(ctx, cam, time) {
  const rows = [];
  let d = 12;
  while (d < 5600) { rows.push(d); d *= 1.135; }
  const cols = 45;
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
  const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
  const grid = rows.map((dist) => {
    const row = [];
    for (let c = 0; c < cols; c += 1) {
      const side = (c / (cols - 1) * 2 - 1) * 1.42 * dist;
      const x = cam.x + fx * dist + rx * side;
      const z = cam.z + fz * dist + rz * side;
      const y = terrainHeight(x, z);
      row.push({ x, y, z, dist, screen: project(cam, x, y, z) });
    }
    return row;
  });

  for (let r = grid.length - 2; r >= 0; r -= 1) {
    for (let c = 0; c < cols - 1; c += 1) {
      const a = grid[r][c], b = grid[r][c + 1], e = grid[r + 1][c + 1], f = grid[r + 1][c];
      if (!a.screen || !b.screen || !e.screen || !f.screen) continue;
      const midX = (a.x + e.x) / 2, midZ = (a.z + e.z) / 2;
      const midY = (a.y + b.y + e.y + f.y) / 4;
      const kind = surfaceKind(midX, midZ, midY);
      let colour = SURFACE_COLOURS[kind].slice();
      const variation = valueNoise(midX, midZ, 150) - 0.5;
      colour = colour.map((v) => v * (1 + variation * 0.3));
      if (kind === 'meadow') {
        // Patchwork fields on the valley floor: gold, fresh green, ploughed brown.
        const field = valueNoise(midX, midZ, 330);
        if (field > 0.66) colour = mix(colour, [196, 164, 92], 0.55);
        else if (field < 0.3) colour = mix(colour, [70, 128, 62], 0.5);
      }
      // Dawn light from the east: east-facing slopes warm, west faces cool in shade.
      const eastSlope = (b.y - a.y) / Math.max(20, rows[r] * 0.08);
      const shade = Math.max(-0.42, Math.min(0.48, -eastSlope * 0.22));
      colour = colour.map((v, i) => v * (1 + shade) + (shade > 0 && i === 0 ? shade * 46 : 0));
      if (kind === 'water') {
        const glitter = Math.max(0, Math.sin(midX * 0.11 + time * 1.7) * Math.sin(midZ * 0.07 - time * 1.1));
        colour = mix(colour, [255, 196, 140], glitter * 0.18);
        colour = mix(colour, [96, 164, 192], 0.3);
      }
      if (kind === 'snow') colour = mix(colour, [255, 205, 190], 0.3);
      ctx.beginPath();
      ctx.moveTo(a.screen.x, a.screen.y);
      ctx.lineTo(b.screen.x, b.screen.y);
      ctx.lineTo(e.screen.x, e.screen.y);
      ctx.lineTo(f.screen.x, f.screen.y);
      ctx.closePath();
      ctx.fillStyle = css(fogged(colour, kind === 'water' ? a.dist * 0.42 : a.dist));
      ctx.fill();
    }
  }
}

function drawBox(ctx, cam, cx, baseY, cz, w, hgt, d, wall, roof) {
  const corners = [];
  for (const [ox, oy, oz] of [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1],
    [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]]) {
    corners.push(project(cam, cx + ox * w / 2, baseY + oy * hgt, cz + oz * d / 2));
  }
  if (corners.some((p) => !p)) return null;
  const face = (idx, colour) => {
    ctx.beginPath();
    idx.forEach((i, k) => (k ? ctx.lineTo(corners[i].x, corners[i].y) : ctx.moveTo(corners[i].x, corners[i].y)));
    ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
  };
  const depth = corners[0].depth;
  face([0, 1, 5, 4], css(fogged(wall.map((v) => v * 0.82), depth)));
  face([1, 2, 6, 5], css(fogged(wall, depth)));
  face([3, 2, 6, 7], css(fogged(wall.map((v) => v * 0.92), depth)));
  // Pitched roof: two slabs meeting over the middle.
  const ridgeL = project(cam, cx - w / 2 - 1.5, baseY + hgt + hgt * 0.52, cz);
  const ridgeR = project(cam, cx + w / 2 + 1.5, baseY + hgt + hgt * 0.52, cz);
  if (ridgeL && ridgeR) {
    const slab = (pts, colour) => {
      ctx.beginPath();
      pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath(); ctx.fillStyle = colour; ctx.fill();
    };
    slab([corners[4], corners[5], ridgeR, ridgeL], css(fogged(roof, depth)));
    slab([corners[7], corners[6], ridgeR, ridgeL], css(fogged(roof.map((v) => v * 0.86), depth)));
    slab([corners[5], corners[6], ridgeR], css(fogged(wall.map((v) => v * 0.96), depth)));
  }
  return corners;
}

export function drawVillage(ctx, cam, time) {
  const sorted = HOUSES.map((house) => ({ house, p: project(cam, house.x, house.h, house.z) }))
    .filter((e) => e.p && e.p.depth < 3400)
    .sort((a, b) => b.p.depth - a.p.depth);
  const walls = [[214, 196, 168], [186, 120, 92], [150, 168, 176], [226, 214, 190], [172, 96, 84]];
  for (const { house } of sorted) {
    const wall = walls[Math.floor(house.wallTone * walls.length) % walls.length];
    const corners = drawBox(ctx, cam, house.x, house.h, house.z, house.w, 9 + house.roof, house.d,
      wall, [96, 62, 58]);
    if (corners && house.lit) {
      // Lit dawn windows on the south face.
      const flicker = 0.85 + 0.15 * Math.sin(time * 3 + house.x);
      ctx.fillStyle = `rgba(255,196,96,${0.9 * flicker})`;
      for (let i = 0; i < 3; i += 1) {
        const t = 0.22 + i * 0.28;
        const wx = lerp(corners[0].x, corners[1].x, t);
        const wy = lerp(lerp(corners[0].y, corners[4].y, 0.45), lerp(corners[1].y, corners[5].y, 0.45), t);
        const s = Math.max(1.4, corners[0].scale * 1.7);
        ctx.fillRect(wx - s / 2, wy - s / 2, s, s * 1.25);
      }
    }
  }
  // Church spire, the village landmark.
  const spireBase = project(cam, VILLAGE.x + 40, 32, VILLAGE.z + 60);
  const spireTop = project(cam, VILLAGE.x + 40, 86, VILLAGE.z + 60);
  if (spireBase && spireTop && spireBase.depth < 3400) {
    drawBox(ctx, cam, VILLAGE.x + 40, 32, VILLAGE.z + 60, 20, 22, 30, [232, 226, 210], [84, 76, 92]);
    ctx.beginPath();
    ctx.moveTo(spireBase.x - 7 * spireBase.scale, spireBase.y - 22 * spireBase.scale);
    ctx.lineTo(spireTop.x, spireTop.y);
    ctx.lineTo(spireBase.x + 7 * spireBase.scale, spireBase.y - 22 * spireBase.scale);
    ctx.closePath();
    ctx.fillStyle = css(fogged([70, 66, 88], spireBase.depth));
    ctx.fill();
  }
}

export function drawPineForest(ctx, cam, plane) {
  const trees = pinesNear(plane.x, plane.z, 1450)
    .map((tree) => ({ tree, base: project(cam, tree.x, tree.h, tree.z) }))
    .filter((e) => e.base && e.base.depth > 24 && e.base.depth < 1750
      && e.base.x > -80 && e.base.x < cam.w + 80 && e.base.y > -60 && e.base.y < cam.h + 90)
    .sort((a, b) => b.base.depth - a.base.depth)
    .slice(-850); // nearest 850 pines; the mesh carries the far forest colour
  for (const { tree, base } of trees) {
    const s = base.scale;
    const heightPx = tree.size * s;
    if (heightPx < 3) continue;
    const green = fogged(mix([26, 66, 40], [58, 112, 62], tree.tone), base.depth);
    ctx.fillStyle = css(fogged([92, 64, 44], base.depth));
    ctx.fillRect(base.x - 0.5 * s, base.y - heightPx * 0.16, Math.max(1, s), heightPx * 0.16);
    ctx.fillStyle = css(green);
    for (let tier = 0; tier < 3; tier += 1) {
      const tierBase = base.y - heightPx * (0.1 + tier * 0.27);
      const halfWidth = tree.size * 0.3 * s * (1 - tier * 0.26);
      ctx.beginPath();
      ctx.moveTo(base.x - halfWidth, tierBase);
      ctx.lineTo(base.x, tierBase - heightPx * 0.42);
      ctx.lineTo(base.x + halfWidth, tierBase);
      ctx.closePath(); ctx.fill();
    }
    // Dawn rim light on the east edge.
    ctx.strokeStyle = 'rgba(255,190,130,0.35)';
    ctx.lineWidth = Math.max(1, s * 0.35);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y - heightPx * 0.94);
    ctx.lineTo(base.x + tree.size * 0.16 * s, base.y - heightPx * 0.34);
    ctx.stroke();
  }
}

export function drawRiverRibbon(ctx, cam, plane, time) {
  // The river as a projected ribbon over the mesh, from behind the plane to the lake.
  let prev = null;
  for (let z = plane.z - 500; z < plane.z + 3800; z += 110) {
    const x = riverCentreX(z);
    const y = terrainHeight(x, z);
    if (y > 90) { prev = null; continue; }
    const left = project(cam, x - 15, y + 1.2, z);
    const right = project(cam, x + 15, y + 1.2, z);
    if (!left || !right) { prev = null; continue; }
    if (prev) {
      const shimmer = 0.5 + 0.5 * Math.sin(z * 0.02 - time * 2.2);
      ctx.beginPath();
      ctx.moveTo(prev.left.x, prev.left.y);
      ctx.lineTo(prev.right.x, prev.right.y);
      ctx.lineTo(right.x, right.y);
      ctx.lineTo(left.x, left.y);
      ctx.closePath();
      ctx.fillStyle = css(fogged(mix([38, 106, 146], [120, 180, 198], shimmer * 0.4), left.depth));
      ctx.fill();
    }
    prev = { left, right };
  }
}

export function drawRunwayStrip(ctx, cam, time) {
  const half = RUNWAY.width / 2;
  const corners = [
    project(cam, RUNWAY.x - half, RUNWAY.altitude, RUNWAY.z0),
    project(cam, RUNWAY.x + half, RUNWAY.altitude, RUNWAY.z0),
    project(cam, RUNWAY.x + half, RUNWAY.altitude, RUNWAY.z1),
    project(cam, RUNWAY.x - half, RUNWAY.altitude, RUNWAY.z1),
  ];
  if (corners.some((p) => !p)) return;
  ctx.beginPath();
  corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = css(fogged([122, 102, 80], corners[0].depth));
  ctx.fill();
  ctx.strokeStyle = 'rgba(250,240,220,0.85)';
  ctx.lineWidth = Math.max(1.2, corners[0].scale * 0.7);
  ctx.stroke();

  // Threshold piano keys and centreline dashes.
  ctx.fillStyle = 'rgba(252,248,238,0.92)';
  for (let i = 0; i < 6; i += 1) {
    const x = RUNWAY.x - half + 5 + i * (RUNWAY.width - 10) / 5;
    const a = project(cam, x, RUNWAY.altitude + 0.2, RUNWAY.z0 + 8);
    const b = project(cam, x, RUNWAY.altitude + 0.2, RUNWAY.z0 + 52);
    if (a && b) {
      ctx.lineWidth = Math.max(1.5, a.scale * 2.4);
      ctx.strokeStyle = 'rgba(252,248,238,0.92)';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  for (let z = RUNWAY.z0 + 90; z < RUNWAY.z1 - 60; z += 92) {
    const a = project(cam, RUNWAY.x, RUNWAY.altitude + 0.2, z);
    const b = project(cam, RUNWAY.x, RUNWAY.altitude + 0.2, z + 42);
    if (a && b) {
      ctx.lineWidth = Math.max(1.2, a.scale * 1.5);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  // Runway number, readable on approach.
  const num = project(cam, RUNWAY.x, RUNWAY.altitude + 0.4, RUNWAY.z0 + 118);
  if (num && num.depth < 2600) {
    ctx.save();
    ctx.translate(num.x, num.y);
    ctx.scale(1, 0.42);
    ctx.font = `700 ${Math.max(9, num.scale * 30)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(252,248,238,0.95)';
    ctx.fillText('36', 0, 0);
    ctx.restore();
  }
  // Edge lights, glowing in the dawn gloom, plus green threshold lights.
  for (let z = RUNWAY.z0; z <= RUNWAY.z1; z += 92) {
    for (const side of [-1, 1]) {
      const p = project(cam, RUNWAY.x + side * (half + 3), RUNWAY.altitude + 1, z);
      if (!p) continue;
      const r = Math.max(1.6, p.scale * 1.5);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
      glow.addColorStop(0, 'rgba(255,214,140,0.95)');
      glow.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 4, 0, 6.284); ctx.fill();
    }
  }
  for (let i = 0; i < 5; i += 1) {
    const p = project(cam, RUNWAY.x - half + i * RUNWAY.width / 4, RUNWAY.altitude + 1, RUNWAY.z0 - 4);
    if (!p) continue;
    ctx.fillStyle = '#57e389';
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.8, p.scale * 1.6), 0, 6.284); ctx.fill();
  }
  // Hangar, fuel drums and a windsock beside the threshold.
  drawBox(ctx, cam, RUNWAY.x + 96, RUNWAY.altitude, RUNWAY.z0 + 130, 44, 17, 58, [148, 92, 70], [92, 70, 66]);
  const sockBase = project(cam, RUNWAY.x + 52, RUNWAY.altitude, RUNWAY.z0 + 40);
  const sockTop = project(cam, RUNWAY.x + 52, RUNWAY.altitude + 13, RUNWAY.z0 + 40);
  if (sockBase && sockTop) {
    ctx.strokeStyle = 'rgba(240,240,235,0.9)';
    ctx.lineWidth = Math.max(1.2, sockBase.scale * 0.5);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const flap = Math.sin(time * 5) * 3 * sockTop.scale;
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath();
    ctx.moveTo(sockTop.x, sockTop.y - 2.2 * sockTop.scale);
    ctx.lineTo(sockTop.x + 11 * sockTop.scale, sockTop.y + flap);
    ctx.lineTo(sockTop.x, sockTop.y + 2.2 * sockTop.scale);
    ctx.closePath(); ctx.fill();
  }
}

export function drawMailRings(ctx, cam, mission, time) {
  MAIL_RINGS.forEach((ring, index) => {
    const centre = project(cam, ring.x, ring.y, ring.z);
    if (!centre || centre.depth > 4200) return;
    const active = mission.leg === 0 && index === mission.ringIndex;
    const cleared = mission.leg > 0 || index < mission.ringIndex;
    if (cleared && !active) return;
    if (mission.leg === 0 && index > mission.ringIndex + 1) return; // active + next only
    const pulse = active ? 1 + Math.sin(time * 3.4) * 0.035 : 1;
    // Circle points in the plane facing the approaching pilot (tilted with the route).
    const points = [];
    for (let i = 0; i <= 36; i += 1) {
      const a = i / 36 * Math.PI * 2;
      const p = project(cam,
        ring.x + Math.cos(a) * ring.radius * pulse,
        ring.y + Math.sin(a) * ring.radius * pulse,
        ring.z + Math.sin(a) * ring.radius * 0.16);
      if (p) points.push(p);
    }
    if (points.length < 8) return;
    const trace = () => {
      ctx.beginPath();
      points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
    };
    if (active) {
      // Light pillar to the ground so the next ring is findable from anywhere.
      const ground = project(cam, ring.x, terrainHeight(ring.x, ring.z), ring.z);
      if (ground) {
        const pillar = ctx.createLinearGradient(0, centre.y, 0, ground.y);
        pillar.addColorStop(0, 'rgba(255,196,84,0.34)');
        pillar.addColorStop(1, 'rgba(255,196,84,0)');
        ctx.fillStyle = pillar;
        const wHalf = Math.max(3, centre.scale * 7);
        ctx.fillRect(centre.x - wHalf, centre.y, wHalf * 2, ground.y - centre.y);
      }
      trace();
      ctx.strokeStyle = 'rgba(255,170,60,0.4)';
      ctx.lineWidth = Math.max(6, centre.scale * 9);
      ctx.stroke();
    }
    trace();
    ctx.strokeStyle = active ? '#ffc454' : 'rgba(255,196,110,0.55)';
    ctx.lineWidth = Math.max(2.4, centre.scale * (active ? 3.4 : 2));
    ctx.stroke();
    trace();
    ctx.strokeStyle = active ? 'rgba(255,246,220,0.95)' : 'rgba(255,240,214,0.5)';
    ctx.lineWidth = Math.max(1, centre.scale * 1.1);
    ctx.stroke();
    // Beacon bulbs around the active ring.
    if (active) {
      for (let i = 0; i < 8; i += 1) {
        const a = i / 8 * Math.PI * 2 + time * 0.9;
        const p = project(cam, ring.x + Math.cos(a) * ring.radius,
          ring.y + Math.sin(a) * ring.radius, ring.z);
        if (!p) continue;
        ctx.fillStyle = '#fff3cf';
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, centre.scale * 2.2), 0, 6.284); ctx.fill();
      }
      ctx.font = `700 ${Math.max(12, centre.scale * 17)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(30,24,18,0.55)';
      const label = `${index + 1}`;
      ctx.fillText(label, centre.x + 1.5, centre.y - ring.radius * centre.scale - 8 + 1.5);
      ctx.fillStyle = '#ffe9b8';
      ctx.fillText(label, centre.x, centre.y - ring.radius * centre.scale - 8);
    }
  });
}

export function drawDropZone(ctx, cam, mission, time) {
  if (mission.leg !== 1) return;
  const points = [];
  for (let i = 0; i <= 40; i += 1) {
    const a = i / 40 * Math.PI * 2;
    const x = DROP_ZONE.x + Math.cos(a) * DROP_ZONE.radius;
    const z = DROP_ZONE.z + Math.sin(a) * DROP_ZONE.radius;
    const p = project(cam, x, terrainHeight(x, z) + 1.5, z);
    if (p) points.push(p);
  }
  if (points.length < 10) return;
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,196,84,0.16)';
  ctx.fill();
  ctx.strokeStyle = '#ffc454';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -time * 30;
  ctx.stroke();
  ctx.setLineDash([]);
  const centre = project(cam, DROP_ZONE.x, 40, DROP_ZONE.z);
  if (centre) {
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText('DROP ZONE — X', centre.x, centre.y);
  }
}

export function drawFallingParcels(ctx, cam, mission) {
  for (const parcel of mission.fallingParcels) {
    const p = project(cam, parcel.x, parcel.y, parcel.z);
    if (!p) continue;
    const s = Math.max(0.35, p.scale);
    ctx.strokeStyle = 'rgba(250,246,238,0.9)';
    ctx.lineWidth = Math.max(1, s * 0.4);
    ctx.beginPath();
    ctx.moveTo(p.x - 7 * s, p.y - 9 * s); ctx.lineTo(p.x, p.y);
    ctx.moveTo(p.x + 7 * s, p.y - 9 * s); ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y - 9 * s, 8 * s, Math.PI, 0);
    ctx.fillStyle = '#e4572e';
    ctx.fill();
    ctx.fillStyle = '#b9824e';
    ctx.fillRect(p.x - 2.6 * s, p.y, 5.2 * s, 4.6 * s);
    ctx.strokeStyle = 'rgba(90,58,30,0.8)';
    ctx.strokeRect(p.x - 2.6 * s, p.y, 5.2 * s, 4.6 * s);
  }
}

export function drawDawnClouds(ctx, cam, time) {
  const sorted = CLOUDS.map((cloud) => ({
    cloud,
    p: project(cam, cloud.x + Math.sin(time * 0.01 + cloud.z) * 30, cloud.y, cloud.z),
  })).filter((e) => e.p && e.p.depth < 7000).sort((a, b) => b.p.depth - a.p.depth);
  for (const { cloud, p } of sorted) {
    const wHalf = cloud.size * p.scale * 0.5;
    if (wHalf < 14) continue;
    const alpha = Math.max(0.1, 0.5 - p.depth / 14000);
    for (let puff = 0; puff < 5; puff += 1) {
      const px = p.x + (puff - 2) * wHalf * 0.42;
      const py = p.y + Math.sin(puff * 2.1 + cloud.tone * 9) * wHalf * 0.08;
      const pr = wHalf * (0.34 - Math.abs(puff - 2) * 0.055);
      const grad = ctx.createRadialGradient(px, py - pr * 0.3, pr * 0.1, px, py, pr);
      grad.addColorStop(0, `rgba(255,232,214,${alpha})`);
      grad.addColorStop(0.7, `rgba(244,190,176,${alpha * 0.75})`);
      grad.addColorStop(1, 'rgba(230,170,170,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * 0.42, 0, 0, 6.284);
      ctx.fill();
    }
  }
}

/** The whole world in painter order. */
export function drawWorld(ctx, cam, plane, mission, time) {
  drawSky(ctx, cam, plane, time);
  drawTerrainMesh(ctx, cam, time);
  drawRiverRibbon(ctx, cam, plane, time);
  drawRunwayStrip(ctx, cam, time);
  drawVillage(ctx, cam, time);
  drawPineForest(ctx, cam, plane);
  drawDropZone(ctx, cam, mission, time);
  drawMailRings(ctx, cam, mission, time);
  drawFallingParcels(ctx, cam, mission);
  drawDawnClouds(ctx, cam, time);
}
