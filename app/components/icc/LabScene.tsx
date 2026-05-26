'use client';

/**
 * 3-D Lab colour-space visualiser — RIGHT-HANDED coordinate system
 *
 *  Right-hand rule (L*, a*, b* ordered):  L* × a* = b*
 *
 *  Three.js world ← Lab mapping
 *    X  =  a* / 100        (−1.28 … +1.28,  green ← 0 → red)
 *    Y  =  L* / 100        ( 0    … 1,       black → white)
 *    Z  = −b* / 100        (+1.28 … −1.28,   yellow → 0 → blue)
 *                           ↑ negated so that b*>0 (yellow) goes INTO the screen
 *                             and the system satisfies det[L*,a*,b*] = +1
 */

import React, { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Text } from '@react-three/drei';
import * as THREE from 'three';
import type { ICCLutData } from '@/app/lib/icc/types';

/** Map Lab → Three.js world coords */
const bz = (b: number) => -b / 100;   // b* negated for right-handed system

// ── Lab reference axes ────────────────────────────────────────────────────────

function LabAxes() {
  const geo = useMemo(() => {
    const verts: number[] = [];
    const cols: number[] = [];

    const push = (
      x1: number, y1: number, z1: number,
      x2: number, y2: number, z2: number,
      r1: number, g1: number, b1: number,
      r2: number, g2: number, b2: number,
    ) => { verts.push(x1,y1,z1,x2,y2,z2); cols.push(r1,g1,b1,r2,g2,b2); };

    // L* axis: black → white
    push(0,0,0,  0,1,0,  0.25,0.25,0.25,  0.9,0.9,0.9);

    // a* axis: green → red  (centred at L*=50)
    push(-1.5, 0.5, 0,  1.5, 0.5, 0,   0.05,0.75,0.15,  0.9,0.1,0.1);

    // b* axis: yellow(Z<0) → blue(Z>0)  [negated: b*=+150→Z=−1.5, b*=−150→Z=+1.5]
    push(0, 0.5, -1.5,  0, 0.5, 1.5,   0.9,0.85,0.0,   0.1,0.3,0.9);

    // L* tick marks every 25 units
    for (const L of [25,50,75,100]) {
      const y = L/100;
      push(-0.04,y,0, 0.04,y,0,  0.5,0.5,0.5, 0.5,0.5,0.5);
      push(0,y,-0.04, 0,y,0.04,  0.5,0.5,0.5, 0.5,0.5,0.5);
    }
    // a* tick marks every 50 units
    for (const a of [-100,-50,50,100]) {
      const x = a/100;
      push(x,0.46,0, x,0.54,0,  0.5,0.5,0.5, 0.5,0.5,0.5);
    }
    // b* tick marks every 50 units  (Z = −b/100)
    for (const b of [-100,-50,50,100]) {
      const z = bz(b);
      push(0,0.46,z, 0,0.54,z,  0.5,0.5,0.5, 0.5,0.5,0.5);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('color',    new THREE.Float32BufferAttribute(cols,  3));
    return g;
  }, []);

  return <lineSegments geometry={geo}><lineBasicMaterial vertexColors transparent opacity={0.85} /></lineSegments>;
}

// ── Dashed ring at a given L* level (in the a*b* plane) ──────────────────────

function LabRing({ L, radius = 1.28, segments = 128, color = '#ffffff', opacity = 0.2 }: {
  L: number; radius?: number; segments?: number; color?: string; opacity?: number;
}) {
  const geo = useMemo(() => {
    const verts: number[] = [];
    for (let i = 0; i < segments; i++) {
      if (i % 2 !== 0) continue;  // dashed
      const t0 = (i     / segments) * Math.PI * 2;
      const t1 = ((i+1) / segments) * Math.PI * 2;
      // X = radius·cos(θ) = a*, Z = −radius·sin(θ) = b* negated
      verts.push( Math.cos(t0)*radius, L/100, -Math.sin(t0)*radius,
                  Math.cos(t1)*radius, L/100, -Math.sin(t1)*radius );
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    return g;
  }, [L, radius, segments]);

  return <lineSegments geometry={geo}><lineBasicMaterial color={color} transparent opacity={opacity} /></lineSegments>;
}

// ── Reference grid at a given L* level ───────────────────────────────────────

function LabGrid({ L, size = 1.5, divisions = 6, opacity = 0.10 }: {
  L: number; size?: number; divisions?: number; opacity?: number;
}) {
  const geo = useMemo(() => {
    const verts: number[] = [];
    const y    = L / 100;
    const step = (size * 2) / divisions;
    for (let i = 0; i <= divisions; i++) {
      const v = -size + i * step;
      verts.push(v, y, -size,  v,  y,  size);
      verts.push(-size, y, v,  size, y, v);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    return g;
  }, [L, size, divisions]);

  return <lineSegments geometry={geo}><lineBasicMaterial color="#5566aa" transparent opacity={opacity} /></lineSegments>;
}

// ── LUT wire-grid ─────────────────────────────────────────────────────────────

function WireGrid({ lut }: { lut: ICCLutData }) {
  const geo = useMemo(() => {
    const G   = lut.gridSize;
    const pts = lut.points;

    if (!G || G < 2 || !isFinite(G) || pts.length === 0) return new THREE.BufferGeometry();

    const key = (ri: number, gi: number, bi: number) => ri * G * G + gi * G + bi;

    // Build index map (guards against NaN-filtered gaps)
    const ptMap = new Map<number, typeof pts[0]>();
    pts.forEach(pt => ptMap.set(key(pt.ri, pt.gi, pt.bi), pt));

    const nLines   = 3 * (G - 1) * G * G;
    const positions = new Float32Array(nLines * 2 * 3);
    const colors    = new Float32Array(nLines * 2 * 3);
    let ptr = 0;

    const pushLine = (
      a0:number, l0:number, b0:number, r0:number, g0:number, bl0:number,
      a1:number, l1:number, b1:number, r1:number, g1:number, bl1:number,
    ) => {
      positions[ptr*3]   = a0/100; positions[ptr*3+1] = l0/100; positions[ptr*3+2] = bz(b0);
      colors[ptr*3] = r0; colors[ptr*3+1] = g0; colors[ptr*3+2] = bl0; ptr++;
      positions[ptr*3]   = a1/100; positions[ptr*3+1] = l1/100; positions[ptr*3+2] = bz(b1);
      colors[ptr*3] = r1; colors[ptr*3+1] = g1; colors[ptr*3+2] = bl1; ptr++;
    };

    for (let ri = 0; ri < G; ri++) {
      for (let gi = 0; gi < G; gi++) {
        for (let bi = 0; bi < G; bi++) {
          const p = ptMap.get(key(ri, gi, bi));
          if (!p) continue;
          const rp1 = ptMap.get(key(ri+1, gi,   bi));
          const gp1 = ptMap.get(key(ri,   gi+1, bi));
          const bp1 = ptMap.get(key(ri,   gi,   bi+1));
          if (rp1) pushLine(p.a,p.L,p.b,p.r,p.g,p.bl, rp1.a,rp1.L,rp1.b,rp1.r,rp1.g,rp1.bl);
          if (gp1) pushLine(p.a,p.L,p.b,p.r,p.g,p.bl, gp1.a,gp1.L,gp1.b,gp1.r,gp1.g,gp1.bl);
          if (bp1) pushLine(p.a,p.L,p.b,p.r,p.g,p.bl, bp1.a,bp1.L,bp1.b,bp1.r,bp1.g,bp1.bl);
        }
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions.subarray(0, ptr*3), 3));
    g.setAttribute('color',    new THREE.Float32BufferAttribute(colors.subarray(0, ptr*3), 3));
    return g;
  }, [lut]);

  return (
    <lineSegments geometry={geo}>
      <lineBasicMaterial vertexColors transparent opacity={0.50} />
    </lineSegments>
  );
}

// ── LUT point cloud ───────────────────────────────────────────────────────────

function PointCloud({ lut }: { lut: ICCLutData }) {
  const geo = useMemo(() => {
    const n         = lut.points.length;
    const positions = new Float32Array(n * 3);
    const colors    = new Float32Array(n * 3);

    lut.points.forEach((pt, i) => {
      positions[i*3]   = pt.a / 100;
      positions[i*3+1] = pt.L / 100;
      positions[i*3+2] = bz(pt.b);       // ← negated for right-hand system
      colors[i*3]   = pt.r;
      colors[i*3+1] = pt.g;
      colors[i*3+2] = pt.bl;
    });

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color',    new THREE.Float32BufferAttribute(colors,    3));
    return g;
  }, [lut]);

  return (
    <points geometry={geo}>
      <pointsMaterial
        vertexColors
        size={0.014}
        sizeAttenuation
        transparent
        opacity={0.80}
        depthWrite={false}
        /* ✅ Normal blending — additive was causing white-out with 15k+ points */
      />
    </points>
  );
}

// ── Axis labels ───────────────────────────────────────────────────────────────

function AxisLabels() {
  const s = { fontSize: 0.055, anchorX: 'center' as const, anchorY: 'middle' as const };
  return (
    <>
      {/* L* */}
      <Text position={[-0.13,  0,   0]} {...s} color="#555566">L*=0</Text>
      <Text position={[-0.14,  0.5, 0]} {...s} color="#888899">L*=50</Text>
      <Text position={[-0.14,  1,   0]} {...s} color="#aabbcc">L*=100</Text>
      <Text position={[ 0.09,  1.07,0]} {...s} color="#ccddee" fontSize={0.07}>L*</Text>

      {/* a* */}
      <Text position={[-1.5, 0.42, 0]} {...s} color="#22cc44">a*=−128</Text>
      <Text position={[ 1.5, 0.42, 0]} {...s} color="#dd2233">a*=+128</Text>
      <Text position={[ 0,   0.37, 0]} {...s} color="#8899aa" fontSize={0.05}>a*</Text>

      {/* b* — labels at their correct Z positions (Z = −b/100) */}
      {/* b*=+128 (yellow) is at Z=−1.28 (away from viewer) */}
      <Text position={[0, 0.42, -1.5]} {...s} color="#ddcc00">b*=+128</Text>
      {/* b*=−128 (blue) is at Z=+1.28 (towards viewer) */}
      <Text position={[0, 0.42,  1.5]} {...s} color="#3366dd">b*=−128</Text>
      <Text position={[0, 0.37, -0.1]} {...s} color="#8899aa" fontSize={0.05}>b*</Text>
    </>
  );
}

// ── Neutral L* axis (a=0, b=0, varying L*) ───────────────────────────────────

function NeutralAxis() {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, 0,1,0], 3));
    g.setAttribute('color',    new THREE.Float32BufferAttribute([0.2,0.2,0.2, 0.95,0.95,0.95], 3));
    return g;
  }, []);
  return <lineSegments geometry={geo}><lineBasicMaterial vertexColors transparent opacity={0.8} /></lineSegments>;
}

// ── Scene ─────────────────────────────────────────────────────────────────────

function Scene({ lut }: { lut: ICCLutData | null }) {
  return (
    <>
      <ambientLight intensity={0.4} />
      <OrbitControls
        target={[0, 0.5, 0]}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.7}
        zoomSpeed={1.2}
        makeDefault
      />

      <NeutralAxis />
      <LabAxes />

      <LabGrid L={0}   opacity={0.08} />
      <LabGrid L={25}  opacity={0.08} />
      <LabGrid L={50}  opacity={0.14} />
      <LabGrid L={75}  opacity={0.08} />
      <LabGrid L={100} opacity={0.08} />

      <LabRing L={0}   radius={0.25} opacity={0.18} color="#445566" />
      <LabRing L={50}  radius={1.28} opacity={0.30} color="#7788bb" />
      <LabRing L={100} radius={0.15} opacity={0.18} color="#aabbdd" />

      <AxisLabels />

      {lut && (
        <>
          <WireGrid   lut={lut} />
          <PointCloud lut={lut} />
        </>
      )}
    </>
  );
}

// ── Canvas export ─────────────────────────────────────────────────────────────

export default function LabScene({ lut }: { lut: ICCLutData | null }) {
  return (
    <Canvas
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      camera={{ fov: 50, near: 0.01, far: 100, position: [1.8, 1.2, 2.4] }}
      style={{ background: 'transparent' }}
    >
      <Scene lut={lut} />
    </Canvas>
  );
}
