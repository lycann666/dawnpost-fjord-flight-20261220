// Chase camera and perspective projection. The camera trails behind and above the plane,
// eased toward its heading so turns swing the world smoothly instead of snapping, and it
// never rolls with the wings — the horizon stays honest and the bank reads on the aircraft.

export function makeCamera() {
  return { x: 0, y: 320, z: -1500, yaw: 0, pitch: -0.1, focal: 800, cx: 640, cy: 360, w: 1280, h: 720 };
}

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Place the camera for this frame. mode 'chase' is the flying view; 'close' pulls in low
 * over the tail so the panel and the valley both fill the frame.
 */
export function updateCamera(cam, plane, dt, mode, viewW, viewH) {
  cam.w = viewW; cam.h = viewH;
  cam.cx = viewW / 2; cam.cy = viewH * 0.45;
  cam.focal = viewH * 1.18;
  const back = mode === 'close' ? 26 : 42;
  const up = mode === 'close' ? 7 : 9.5;
  const side = mode === 'close' ? 3.2 : 5.5;
  const targetYaw = plane.heading;
  cam.yaw += wrapAngle(targetYaw - cam.yaw) * Math.min(1, dt * 3.4);
  const targetPitch = -0.095 + plane.pitch * 0.32;
  cam.pitch += (targetPitch - cam.pitch) * Math.min(1, dt * 4.2);
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
  const rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
  const wantX = plane.x - fx * back + rx * side;
  const wantY = plane.y + up - plane.pitch * 10;
  const wantZ = plane.z - fz * back + rz * side;
  const ease = Math.min(1, dt * 7);
  cam.x += (wantX - cam.x) * ease;
  cam.y += (wantY - cam.y) * ease;
  cam.z += (wantZ - cam.z) * ease;
  // Basis vectors for projection.
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  cam.fwd = { x: fx * cp, y: sp, z: fz * cp };
  cam.right = { x: rx, y: 0, z: rz };
  // Up = fwd x right in this x-east / y-up / z-north frame.
  cam.upVec = {
    x: cam.fwd.y * cam.right.z - cam.fwd.z * cam.right.y,
    y: cam.fwd.z * cam.right.x - cam.fwd.x * cam.right.z,
    z: cam.fwd.x * cam.right.y - cam.fwd.y * cam.right.x,
  };
  return cam;
}

/** Snap the camera straight behind the plane (shot staging and restarts). */
export function snapCamera(cam, plane, mode, viewW, viewH) {
  cam.yaw = plane.heading;
  cam.pitch = -0.095 + plane.pitch * 0.32;
  cam.x = plane.x; cam.y = plane.y; cam.z = plane.z;
  return updateCamera(cam, plane, 10, mode, viewW, viewH);
}

/**
 * Project a world point. Returns {x, y, depth, scale} in screen pixels, or null when the
 * point is behind the camera. scale converts a world metre at that depth to pixels.
 */
export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const depth = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (depth < 2.5) return null;
  const side = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const lift = dx * cam.upVec.x + dy * cam.upVec.y + dz * cam.upVec.z;
  const scale = cam.focal / depth;
  return { x: cam.cx + side * scale, y: cam.cy - lift * scale, depth, scale };
}

/** Project, clamping depth so off-screen objective markers can pin to the frame edge. */
export function projectClamped(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  let depth = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  const side = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const lift = dx * cam.upVec.x + dy * cam.upVec.y + dz * cam.upVec.z;
  const behind = depth < 8;
  depth = Math.max(depth, 8);
  const scale = cam.focal / depth;
  let sx = cam.cx + side * scale;
  let sy = cam.cy - lift * scale;
  if (behind) { sx = cam.cx - (sx - cam.cx); sy = cam.h - 120; }
  const margin = 54;
  const clampedX = Math.min(cam.w - margin, Math.max(margin, sx));
  const clampedY = Math.min(cam.h - 150, Math.max(84, sy));
  return { x: clampedX, y: clampedY, depth, offFrame: behind || clampedX !== sx || clampedY !== sy };
}
