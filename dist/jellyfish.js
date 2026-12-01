import * as THREE from './vendor/three.module.js';

// A soft bell, scalloped margin, oral arms and fine trailing tentacles.
// The two tentacle meshes deform on the GPU; no geometry is rebuilt per frame.
export function createJellyfish(palette) {
  const group = new THREE.Group();
  const clock = { value: 0 };
  const current = { value: new THREE.Vector2() };
  const activity = { value: 0 };
  let swimTime = 0;
  const materials = [];
  const glass = (options = {}) => {
    const material = new THREE.MeshPhysicalMaterial({
      color: palette.glass, roughness: .13, metalness: .02,
      transmission: .88, thickness: .22, ior: 1.33,
      clearcoat: 1, clearcoatRoughness: .08,
      iridescence: .9, iridescenceIOR: 1.28,
      iridescenceThicknessRange: [180, 470], dispersion: 1.8,
      attenuationColor: new THREE.Color(palette.tint), attenuationDistance: 3,
      envMapIntensity: .95, side: THREE.DoubleSide, ...options,
    });
    materials.push(material);
    return material;
  };
  const bell = new THREE.Group();
  group.add(bell);

  const vertices = [], indices = [];
  const rows = 40, columns = 96;
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    const angle = t * Math.PI / 2;
    for (let col = 0; col <= columns; col++) {
      const theta = col / columns * Math.PI * 2;
      const scallop = Math.sin(theta * 16);
      const edge = Math.pow(t, 10);
      const radius = Math.sin(angle) * 1.12 * (1 + .045 * scallop * edge);
      vertices.push(radius * Math.cos(theta), .38 + Math.cos(angle) * .86 - .055 * edge * scallop, radius * Math.sin(theta));
      if (row < rows && col < columns) {
        const a = row * (columns + 1) + col, b = a + columns + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const shellGeometry = new THREE.BufferGeometry();
  shellGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  shellGeometry.setIndex(indices);
  shellGeometry.computeVertexNormals();
  const shell = new THREE.Mesh(shellGeometry, glass({ transmission: .93, thickness: .14 }));
  bell.add(shell);

  // A very light lining gives the transparent bell a readable silhouette.
  const lining = new THREE.Mesh(shellGeometry, glass({ transmission: .72, transparent: true, opacity: .22, roughness: .24, emissive: new THREE.Color(palette.tint), emissiveIntensity: .10, depthWrite: false }));
  lining.scale.set(.94, .94, .94); lining.position.y = .035; bell.add(lining);

  const rimPoints = [];
  for (let i = 0; i <= 192; i++) {
    const angle = i / 192 * Math.PI * 2;
    const radius = 1.12 * (1 + .045 * Math.sin(angle * 16));
    rimPoints.push(new THREE.Vector3(radius * Math.cos(angle), .38 - .055 * Math.sin(angle * 16), radius * Math.sin(angle)));
  }
  const rim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPoints), 192, .016, 6, true), glass({ transmission: .5, emissive: new THREE.Color(palette.edge), emissiveIntensity: .18 }));
  bell.add(rim);

  // Delicate radial canals run underneath the dome.
  const canalMaterial = new THREE.MeshBasicMaterial({ color: palette.edge, transparent: true, opacity: .28, depthWrite: false });
  for (let i = 0; i < 12; i++) {
    const theta = i / 12 * Math.PI * 2;
    const points = [];
    for (let j = 0; j <= 32; j++) {
      const angle = j / 32 * Math.PI / 2;
      const radius = 1.10 * Math.sin(angle);
      points.push(new THREE.Vector3(radius * Math.cos(theta), .38 + .83 * Math.cos(angle), radius * Math.sin(theta)));
    }
    bell.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, .0045, 4, false), canalMaterial));
  }

  const coreMaterial = new THREE.MeshPhysicalMaterial({ color: palette.tint, transmission: .6, roughness: .25, transparent: true, opacity: .35, emissive: new THREE.Color(palette.tint), emissiveIntensity: .25, depthWrite: false });
  for (let i = 0; i < 4; i++) {
    const angle = i / 4 * Math.PI * 2;
    const core = new THREE.Mesh(new THREE.SphereGeometry(.21, 20, 12), coreMaterial);
    core.position.set(Math.cos(angle) * .24, .62, Math.sin(angle) * .24);
    core.scale.set(1, .36, 1.35); bell.add(core);
  }

  function createTrails(count, broad) {
    const positions = [], flow = [], phases = [], triangles = [];
    const segments = broad ? 72 : 48, sides = broad ? 12 : 6;
    for (let i = 0; i < count; i++) {
      const phase = i / count * Math.PI * 2 + (broad ? .6 : 0);
      const radius = broad ? .25 : .98;
      const length = broad ? 2.05 + .22 * Math.sin(i * 2) : 2.25 + .48 * Math.sin(i * 2.4);
      const offset = positions.length / 3;
      for (let row = 0; row <= segments; row++) {
        const t = row / segments;
        const width = broad ? (.09 + .07 * Math.sin(t * 19 + phase)) * Math.pow(1 - t, .5) + .003 : .009 * Math.pow(1 - t, .65) + .0015;
        const cx = Math.cos(phase) * radius + Math.sin(t * 6 + phase) * .10 * t;
        const cz = Math.sin(phase) * radius + Math.cos(t * 5 + phase) * .10 * t;
        const twist = phase + t * (broad ? 9 : 2);
        for (let col = 0; col <= sides; col++) {
          const angle = col / sides * Math.PI * 2;
          const a = Math.cos(angle) * width;
          const b = Math.sin(angle) * (broad ? .012 * (1 - t) + .002 : width);
          positions.push(cx + a * Math.cos(twist) - b * Math.sin(twist), .35 - t * length, cz + a * Math.sin(twist) + b * Math.cos(twist));
          flow.push(t); phases.push(phase);
          if (row < segments && col < sides) {
            const k = offset + row * (sides + 1) + col;
            triangles.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1);
          }
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 1));
    geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
    geometry.setIndex(triangles); geometry.computeVertexNormals();
    // Include shader displacement in the culling bounds.
    geometry.computeBoundingSphere(); geometry.boundingSphere.radius += 1.6;
    const material = glass({ transmission: broad ? .64 : .35, roughness: .2, emissive: new THREE.Color(palette.edge), emissiveIntensity: broad ? .08 : .2 });
    material.onBeforeCompile = shader => {
      shader.uniforms.uSwimTime = clock;
      shader.uniforms.uCurrent = current;
      shader.uniforms.uActivity = activity;
      shader.vertexShader = `uniform float uSwimTime; uniform vec2 uCurrent; uniform float uActivity; attribute float aFlow; attribute float aPhase;\n${shader.vertexShader}`;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float drag = pow(aFlow, 1.5);
        float wave = 1.0 + uActivity * 1.3;
        transformed.x += sin(uSwimTime * 1.25 - aFlow * 6.0 + aPhase) * drag * 0.27 * wave;
        transformed.z += cos(uSwimTime * 1.05 - aFlow * 5.0 + aPhase) * drag * 0.23 * wave;
        transformed.y += sin(uSwimTime * 1.7 - aFlow * 4.5 + aPhase) * drag * 0.065;
        transformed.x += uCurrent.x * drag * 0.72;
        transformed.y -= uCurrent.y * drag * 0.42;
        transformed.z += uCurrent.y * sin(aPhase) * drag * 0.25;
      `);
    };
    material.customProgramCacheKey = () => 'jellyfish-trails-pointer-v2';
    const mesh = new THREE.Mesh(geometry, material);
    group.add(mesh);
    return mesh;
  }
  const oralArms = createTrails(5, true);
  const tentacles = createTrails(24, false);
  const rippleMaterial = new THREE.MeshBasicMaterial({ color: palette.edge, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const rippleGeometry = new THREE.TorusGeometry(1, .006, 4, 96);
  const ripples = [0, 1].map(index => {
    const mesh = new THREE.Mesh(rippleGeometry, rippleMaterial.clone());
    mesh.position.set(0, .45, -.25 - index * .12);
    group.add(mesh);
    return mesh;
  });
  let rippleAge = 10, previousKick = 0;

  return {
    group,
    setHandoff(amount) {
      group.traverse(object => {
        if (!object.isMesh) return;
        const material = object.material;
        if (material.userData.originalOpacity === undefined) {
          material.userData.originalOpacity = material.opacity;
          material.userData.originalTransparent = material.transparent;
        }
        const transparent = amount > 0 || material.userData.originalTransparent;
        if (material.transparent !== transparent) { material.transparent = transparent; material.needsUpdate = true; }
        material.opacity = material.userData.originalOpacity * (1 - amount);
      });
    },
    update(time, reduced = false, motion = {}, delta = 1 / 60) {
      const energy = reduced ? 0 : (motion.energy || 0);
      const kick = reduced ? 0 : (motion.kick || 0);
      swimTime = reduced ? 0 : swimTime + delta * (1 + energy * 1.15);
      clock.value = swimTime;
      current.value.set(reduced ? 0 : (motion.flowX || 0), reduced ? 0 : (motion.flowY || 0));
      activity.value = energy;
      const pulse = reduced ? 0 : Math.sin(swimTime * 1.8);
      const radial = 1 + pulse * (.075 + energy * .055) - kick * .13;
      bell.scale.set(radial, 1 - pulse * .095 + kick * .14, radial);
      // The attachment ring follows the bell; trailing tips lag in the shader.
      tentacles.scale.set(radial, 1, radial);
      oralArms.rotation.y = reduced ? 0 : Math.sin(swimTime * .35) * .1 + (motion.flowX || 0) * .12;
      coreMaterial.emissiveIntensity = .25 + energy * .55 + kick * .3;
      rim.material.emissiveIntensity = .18 + energy * .42;
      canalMaterial.opacity = .28;
      if (kick > previousKick + .15) rippleAge = 0;
      previousKick = kick;
      rippleAge += delta;
      ripples.forEach((ring, i) => {
        const age = rippleAge - i * .16;
        const phase = Math.max(0, age / 1.25);
        ring.visible = !reduced && age >= 0 && phase < 1;
        ring.scale.setScalar(.8 + phase * 1.65);
        ring.material.opacity = ring.visible ? (1 - phase) * .42 : 0;
      });
    },
    setPalette(next) {
      for (const material of materials) {
        material.color.set(next.glass);
        material.attenuationColor.set(next.tint);
        if (material.emissive.getHex() !== 0) material.emissive.set(next.edge);
      }
      canalMaterial.color.set(next.edge);
      coreMaterial.color.set(next.tint); coreMaterial.emissive.set(next.tint);
      for (const ring of ripples) ring.material.color.set(next.edge);
    },
  };
}
