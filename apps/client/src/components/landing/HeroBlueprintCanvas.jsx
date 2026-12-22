import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/** Light enough to read as a fine pen drawing behind the headline. */
const LINE_OPACITY = 0.65;

/** Push a 3D line segment [x1,y1,z1, x2,y2,z2]. */
function seg(out, x1, y1, z1, x2, y2, z2) {
  out.push(x1, y1, z1, x2, y2, z2);
}

/** Axis-aligned wireframe box (12 segments). */
function box(out, cx, cy, cz, w, h, d) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const y0 = cy - h / 2, y1 = cy + h / 2;
  const z0 = cz - d / 2, z1 = cz + d / 2;
  seg(out, x0, y0, z0, x1, y0, z0); seg(out, x1, y0, z0, x1, y0, z1);
  seg(out, x1, y0, z1, x0, y0, z1); seg(out, x0, y0, z1, x0, y0, z0);
  seg(out, x0, y1, z0, x1, y1, z0); seg(out, x1, y1, z0, x1, y1, z1);
  seg(out, x1, y1, z1, x0, y1, z1); seg(out, x0, y1, z1, x0, y1, z0);
  seg(out, x0, y0, z0, x0, y1, z0); seg(out, x1, y0, z0, x1, y1, z0);
  seg(out, x1, y0, z1, x1, y1, z1); seg(out, x0, y0, z1, x0, y1, z1);
}

function rectXZ(out, cx, y, cz, w, d) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const z0 = cz - d / 2, z1 = cz + d / 2;
  seg(out, x0, y, z0, x1, y, z0); seg(out, x1, y, z0, x1, y, z1);
  seg(out, x1, y, z1, x0, y, z1); seg(out, x0, y, z1, x0, y, z0);
}

/** Architectural window/door on XY plane with outer frame, inner sash, mullions & optional CAD glazing diagonal. */
function windowXY(out, cx, cy, z, w, h, divsX = 2, divsY = 1, inset = 0.04, diag = false) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const y0 = cy - h / 2, y1 = cy + h / 2;
  seg(out, x0, y0, z, x1, y0, z); seg(out, x1, y0, z, x1, y1, z);
  seg(out, x1, y1, z, x0, y1, z); seg(out, x0, y1, z, x0, y0, z);
  if (inset > 0 && w > inset * 3 && h > inset * 3) {
    const ix0 = x0 + inset, ix1 = x1 - inset, iy0 = y0 + inset, iy1 = y1 - inset;
    seg(out, ix0, iy0, z, ix1, iy0, z); seg(out, ix1, iy0, z, ix1, iy1, z);
    seg(out, ix1, iy1, z, ix0, iy1, z); seg(out, ix0, iy1, z, ix0, iy0, z);
    for (let i = 1; i < divsX; i++) {
      const x = ix0 + ((ix1 - ix0) * i) / divsX;
      seg(out, x, iy0, z, x, iy1, z);
    }
    for (let j = 1; j < divsY; j++) {
      const y = iy0 + ((iy1 - iy0) * j) / divsY;
      seg(out, ix0, y, z, ix1, y, z);
    }
    if (diag) {
      seg(out, ix0 + 0.04, iy0 + 0.04, z, ix0 + (ix1 - ix0) * 0.45, iy1 - 0.04, z);
    }
  }
}

/** Architectural window/door on YZ plane with outer frame, inner sash & mullions. */
function windowYZ(out, x, cy, cz, d, h, divsZ = 2, divsY = 1, inset = 0.04) {
  const z0 = cz - d / 2, z1 = cz + d / 2;
  const y0 = cy - h / 2, y1 = cy + h / 2;
  seg(out, x, y0, z0, x, y0, z1); seg(out, x, y0, z1, x, y1, z1);
  seg(out, x, y1, z1, x, y1, z0); seg(out, x, y1, z0, x, y0, z0);
  if (inset > 0 && d > inset * 3 && h > inset * 3) {
    const iz0 = z0 + inset, iz1 = z1 - inset, iy0 = y0 + inset, iy1 = y1 - inset;
    seg(out, x, iy0, iz0, x, iy0, iz1); seg(out, x, iy0, iz1, x, iy1, iz1);
    seg(out, x, iy1, iz1, x, iy1, iz0); seg(out, x, iy1, iz0, x, iy0, iz0);
    for (let i = 1; i < divsZ; i++) {
      const z = iz0 + ((iz1 - iz0) * i) / divsZ;
      seg(out, x, iy0, z, x, iy1, z);
    }
    for (let j = 1; j < divsY; j++) {
      const y = iy0 + ((iy1 - iy0) * j) / divsY;
      seg(out, x, y, iz0, x, y, iz1);
    }
  }
}

/** Detailed CAD gable roof with double fascia, soffit returns, rafters & horizontal purlins. */
function gableRoof(out, cx, yBase, cz, w, h, d, overhang = 0.2, rafters = 5, purlins = 2) {
  const x0 = cx - w / 2 - overhang, x1 = cx + w / 2 + overhang;
  const z0 = cz - d / 2 - overhang, z1 = cz + d / 2 + overhang;
  const yPeak = yBase + h;
  const fascia = 0.07;

  // Ridge + double eave fascia
  seg(out, cx, yPeak, z0, cx, yPeak, z1);
  seg(out, cx, yPeak - fascia, z0, cx, yPeak - fascia, z1);
  seg(out, x0, yBase, z0, x0, yBase, z1);
  seg(out, x1, yBase, z0, x1, yBase, z1);
  seg(out, x0, yBase - fascia, z0, x0, yBase - fascia, z1);
  seg(out, x1, yBase - fascia, z0, x1, yBase - fascia, z1);

  // Gable ends + soffit beams + king post
  for (const z of [z0, z1]) {
    seg(out, x0, yBase, z, cx, yPeak, z);
    seg(out, x1, yBase, z, cx, yPeak, z);
    seg(out, x0, yBase - fascia, z, cx, yPeak - fascia, z);
    seg(out, x1, yBase - fascia, z, cx, yPeak - fascia, z);
    seg(out, x0, yBase, z, x1, yBase, z);
    seg(out, x0, yBase - fascia, z, x1, yBase - fascia, z);
    seg(out, cx, yBase, z, cx, yPeak - fascia, z);
  }

  // Rafters
  for (let i = 1; i <= rafters; i++) {
    const z = z0 + ((z1 - z0) * i) / (rafters + 1);
    seg(out, x0, yBase, z, cx, yPeak, z);
    seg(out, x1, yBase, z, cx, yPeak, z);
  }

  // Horizontal purlins along both roof pitches
  for (let p = 1; p <= purlins; p++) {
    const t = p / (purlins + 1);
    const xl = x0 + (cx - x0) * t;
    const xr = x1 - (x1 - cx) * t;
    const yp = yBase + h * t;
    seg(out, xl, yp, z0, xl, yp, z1);
    seg(out, xr, yp, z0, xr, yp, z1);
  }
}

/** Architectural horizontal louver screen on XY plane. */
function louversXY(out, cx, cy, z, w, h, count = 7) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const y0 = cy - h / 2, y1 = cy + h / 2;
  seg(out, x0, y0, z, x0, y1, z);
  seg(out, x1, y0, z, x1, y1, z);
  for (let i = 0; i <= count; i++) {
    const y = y0 + (h * i) / count;
    seg(out, x0, y, z, x1, y, z);
  }
}

/** 1. Detailed Architectural CAD Villa / House (inspired by the blueprint reference) */
function buildHouse() {
  const s = [];
  const yG = -1.08;

  // Stepped architectural plinth, terrace deck & entrance stairs
  box(s, 0, yG - 0.06, 0.08, 3.55, 0.12, 2.5);
  rectXZ(s, 0, yG + 0.01, 0.08, 3.3, 2.25);
  box(s, -0.15, yG - 0.03, 1.38, 1.2, 0.06, 0.24);
  box(s, -0.15, yG - 0.09, 1.54, 1.2, 0.06, 0.22);

  // Main central 2-story structure
  box(s, -0.05, yG + 0.82, -0.14, 2.05, 1.64, 1.62);
  rectXZ(s, -0.05, yG + 0.86, -0.14, 2.05, 1.62);
  gableRoof(s, -0.05, yG + 1.64, -0.14, 2.05, 0.82, 1.62, 0.22, 5, 2);

  // Left pitched pavilion wing
  box(s, -1.28, yG + 0.46, 0.14, 1.0, 0.92, 1.38);
  gableRoof(s, -1.28, yG + 0.92, 0.14, 1.0, 0.48, 1.38, 0.16, 3, 1);

  // Right projecting gable wing
  box(s, 1.14, yG + 0.54, 0.26, 1.18, 1.08, 1.36);
  gableRoof(s, 1.14, yG + 1.08, 0.26, 1.18, 0.54, 1.36, 0.16, 3, 1);

  // Interior floor-plan structural lines & staircase visible through blueprint
  seg(s, -0.42, yG + 0.02, -0.94, -0.42, yG + 0.02, 0.66);
  seg(s, 0.45, yG + 0.02, -0.94, 0.45, yG + 0.02, 0.66);
  seg(s, -1.06, yG + 0.02, -0.12, 0.96, yG + 0.02, -0.12);
  // Interior stairs (6 treads rising to mezzanine)
  for (let i = 0; i < 6; i++) {
    const ty = yG + 0.14 * (i + 1);
    const tz = 0.2 - i * 0.14;
    seg(s, 0.05, ty, tz, 0.42, ty, tz);
    seg(s, 0.05, ty - 0.14, tz, 0.05, ty, tz);
    seg(s, 0.42, ty - 0.14, tz, 0.42, ty, tz);
  }

  // Front panoramic sliding glass patio doors (ground floor)
  windowXY(s, -0.12, yG + 0.42, 0.675, 1.38, 0.82, 4, 1, 0.035, true);
  // Upper mezzanine glass + slatted louver screen & balcony balustrade
  windowXY(s, -0.48, yG + 1.24, 0.675, 0.72, 0.56, 2, 2, 0.035, false);
  louversXY(s, 0.34, yG + 1.3, 0.675, 0.74, 0.64, 8);
  box(s, -0.05, yG + 0.96, 0.86, 1.65, 0.26, 0.34);
  for (let i = -3; i <= 3; i++) {
    seg(s, -0.05 + i * 0.24, yG + 0.83, 1.03, -0.05 + i * 0.24, yG + 1.09, 1.03);
  }

  // Wing windows & entry door
  windowXY(s, 1.14, yG + 0.48, 0.945, 0.78, 0.72, 3, 2, 0.035, true);
  windowXY(s, -1.28, yG + 0.44, 0.835, 0.58, 0.64, 2, 2, 0.035, true);
  windowYZ(s, 1.735, yG + 0.48, 0.26, 0.76, 0.64, 3, 2, 0.035);
  windowYZ(s, -1.785, yG + 0.44, 0.14, 0.72, 0.56, 2, 2, 0.035);
  // Rear elevation windows
  windowXY(s, -0.05, yG + 0.44, -0.955, 1.2, 0.68, 3, 2, 0.035, false);
  windowXY(s, -0.05, yG + 1.24, -0.955, 1.0, 0.52, 3, 1, 0.035, false);

  // CAD datum extension lines around base
  seg(s, -2.25, yG - 0.12, 1.33, 2.25, yG - 0.12, 1.33);
  seg(s, -2.25, yG - 0.12, -1.17, 2.25, yG - 0.12, -1.17);
  seg(s, -1.78, yG - 0.12, -1.55, -1.78, yG - 0.12, 1.68);
  seg(s, 1.78, yG - 0.12, -1.55, 1.78, yG - 0.12, 1.68);
  return s;
}

/** 2. Detailed Modern High-Rise Condo Tower (compact height so it never crowds the navbar) */
function buildCondo() {
  const s = [];
  const yG = -1.12;

  // Stepped podium plaza + grand entry canopy + colonnade
  box(s, 0, yG + 0.18, 0, 3.0, 0.36, 2.2);
  rectXZ(s, 0, yG + 0.06, 0, 3.16, 2.36);
  box(s, -0.1, yG + 0.28, 1.28, 1.22, 0.06, 0.42);
  windowXY(s, -0.1, yG + 0.18, 1.105, 1.16, 0.32, 4, 1, 0.025, false);
  for (const x of [-1.25, -0.78, 0.62, 1.15]) {
    seg(s, x, yG, 1.1, x, yG + 0.36, 1.1);
  }

  // Main tower shaft (balanced height matching the other figures so it never nears the navbar)
  const yBase = yG + 0.36;
  const hMain = 1.74;
  box(s, -0.22, yBase + hMain / 2, -0.04, 1.78, hMain, 1.44);

  // 7 crisp stories with double slab reveals + alternating cantilevered balconies + balusters
  const floors = 7;
  const fh = hMain / floors;
  for (let i = 1; i < floors; i++) {
    const y = yBase + i * fh;
    rectXZ(s, -0.22, y, -0.04, 1.78, 1.44);
    rectXZ(s, -0.22, y - 0.035, -0.04, 1.78, 1.44);
    // Alternating projecting balconies on front & side
    const bx = i % 2 === 0 ? -0.44 : 0.02;
    box(s, bx, y + 0.075, 0.81, 1.02, 0.15, 0.26);
    for (let k = -2; k <= 2; k++) {
      seg(s, bx + k * 0.22, y, 0.94, bx + k * 0.22, y + 0.15, 0.94);
    }
  }

  // Dense vertical curtain-wall mullions on all 4 facades
  for (let i = 0; i <= 5; i++) {
    const x = -1.11 + (1.78 * i) / 5;
    seg(s, x, yBase, 0.68, x, yBase + hMain, 0.68);
    seg(s, x, yBase, -0.76, x, yBase + hMain, -0.76);
  }
  for (let i = 0; i <= 4; i++) {
    const z = -0.76 + (1.44 * i) / 4;
    seg(s, -1.11, yBase, z, -1.11, yBase + hMain, z);
    seg(s, 0.67, yBase, z, 0.67, yBase + hMain, z);
  }

  // Secondary offset residential wing (right side)
  const hWing = 1.24;
  box(s, 0.98, yBase + hWing / 2, -0.1, 0.66, hWing, 1.18);
  for (let i = 1; i <= 4; i++) {
    const y = yBase + (hWing * i) / 5;
    rectXZ(s, 0.98, y, -0.1, 0.66, 1.18);
  }
  for (const x of [0.82, 1.14]) {
    seg(s, x, yBase, 0.49, x, yBase + hWing, 0.49);
    seg(s, x, yBase, -0.69, x, yBase + hWing, -0.69);
  }
  // Rooftop sky-terrace pergola on wing
  for (let i = 0; i <= 4; i++) {
    const z = -0.62 + (1.04 * i) / 4;
    seg(s, 0.68, yBase + hWing + 0.18, z, 1.28, yBase + hWing + 0.18, z);
  }
  seg(s, 1.28, yBase + hWing, -0.62, 1.28, yBase + hWing + 0.18, -0.62);
  seg(s, 1.28, yBase + hWing, 0.42, 1.28, yBase + hWing + 0.18, 0.42);

  // Rooftop architectural crown + louvered mechanical penthouse
  const yTop = yBase + hMain;
  rectXZ(s, -0.22, yTop + 0.12, -0.04, 1.78, 1.44);
  box(s, -0.18, yTop + 0.22, -0.06, 1.16, 0.36, 0.92);
  louversXY(s, -0.18, yTop + 0.22, 0.405, 0.96, 0.26, 4);
  box(s, -0.04, yTop + 0.48, -0.1, 0.52, 0.16, 0.44);
  return s;
}

/** Detailed low-poly wireframe car with tapered greenhouse, hood/trunk creases & wheel arches. */
function car(out, cx, yG, cz) {
  // Chassis + beltline
  box(out, cx, yG + 0.14, cz, 0.48, 0.18, 0.96);
  rectXZ(out, cx, yG + 0.05, cz, 0.46, 0.92);
  // Tapered cabin roof
  rectXZ(out, cx, yG + 0.4, cz - 0.04, 0.38, 0.46);
  // A/B/C pillars
  seg(out, cx - 0.24, yG + 0.23, cz + 0.32, cx - 0.19, yG + 0.4, cz + 0.19);
  seg(out, cx + 0.24, yG + 0.23, cz + 0.32, cx + 0.19, yG + 0.4, cz + 0.19);
  seg(out, cx - 0.24, yG + 0.23, cz - 0.38, cx - 0.19, yG + 0.4, cz - 0.27);
  seg(out, cx + 0.24, yG + 0.23, cz - 0.38, cx + 0.19, yG + 0.4, cz - 0.27);
  seg(out, cx - 0.24, yG + 0.23, cz - 0.04, cx - 0.19, yG + 0.4, cz - 0.04);
  seg(out, cx + 0.24, yG + 0.23, cz - 0.04, cx + 0.19, yG + 0.4, cz - 0.04);
  // Headlight / grille bar + wheels
  seg(out, cx - 0.18, yG + 0.14, cz + 0.485, cx + 0.18, yG + 0.14, cz + 0.485);
  for (const wx of [-0.23, 0.23]) {
    for (const wz of [-0.28, 0.28]) {
      windowYZ(out, cx + wx, yG + 0.09, cz + wz, 0.16, 0.14, 1, 1, 0);
    }
  }
}

/** 3. Detailed Multi-Level Architectural Parking Pavilion */
function buildParking() {
  const s = [];
  const y0 = -1.04;
  const y1 = 0.04;
  const y2 = 1.06;

  // Ground deck + perimeter curb
  box(s, 0, y0 - 0.07, 0, 3.45, 0.14, 2.42);
  // Second deck + double parapet barrier + railing
  box(s, -0.14, y1, -0.12, 2.95, 0.14, 1.98);
  rectXZ(s, -0.14, y1 + 0.26, -0.12, 2.95, 1.98);
  rectXZ(s, -0.14, y1 + 0.16, -0.12, 2.95, 1.98);

  // Sloped Warren-truss steel canopy over upper deck
  const xL = -1.66, xR = 1.38;
  const zB = -1.14, zF = 0.88;
  const yBack = y2, yFront = y2 + 0.26;
  seg(s, xL, yBack, zB, xR, yBack, zB);
  seg(s, xL, yFront, zF, xR, yFront, zF);
  seg(s, xL, yBack - 0.12, zB, xR, yBack - 0.12, zB);
  seg(s, xL, yFront - 0.12, zF, xR, yFront - 0.12, zF);
  // Truss diagonals along front & back beams
  const trussSteps = 6;
  for (let i = 0; i < trussSteps; i++) {
    const xa = xL + ((xR - xL) * i) / trussSteps;
    const xb = xL + ((xR - xL) * (i + 1)) / trussSteps;
    seg(s, xa, yFront - 0.12, zF, xb, yFront, zF);
    seg(s, xa, yBack - 0.12, zB, xb, yBack, zB);
  }
  // Canopy ribs + solar panel grid
  for (let i = 0; i <= 6; i++) {
    const x = xL + ((xR - xL) * i) / 6;
    seg(s, x, yBack, zB, x, yFront, zF);
  }
  for (let j = 1; j <= 3; j++) {
    const t = j / 4;
    const z = zB + (zF - zB) * t;
    const y = yBack + (yFront - yBack) * t;
    seg(s, xL, y, z, xR, y, z);
  }

  // Structural columns with drop capitals
  for (const x of [-1.52, -0.58, 0.36, 1.28]) {
    for (const z of [-1.02, 0.76]) {
      seg(s, x, y0, z, x, y1 - 0.07, z);
      seg(s, x, y1 + 0.07, z, x, z > 0 ? yFront - 0.12 : yBack - 0.12, z);
      rectXZ(s, x, y1 - 0.08, z, 0.18, 0.18);
    }
  }

  // Corner glass stair/elevator core on back-left with internal zigzag stairs
  box(s, -1.62, y0 + 0.92, -0.82, 0.56, 1.84, 0.66);
  windowXY(s, -1.62, y0 + 0.92, -0.485, 0.44, 1.62, 2, 5, 0.02, false);
  for (let i = 0; i < 6; i++) {
    const sy = y0 + 0.28 * (i + 1);
    seg(s, -1.82, sy, -0.95, -1.42, sy, -0.72);
  }

  // Parking bay stripes + wheel stops (ground & upper deck)
  for (let i = 0; i <= 4; i++) {
    const x = -1.32 + i * 0.64;
    seg(s, x, y0 + 0.01, -0.98, x, y0 + 0.01, 0.18);
    seg(s, x, y1 + 0.08, -0.98, x, y1 + 0.08, 0.14);
    if (i < 4) {
      // Wheel stop bars
      seg(s, x + 0.12, y0 + 0.02, -0.82, x + 0.52, y0 + 0.02, -0.82);
      seg(s, x + 0.12, y1 + 0.09, -0.82, x + 0.52, y1 + 0.09, -0.82);
    }
  }
  // Driving lane centerline + directional arrow
  seg(s, -1.3, y0 + 0.01, 0.62, 1.15, y0 + 0.01, 0.62);
  seg(s, 0.4, y0 + 0.01, 0.62, 0.22, y0 + 0.01, 0.52);
  seg(s, 0.4, y0 + 0.01, 0.62, 0.22, y0 + 0.01, 0.72);

  // Sweeping side concrete ramp with curb & handrails
  seg(s, 1.38, y0, 1.06, 1.38, y1, -0.5);
  seg(s, 1.94, y0, 1.06, 1.94, y1, -0.5);
  seg(s, 1.94, y0 + 0.24, 1.06, 1.94, y1 + 0.24, -0.5);
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    const ry = y0 + (y1 - y0) * t;
    const rz = 1.06 + (-0.5 - 1.06) * t;
    seg(s, 1.38, ry, rz, 1.94, ry, rz);
    seg(s, 1.94, ry, rz, 1.94, ry + 0.24, rz);
  }

  // 4 detailed low-poly cars
  car(s, -1.0, y0, -0.36);
  car(s, 0.28, y0, -0.36);
  car(s, -0.36, y1 + 0.07, -0.38);
  car(s, 0.92, y1 + 0.07, -0.38);

  // Entry kiosk booth + barrier arm
  box(s, -1.48, y0 + 0.34, 0.94, 0.34, 0.68, 0.32);
  seg(s, -1.3, y0 + 0.48, 0.94, -0.36, y0 + 0.48, 0.94);
  return s;
}

/** 4. Detailed Isometric Architectural Studio Room Cutaway */
function buildRoom() {
  const s = [];
  const y0 = -1.02;
  const h = 1.98;
  const w = 2.95;
  const d = 2.45;

  // Double-lined floor slab + plank grid + baseboard trim
  box(s, 0, y0 - 0.08, 0, w, 0.16, d);
  for (let i = -3; i <= 3; i++) {
    seg(s, i * 0.4, y0 + 0.01, -d / 2, i * 0.4, y0 + 0.01, d / 2);
  }

  // Architectural back wall & left wall with top cornice beam
  box(s, 0, y0 + h / 2, -d / 2 - 0.07, w, h, 0.14);
  box(s, -w / 2 - 0.07, y0 + h / 2, 0, 0.14, h, d);
  seg(s, -w / 2, y0 + 0.1, -d / 2 + 0.01, w / 2, y0 + 0.1, -d / 2 + 0.01);
  seg(s, -w / 2 + 0.01, y0 + 0.1, -d / 2, -w / 2 + 0.01, y0 + 0.1, d / 2);

  // Floor-to-ceiling panoramic sliding glass wall + mullions + drapery folds
  windowXY(s, 0.32, y0 + 1.06, -d / 2 + 0.01, 1.82, 1.56, 4, 2, 0.04, true);
  for (let i = 0; i < 4; i++) {
    const cx = -0.52 + i * 0.06;
    seg(s, cx, y0 + 0.24, -d / 2 + 0.06, cx, y0 + 1.86, -d / 2 + 0.06);
  }

  // Paneled architectural doorway + casing on left wall
  windowYZ(s, -w / 2 + 0.01, y0 + 0.78, 0.66, 0.72, 1.56, 1, 2, 0.05);
  // Framed architectural wall art above bed
  windowYZ(s, -w / 2 + 0.01, y0 + 1.24, -0.34, 0.88, 0.62, 1, 1, 0.06);

  // Detailed platform bed (recessed plinth + frame + mattress + slatted headboard + pillows + throw)
  box(s, -0.44, y0 + 0.08, -0.3, 1.12, 0.14, 1.38);
  box(s, -0.44, y0 + 0.26, -0.3, 1.26, 0.22, 1.5);
  box(s, -0.44, y0 + 0.64, -1.04, 1.26, 0.64, 0.08);
  louversXY(s, -0.44, y0 + 0.66, -0.995, 1.16, 0.52, 6);
  box(s, -0.72, y0 + 0.42, -0.82, 0.44, 0.11, 0.28);
  box(s, -0.16, y0 + 0.42, -0.82, 0.44, 0.11, 0.28);
  // Folded throw blanket line across foot of bed
  box(s, -0.44, y0 + 0.37, 0.16, 1.28, 0.06, 0.42);

  // Nightstand with drawer + hanging pendant lamp
  box(s, -1.22, y0 + 0.24, -0.82, 0.36, 0.48, 0.36);
  seg(s, -1.4, y0 + 0.26, -0.64, -1.04, y0 + 0.26, -0.64);
  seg(s, -1.22, y0 + h, -0.82, -1.22, y0 + 1.06, -0.82);
  box(s, -1.22, y0 + 0.96, -0.82, 0.2, 0.2, 0.2);

  // Study desk + monitor + keyboard + floating wall shelves + chair
  box(s, 0.88, y0 + 0.56, -0.78, 1.02, 0.06, 0.52);
  box(s, 1.26, y0 + 0.28, -0.78, 0.24, 0.5, 0.48);
  seg(s, 0.42, y0, -1.0, 0.42, y0 + 0.56, -1.0);
  seg(s, 0.42, y0, -0.56, 0.42, y0 + 0.56, -0.56);
  box(s, 0.82, y0 + 0.86, -0.9, 0.54, 0.32, 0.04);
  seg(s, 0.82, y0 + 0.59, -0.9, 0.82, y0 + 0.7, -0.9);
  rectXZ(s, 0.82, y0 + 0.6, -0.68, 0.34, 0.12);
  // Ergonomic chair
  box(s, 0.82, y0 + 0.34, -0.18, 0.4, 0.05, 0.4);
  box(s, 0.82, y0 + 0.6, 0.01, 0.4, 0.46, 0.05);
  seg(s, 0.82, y0, -0.18, 0.82, y0 + 0.32, -0.18);
  seg(s, 0.64, y0 + 0.02, -0.18, 1.0, y0 + 0.02, -0.18);
  seg(s, 0.82, y0 + 0.02, -0.36, 0.82, y0 + 0.02, 0.0);

  // Lounge area: double-bordered rug + low coffee table + accent lounge chair + floor lamp
  rectXZ(s, 0.22, y0 + 0.015, 0.54, 1.72, 1.06);
  rectXZ(s, 0.22, y0 + 0.015, 0.54, 1.54, 0.88);
  box(s, 0.34, y0 + 0.2, 0.56, 0.72, 0.06, 0.44);
  for (const lx of [0.02, 0.66]) {
    for (const lz of [0.38, 0.74]) {
      seg(s, lx, y0, lz, lx, y0 + 0.17, lz);
    }
  }
  // Accent lounge armchair
  box(s, 1.08, y0 + 0.24, 0.56, 0.52, 0.18, 0.54);
  box(s, 1.28, y0 + 0.48, 0.56, 0.12, 0.46, 0.54);
  box(s, 1.08, y0 + 0.36, 0.32, 0.52, 0.2, 0.08);
  box(s, 1.08, y0 + 0.36, 0.8, 0.52, 0.2, 0.08);
  // Floor lamp in back-right corner
  seg(s, 1.32, y0, -0.18, 1.32, y0 + 1.32, -0.18);
  rectXZ(s, 1.32, y0 + 0.01, -0.18, 0.24, 0.24);
  box(s, 1.32, y0 + 1.38, -0.18, 0.28, 0.22, 0.28);
  return s;
}

/** Normalize all shapes to the same segment count so every line morphs cleanly. */
function buildNormalizedShapes() {
  const raw = [buildHouse(), buildCondo(), buildParking(), buildRoom()];
  const maxFloats = Math.max(...raw.map((arr) => arr.length));
  const segCount = maxFloats / 6;

  const shapes = raw.map((arr) => {
    const out = new Float32Array(maxFloats);
    const srcSegs = arr.length / 6;
    for (let i = 0; i < segCount; i++) {
      const srcIdx = (i % srcSegs) * 6;
      const dstIdx = i * 6;
      out[dstIdx] = arr[srcIdx];
      out[dstIdx + 1] = arr[srcIdx + 1];
      out[dstIdx + 2] = arr[srcIdx + 2];
      out[dstIdx + 3] = arr[srcIdx + 3];
      out[dstIdx + 4] = arr[srcIdx + 4];
      out[dstIdx + 5] = arr[srcIdx + 5];
    }
    return out;
  });

  // Deterministic radial scatter vectors + stagger for each segment
  const scatter = new Float32Array(segCount * 4);
  for (let i = 0; i < segCount; i++) {
    const seed = (i + 1) * 12.9898;
    const h1 = Math.sin(seed * 1.17) * 43758.5453;
    const h2 = Math.sin(seed * 2.31) * 24634.6345;
    const h3 = Math.sin(seed * 3.73) * 19532.1234;
    const r1 = (h1 - Math.floor(h1)) * 2 - 1;
    const r2 = (h2 - Math.floor(h2)) * 2 - 1;
    const r3 = (h3 - Math.floor(h3)) * 2 - 1;
    const len = Math.hypot(r1, r2, r3) || 1;
    const dist = 1.45 + (i % 7) * 0.18;
    scatter[i * 4] = (r1 / len) * dist;
    scatter[i * 4 + 1] = (r2 / len) * dist + 0.2;
    scatter[i * 4 + 2] = (r3 / len) * dist;
    scatter[i * 4 + 3] = (i % 15) / 15;
  }

  // Precompute per-shape vertical draw order (bottom-to-top) so each storey goes up behind its scaffold lift
  const drawOrder = shapes.map((arr) => {
    const order = new Float32Array(segCount);
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < segCount; i++) {
      const my = (arr[i * 6 + 1] + arr[i * 6 + 4]) * 0.5;
      if (my < minY) minY = my;
      if (my > maxY) maxY = my;
    }
    const spanY = maxY - minY || 1;
    for (let i = 0; i < segCount; i++) {
      const my = (arr[i * 6 + 1] + arr[i * 6 + 4]) * 0.5;
      const yNorm = (my - minY) / spanY; // 0 at foundation, 1 at roof
      const ripple = ((i * 7) % 19) / 19; // subtle stagger within the same level
      order[i] = Math.min(1, yNorm * 0.86 + ripple * 0.14);
    }
    return order;
  });

  return { shapes, scatter, drawOrder, segCount, scaffolds: shapes.map(buildScaffold) };
}

/**
 * Tube scaffold wrapped around a figure: standards, ledgers, guardrails, braces and plank decks,
 * raised one lift at a time. `start` and `strike` hold each tube's 0..1 slot in the build
 * (bottom lift first) and in the take-down (top lift first).
 */
function buildScaffold(shape) {
  let floor = Infinity;
  let top = -Infinity;
  for (let i = 1; i < shape.length; i += 3) {
    floor = Math.min(floor, shape[i]);
    top = Math.max(top, shape[i]);
  }
  // Fit the footprint to the building itself, ignoring ground slabs, paths and lot markings.
  const above = floor + (top - floor) * 0.2;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < shape.length; i += 3) {
    if (shape[i + 1] < above) continue;
    x0 = Math.min(x0, shape[i]); x1 = Math.max(x1, shape[i]);
    z0 = Math.min(z0, shape[i + 2]); z1 = Math.max(z1, shape[i + 2]);
  }
  const pad = 0.1;
  x0 -= pad; x1 += pad; z0 -= pad; z1 += pad;

  // Stop around the eaves: the roof rises clear of the tubes, and the tubes clear of the headline.
  const height = (top - floor) * 0.72;
  const lifts = Math.max(2, Math.round(height / 0.45));
  const liftH = height / lifts;
  const deck = 0.16; // walkway depth, inside the outer tubes
  const out = [];
  const start = [];
  const strike = [];
  const tube = (lift, step, ...pts) => {
    seg(out, ...pts);
    start.push(((lift + step * 0.8) / lifts) * 0.66);
    strike.push(((lifts - 1 - lift + (1 - step) * 0.8) / lifts) * 0.7);
  };

  // Each face runs from a to b; (nx, nz) points in towards the building.
  const faces = [
    [x0, z1, x1, z1, 0, -1], [x1, z1, x1, z0, -1, 0],
    [x1, z0, x0, z0, 0, 1], [x0, z0, x0, z1, 1, 0],
  ];
  for (let lift = 0; lift < lifts; lift++) {
    const y = floor + lift * liftH;
    const yt = y + liftH;
    faces.forEach(([ax, az, bx, bz, nx, nz], face) => {
      const bays = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 0.7));
      for (let b = 0; b < bays; b++) {
        const px = ax + ((bx - ax) * b) / bays, pz = az + ((bz - az) * b) / bays;
        const qx = ax + ((bx - ax) * (b + 1)) / bays, qz = az + ((bz - az) * (b + 1)) / bays;
        const ix = nx * deck, iz = nz * deck;
        const along = (b / bays) * 0.2; // crews work along the face
        tube(lift, along, px, y, pz, px, yt, pz);
        tube(lift, 0.35 + along, px, yt, pz, qx, yt, qz);
        tube(lift, 0.4 + along, px, yt, pz, px + ix, yt, pz + iz);
        tube(lift, 0.5 + along, px, y + liftH * 0.5, pz, qx, y + liftH * 0.5, qz);
        tube(lift, 0.6 + along, px + ix, yt, pz + iz, qx + ix, yt, qz + iz);
        // Zigzag bracing in every other bay
        if ((b + face) % 2 === 0) {
          if (lift % 2 === 0) tube(lift, 0.7 + along, px, y, pz, qx, yt, qz);
          else tube(lift, 0.7 + along, qx, y, qz, px, yt, pz);
        }
      }
    });
  }
  return { lines: new Float32Array(out), start, strike };
}

/** Subtle architectural blueprint ground grid beneath the figure. */
function buildBlueprintGrid() {
  const s = [];
  const y = -1.2;
  const size = 2.6;
  const step = 0.65;
  for (let v = -size; v <= size + 0.001; v += step) {
    seg(s, -size, y, v, size, y, v);
    seg(s, v, y, -size, v, y, size);
  }
  return new Float32Array(s);
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Interactive low-poly Three.js architectural blueprint canvas for the landing hero.
 * On load, and whenever the figure is hovered, a scaffold climbs lift by lift, the building
 * is drawn storey by storey inside it, then the scaffold is struck from the top down.
 * Each hover moves on to the next figure (House → Condo → Parking lot → Room).
 */
export function HeroBlueprintCanvas({ heroRef }) {
  const mountRef = useRef(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { shapes, scatter, drawOrder, segCount, scaffolds } = buildNormalizedShapes();

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    // Aimed a little below centre, which lifts the figure up under the headline
    camera.position.set(5.45, 3.0, 6.25);
    camera.lookAt(0, -0.14, 0);

    const group = new THREE.Group();
    group.position.set(0.05, -0.04, 0);
    group.scale.setScalar(1.08);
    scene.add(group);

    // Main morphing architectural blueprint lines
    const positions = new Float32Array(shapes[0]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const getPalette = () => {
      const dark = document.documentElement.classList.contains('dark');
      return {
        line: dark ? 0x979fd6 : 0x2a3488,
        dots: dark ? 0xbfc4e6 : 0x2a3488,
        scaffold: dark ? 0x8f8c80 : 0x7d7a6c,
        grid: dark ? 0x454e66 : 0x9b9a8e,
      };
    };

    const initialPalette = getPalette();
    const lineMaterial = new THREE.LineBasicMaterial({
      color: initialPalette.line,
      transparent: true,
      opacity: LINE_OPACITY,
    });
    const figureLines = new THREE.LineSegments(geometry, lineMaterial);
    group.add(figureLines);

    // Subtle CAD vertex nodes sharing the exact same buffer (zero extra geometry work)
    const pointsMaterial = new THREE.PointsMaterial({
      color: initialPalette.dots,
      size: 0.038,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.38,
    });
    const jointPoints = new THREE.Points(geometry, pointsMaterial);
    group.add(jointPoints);

    // Scaffold tubes: one buffer sized for the largest scaffold, hidden while idle
    const scaffoldGeo = new THREE.BufferGeometry();
    const scaffoldSize = Math.max(...scaffolds.map((s) => s.lines.length));
    scaffoldGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(scaffoldSize), 3));
    const scaffoldMat = new THREE.LineBasicMaterial({
      color: initialPalette.scaffold,
      transparent: true,
      opacity: 0.7,
    });
    const scaffoldLines = new THREE.LineSegments(scaffoldGeo, scaffoldMat);
    scaffoldLines.visible = false;
    group.add(scaffoldLines);

    // These buffers are rewritten every frame, so their first-frame bounds can't be used for culling.
    figureLines.frustumCulled = false;
    jointPoints.frustumCulled = false;
    scaffoldLines.frustumCulled = false;

    // Architectural site grid
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.BufferAttribute(buildBlueprintGrid(), 3));
    const gridMat = new THREE.LineBasicMaterial({
      color: initialPalette.grid,
      transparent: true,
      opacity: 0.25,
    });
    const gridLines = new THREE.LineSegments(gridGeo, gridMat);
    group.add(gridLines);

    // Invisible hit sphere for lightweight cursor raycasting
    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(2.15, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    group.add(hitSphere);

    const themeObserver = new MutationObserver(() => {
      const p = getPalette();
      lineMaterial.color.setHex(p.line);
      pointsMaterial.color.setHex(p.dots);
      gridMat.color.setHex(p.grid);
      scaffoldMat.color.setHex(p.scaffold);
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    const state = {
      // The first figure is built on load; reduced motion starts with it finished.
      phase: reduceMotion ? 'idle' : 'reassemble',
      phaseTime: 0,
      currentIdx: 0,
      nextIdx: 0,
      cooldown: 0,
      wasHovering: false,
      pointerX: 0,
      pointerY: 0,
      visible: true,
    };

    const DISASSEMBLE_DUR = 0.52;
    const REASSEMBLE_DUR = 2.8;
    const STRIKE_DUR = 0.95;
    const COOLDOWN_DUR = 0.42;

    const triggerMorph = () => {
      if (reduceMotion || state.phase !== 'idle' || state.cooldown > 0) return;
      state.nextIdx = (state.currentIdx + 1) % shapes.length;
      state.phase = 'disassemble';
      state.phaseTime = 0;
    };

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const onPointerMove = (event) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
      state.pointerX = Math.max(-1, Math.min(1, x));
      state.pointerY = Math.max(-1, Math.min(1, y));

      if (x < -1 || x > 1 || y < -1 || y > 1) {
        state.wasHovering = false;
        return;
      }

      ndc.set(x, y);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObject(hitSphere, false).length > 0;
      if (hit && !state.wasHovering) {
        triggerMorph();
      }
      state.wasHovering = hit;
    };

    const onPointerLeave = () => {
      state.wasHovering = false;
      state.pointerX = 0;
      state.pointerY = 0;
    };

    const targetEl = heroRef?.current || container;
    targetEl.addEventListener('pointermove', onPointerMove, { passive: true });
    targetEl.addEventListener('pointerleave', onPointerLeave, { passive: true });

    const visObserver = new IntersectionObserver(
      (entries) => { state.visible = entries.some((e) => e.isIntersecting); },
      { threshold: 0.02 },
    );
    visObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const writeScattered = (fromShape, tNorm) => {
      const posArr = geometry.attributes.position.array;
      for (let i = 0; i < segCount; i++) {
        const stagger = scatter[i * 4 + 3] * 0.26;
        const localT = Math.max(0, Math.min(1, (tNorm - stagger) / (1 - stagger)));
        const k = easeOutCubic(localT);
        const dx = scatter[i * 4] * k;
        const dy = scatter[i * 4 + 1] * k;
        const dz = scatter[i * 4 + 2] * k;
        const base = i * 6;
        const mx = (fromShape[base] + fromShape[base + 3]) * 0.5;
        const my = (fromShape[base + 1] + fromShape[base + 4]) * 0.5;
        const mz = (fromShape[base + 2] + fromShape[base + 5]) * 0.5;
        const ang = k * (i % 2 === 0 ? 1.05 : -1.05);
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const hx = fromShape[base] - mx;
        const hy = fromShape[base + 1] - my;
        const hz = fromShape[base + 2] - mz;
        const rx = hx * ca - hz * sa;
        const rz = hx * sa + hz * ca;

        posArr[base] = mx + rx + dx;
        posArr[base + 1] = my + hy + dy;
        posArr[base + 2] = mz + rz + dz;
        posArr[base + 3] = mx - rx + dx;
        posArr[base + 4] = my - hy + dy;
        posArr[base + 5] = mz - rz + dz;
      }
      geometry.attributes.position.needsUpdate = true;
    };

    /** Draw the building's lines from one end; each waits until the scaffold has reached its height. */
    const writeExtend = (toShape, order, tNorm) => {
      const posArr = geometry.attributes.position.array;
      const segSpan = 0.2;
      const lead = 0.16;
      const maxDelay = 1 - segSpan - lead;
      for (let i = 0; i < segCount; i++) {
        const delay = lead + order[i] * maxDelay;
        const k = easeOutCubic(Math.max(0, Math.min(1, (tNorm - delay) / segSpan)));
        const base = i * 6;
        for (let c = 0; c < 3; c++) {
          const from = toShape[base + c];
          posArr[base + c] = from;
          posArr[base + 3 + c] = from + (toShape[base + 3 + c] - from) * k;
        }
      }
      geometry.attributes.position.needsUpdate = true;
    };

    /** Slide each scaffold tube out to full length, or back in when `striking`. */
    const writeScaffold = ({ lines, start, strike }, tNorm, striking) => {
      const posArr = scaffoldGeo.attributes.position.array;
      const slots = striking ? strike : start;
      const span = striking ? 0.3 : 0.12;
      for (let i = 0; i < slots.length; i++) {
        const t = easeOutCubic(Math.max(0, Math.min(1, (tNorm - slots[i]) / span)));
        const k = striking ? 1 - t : t;
        const base = i * 6;
        for (let c = 0; c < 3; c++) {
          const from = lines[base + c];
          posArr[base + c] = from;
          posArr[base + 3 + c] = from + (lines[base + 3 + c] - from) * k;
        }
      }
      scaffoldGeo.setDrawRange(0, slots.length * 2);
      scaffoldGeo.attributes.position.needsUpdate = true;
    };

    if (!reduceMotion) {
      writeExtend(shapes[0], drawOrder[0], 0);
      pointsMaterial.opacity = 0;
    }

    const tick = (now) => {
      rafId = requestAnimationFrame(tick);
      if (!state.visible) {
        lastTime = now;
        return;
      }
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      if (state.cooldown > 0) state.cooldown = Math.max(0, state.cooldown - dt);

      if (state.phase === 'disassemble') {
        state.phaseTime += dt;
        const t = Math.min(1, state.phaseTime / DISASSEMBLE_DUR);
        writeScattered(shapes[state.currentIdx], t);
        lineMaterial.opacity = LINE_OPACITY * (1 - t);
        pointsMaterial.opacity = 0.38 * (1 - t);
        if (t >= 1) {
          state.phase = 'reassemble';
          state.phaseTime = 0;
          writeExtend(shapes[state.nextIdx], drawOrder[state.nextIdx], 0);
          lineMaterial.opacity = LINE_OPACITY;
          pointsMaterial.opacity = 0;
        }
      } else if (state.phase === 'reassemble') {
        state.phaseTime += dt;
        const t = Math.min(1, state.phaseTime / REASSEMBLE_DUR);
        writeExtend(shapes[state.nextIdx], drawOrder[state.nextIdx], t);
        writeScaffold(scaffolds[state.nextIdx], t, false);
        scaffoldLines.visible = true;
        pointsMaterial.opacity = 0.38 * Math.max(0, (t - 0.55) / 0.45);
        if (t >= 1) {
          geometry.attributes.position.array.set(shapes[state.nextIdx]);
          geometry.attributes.position.needsUpdate = true;
          state.currentIdx = state.nextIdx;
          state.phase = 'strike';
          state.phaseTime = 0;
          lineMaterial.opacity = LINE_OPACITY;
          pointsMaterial.opacity = 0.38;
        }
      } else if (state.phase === 'strike') {
        state.phaseTime += dt;
        const t = Math.min(1, state.phaseTime / STRIKE_DUR);
        writeScaffold(scaffolds[state.currentIdx], t, true);
        if (t >= 1) {
          scaffoldLines.visible = false;
          state.phase = 'idle';
          state.cooldown = COOLDOWN_DUR;
        }
      }

      const targetRotY = reduceMotion ? -0.45 : elapsed * 0.2 + state.pointerX * 0.18;
      const targetRotX = reduceMotion ? 0.04 : Math.sin(elapsed * 0.45) * 0.03 + state.pointerY * 0.07;
      group.rotation.y += (targetRotY - group.rotation.y) * 0.08;
      group.rotation.x += (targetRotX - group.rotation.x) * 0.08;

      renderer.render(scene, camera);
    };

    if (reduceMotion) {
      group.rotation.set(0.04, -0.45, 0);
      renderer.render(scene, camera);
    } else {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
      targetEl.removeEventListener('pointermove', onPointerMove);
      targetEl.removeEventListener('pointerleave', onPointerLeave);
      visObserver.disconnect();
      resizeObserver.disconnect();
      themeObserver.disconnect();
      geometry.dispose();
      lineMaterial.dispose();
      pointsMaterial.dispose();
      scaffoldGeo.dispose();
      scaffoldMat.dispose();
      gridGeo.dispose();
      gridMat.dispose();
      hitSphere.geometry.dispose();
      hitSphere.material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [heroRef]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -bottom-6 right-0 top-24 z-0 hidden w-[46%] overflow-hidden lg:block xl:-right-12 xl:w-[48%]"
      style={{
        WebkitMaskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.8) 6%, black 14%)',
        maskImage: 'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.8) 6%, black 14%)',
      }}
    >
      <div ref={mountRef} className="h-full w-full" />
    </div>
  );
}
