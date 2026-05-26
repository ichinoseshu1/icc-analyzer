'use client';

/**
 * Mode2 — Comparison 3-D scene
 *
 * Visual design
 * ─────────────
 *  Main profile nodes  →  small cubes (InstancedMesh / BoxGeometry)
 *                          coloured by DEVICE RGB — shows the scanner's actual colour mapping
 *
 *  Comparison diff     →  spheres (InstancedMesh / SphereGeometry)
 *                          green  = comparison gamut WIDER  at this device coord
 *                          red    = comparison gamut NARROWER
 *                          radius ∝ |ΔC*|  (nearly invisible for tiny diffs; large for major ones)
 *
 *  Wire grid           →  thin grey lines for structural context (opacity-controlled)
 *
 * Right-handed Lab → Three.js mapping (same as LabScene):
 *   X =  a* / 100
 *   Y =  L* / 100
 *   Z = −b* / 100
 */

import React, { useMemo, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Text } from '@react-three/drei';
import * as THREE from 'three';
import type { ICCLutData } from '@/app/lib/icc/types';
import type { DiffPoint } from '@/app/lib/icc/compare';
import { normaliseDiff } from '@/app/lib/icc/compare';

const bz = (b: number) => -b / 100;

// ── Shared reference geometry (same as LabScene) ──────────────────────────────

function LabAxes() {
  const geo = useMemo(() => {
    const verts: number[] = [], cols: number[] = [];
    const push = (
      x1:number,y1:number,z1:number, x2:number,y2:number,z2:number,
      r1:number,g1:number,b1:number, r2:number,g2:number,b2:number,
    ) => { verts.push(x1,y1,z1,x2,y2,z2); cols.push(r1,g1,b1,r2,g2,b2); };
    push(0,0,0,0,1,0, 0.25,0.25,0.25,0.9,0.9,0.9);
    push(-1.5,0.5,0,1.5,0.5,0, 0.05,0.75,0.15,0.9,0.1,0.1);
    push(0,0.5,-1.5,0,0.5,1.5, 0.9,0.85,0.0,0.1,0.3,0.9);
    for (const L of [25,50,75,100]) {
      const y=L/100;
      push(-0.04,y,0,0.04,y,0, 0.5,0.5,0.5,0.5,0.5,0.5);
      push(0,y,-0.04,0,y,0.04, 0.5,0.5,0.5,0.5,0.5,0.5);
    }
    for (const a of [-100,-50,50,100]) { const x=a/100; push(x,0.46,0,x,0.54,0, 0.5,0.5,0.5,0.5,0.5,0.5); }
    for (const b of [-100,-50,50,100]) { const z=bz(b); push(0,0.46,z,0,0.54,z, 0.5,0.5,0.5,0.5,0.5,0.5); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('color',    new THREE.Float32BufferAttribute(cols,  3));
    return g;
  }, []);
  return <lineSegments geometry={geo}><lineBasicMaterial vertexColors transparent opacity={0.85} /></lineSegments>;
}

function LabRing({ L, radius=1.28, segments=128, color='#ffffff', opacity=0.2 }: {
  L:number; radius?:number; segments?:number; color?:string; opacity?:number;
}) {
  const geo = useMemo(() => {
    const verts: number[] = [];
    for (let i=0;i<segments;i++) {
      if (i%2!==0) continue;
      const t0=(i/segments)*Math.PI*2, t1=((i+1)/segments)*Math.PI*2;
      verts.push(Math.cos(t0)*radius,L/100,-Math.sin(t0)*radius,
                 Math.cos(t1)*radius,L/100,-Math.sin(t1)*radius);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts,3));
    return g;
  }, [L,radius,segments]);
  return <lineSegments geometry={geo}><lineBasicMaterial color={color} transparent opacity={opacity}/></lineSegments>;
}

function LabGrid({ L, size=1.5, divisions=6, opacity=0.10 }: {
  L:number; size?:number; divisions?:number; opacity?:number;
}) {
  const geo = useMemo(() => {
    const verts: number[] = [], y=L/100, step=(size*2)/divisions;
    for (let i=0;i<=divisions;i++) {
      const v=-size+i*step;
      verts.push(v,y,-size,v,y,size,-size,y,v,size,y,v);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts,3));
    return g;
  }, [L,size,divisions]);
  return <lineSegments geometry={geo}><lineBasicMaterial color="#5566aa" transparent opacity={opacity}/></lineSegments>;
}

function NeutralAxis() {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0,0,1,0],3));
    g.setAttribute('color',    new THREE.Float32BufferAttribute([0.2,0.2,0.2,0.95,0.95,0.95],3));
    return g;
  }, []);
  return <lineSegments geometry={geo}><lineBasicMaterial vertexColors transparent opacity={0.8}/></lineSegments>;
}

function AxisLabels() {
  const s = { fontSize:0.055, anchorX:'center' as const, anchorY:'middle' as const };
  return (
    <>
      <Text position={[-0.13,0,0]}   {...s} color="#555566">L*=0</Text>
      <Text position={[-0.14,0.5,0]} {...s} color="#888899">L*=50</Text>
      <Text position={[-0.14,1,0]}   {...s} color="#aabbcc">L*=100</Text>
      <Text position={[0.09,1.07,0]} {...s} color="#ccddee" fontSize={0.07}>L*</Text>
      <Text position={[-1.5,0.42,0]} {...s} color="#22cc44">a*=−128</Text>
      <Text position={[1.5,0.42,0]}  {...s} color="#dd2233">a*=+128</Text>
      <Text position={[0,0.37,0]}    {...s} color="#8899aa" fontSize={0.05}>a*</Text>
      <Text position={[0,0.42,-1.5]} {...s} color="#ddcc00">b*=+128</Text>
      <Text position={[0,0.42,1.5]}  {...s} color="#3366dd">b*=−128</Text>
      <Text position={[0,0.37,-0.1]} {...s} color="#8899aa" fontSize={0.05}>b*</Text>
    </>
  );
}

// ── Thin gray wire grid (structural context) ──────────────────────────────────

function GrayWireGrid({ lut, opacity }: { lut: ICCLutData; opacity: number }) {
  const geo = useMemo(() => {
    const G = lut.gridSize, pts = lut.points;
    if (!G || G < 2 || !isFinite(G) || pts.length === 0) return new THREE.BufferGeometry();
    const key = (ri:number,gi:number,bi:number) => ri*G*G+gi*G+bi;
    const ptMap = new Map<number, typeof pts[0]>();
    pts.forEach(pt => ptMap.set(key(pt.ri,pt.gi,pt.bi), pt));
    const positions = new Float32Array(3*(G-1)*G*G*2*3);
    let ptr = 0;
    const push2 = (a0:number,l0:number,b0:number,a1:number,l1:number,b1:number) => {
      positions[ptr*3]=a0/100; positions[ptr*3+1]=l0/100; positions[ptr*3+2]=bz(b0); ptr++;
      positions[ptr*3]=a1/100; positions[ptr*3+1]=l1/100; positions[ptr*3+2]=bz(b1); ptr++;
    };
    for (let ri=0;ri<G;ri++) for (let gi=0;gi<G;gi++) for (let bi=0;bi<G;bi++) {
      const p=ptMap.get(key(ri,gi,bi)); if (!p) continue;
      const rp1=ptMap.get(key(ri+1,gi,bi)), gp1=ptMap.get(key(ri,gi+1,bi)), bp1=ptMap.get(key(ri,gi,bi+1));
      if (rp1) push2(p.a,p.L,p.b,rp1.a,rp1.L,rp1.b);
      if (gp1) push2(p.a,p.L,p.b,gp1.a,gp1.L,gp1.b);
      if (bp1) push2(p.a,p.L,p.b,bp1.a,bp1.L,bp1.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions.subarray(0,ptr*3),3));
    return g;
  }, [lut]);
  return <lineSegments geometry={geo}><lineBasicMaterial color="#778899" transparent opacity={opacity}/></lineSegments>;
}

// ── Main profile: small CUBES coloured by device RGB ─────────────────────────
//
//   KEY: mesh is built imperatively in useMemo so that instanceColor is set
//   BEFORE React Three Fiber's first render pass.  This ensures Three.js
//   compiles the shader with USE_INSTANCING_COLOR defined; otherwise the
//   colour uniform is never hooked up and every instance renders black.

function MainCubeCloud({ lut, opacity }: { lut: ICCLutData; opacity: number }) {
  const mesh = useMemo(() => {
    const pts = lut.points;
    if (pts.length === 0) return null;

    const geo = new THREE.BoxGeometry(0.012, 0.012, 0.012);
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false });
    const m   = new THREE.InstancedMesh(geo, mat, pts.length);

    const dummy = new THREE.Object3D();
    const col   = new THREE.Color();
    pts.forEach((pt, i) => {
      dummy.position.set(pt.a / 100, pt.L / 100, bz(pt.b));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, col.setRGB(pt.r, pt.g, pt.bl));
    });
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor!.needsUpdate = true;
    return m;
  }, [lut]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync opacity slider without rebuilding the mesh
  useEffect(() => {
    if (mesh) (mesh.material as THREE.MeshBasicMaterial).opacity = opacity;
  }, [mesh, opacity]);

  if (!mesh) return null;
  return <primitive object={mesh} />;
}

// ── Comparison diff: SPHERES scaled by |ΔC*| ─────────────────────────────────
//
//   Sphere shape contrasts with cubes → immediately distinguishable.
//   Variable radius (∝ |ΔC*|) lets the viewer read magnitude at a glance.
//   Colour: green = comparison gamut wider, red = narrower.
//
//   Size mapping (world units):  radius = BASE + RANGE × t,  t = |ΔC*| / maxAbs
//   Tiny differences are near-invisible; large differences are prominent.

const SPHERE_BASE  = 0.005;
const SPHERE_RANGE = 0.018;
const MIN_DC_FRAC  = 0.04;   // hide if |ΔC*| < 4 % of max (reduces noise)

function DiffSphereCloud({ diff, opacity }: { diff: DiffPoint[]; opacity: number }) {
  const { maxAbs, visible } = useMemo(() => {
    const { maxAbs } = normaliseDiff(diff);
    const visible = diff.filter(d => Math.abs(d.dC) / maxAbs >= MIN_DC_FRAC);
    return { maxAbs, visible };
  }, [diff]);

  const mesh = useMemo(() => {
    if (visible.length === 0) return null;

    // radius=1 base sphere — scaled per-instance in world space
    const geo = new THREE.SphereGeometry(1, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false });
    const m   = new THREE.InstancedMesh(geo, mat, visible.length);

    const dummy = new THREE.Object3D();
    const col   = new THREE.Color();
    visible.forEach((d, i) => {
      dummy.position.set(d.a / 100, d.L / 100, bz(d.b));
      const t = Math.abs(d.dC) / maxAbs;          // 0–1
      dummy.scale.setScalar(SPHERE_BASE + SPHERE_RANGE * t);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (d.dC >= 0) {
        col.setRGB(0.0, 0.30 + 0.70 * t, 0.05 + 0.15 * t);   // green (wider)
      } else {
        col.setRGB(0.30 + 0.70 * t, 0.02, 0.02);               // red   (narrower)
      }
      m.setColorAt(i, col);
    });
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor!.needsUpdate = true;
    return m;
  }, [visible, maxAbs]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync opacity slider without rebuilding the mesh
  useEffect(() => {
    if (mesh) (mesh.material as THREE.MeshBasicMaterial).opacity = opacity;
  }, [mesh, opacity]);

  if (!mesh) return null;
  return <primitive object={mesh} />;
}

// ── Scene ─────────────────────────────────────────────────────────────────────

interface ComparisonSceneProps {
  lut:          ICCLutData | null;
  diff:         DiffPoint[] | null;
  wireOpacity:  number;   // 0–1
  gamutOpacity: number;   // 0–1
}

function Scene({ lut, diff, wireOpacity, gamutOpacity }: ComparisonSceneProps) {
  return (
    <>
      <ambientLight intensity={0.6} />
      <OrbitControls
        target={[0,0.5,0]} enableDamping dampingFactor={0.08}
        rotateSpeed={0.7} zoomSpeed={1.2} makeDefault
      />

      <NeutralAxis />
      <LabAxes />

      <LabGrid L={0}   opacity={0.07} />
      <LabGrid L={25}  opacity={0.07} />
      <LabGrid L={50}  opacity={0.12} />
      <LabGrid L={75}  opacity={0.07} />
      <LabGrid L={100} opacity={0.07} />

      <LabRing L={0}   radius={0.25} opacity={0.15} color="#445566" />
      <LabRing L={50}  radius={1.28} opacity={0.25} color="#7788bb" />
      <LabRing L={100} radius={0.15} opacity={0.15} color="#aabbdd" />

      <AxisLabels />

      {/* Wire grid — thin structural lines (grey) */}
      {lut && <GrayWireGrid lut={lut} opacity={wireOpacity * 0.6} />}

      {/* Main profile nodes as RGB-coloured cubes */}
      {lut && <MainCubeCloud lut={lut} opacity={wireOpacity} />}

      {/* Comparison diff as variable-size green / red spheres */}
      {diff && diff.length > 0 && <DiffSphereCloud diff={diff} opacity={gamutOpacity} />}
    </>
  );
}

// ── Canvas export ─────────────────────────────────────────────────────────────

export default function ComparisonScene(props: ComparisonSceneProps) {
  return (
    <Canvas
      gl={{ antialias:true, alpha:true, powerPreference:'high-performance' }}
      camera={{ fov:50, near:0.01, far:100, position:[1.8,1.2,2.4] }}
      style={{ background:'transparent' }}
    >
      <Scene {...props} />
    </Canvas>
  );
}
