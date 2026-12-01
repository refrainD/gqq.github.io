// 2D 粒子雪花，复用树场景的 THREE 实例
export function createSnow(THREE, scene, glowTexture, { mobile = false } = {}) {
  const count = mobile ? 320 : 640;
  const bounds = { x: 13, y: 14, z: 9 };

  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() * 2 - 1) * bounds.x;
    positions[i * 3 + 1] = Math.random() * bounds.y;
    positions[i * 3 + 2] = (Math.random() * 2 - 1) * bounds.z - 1;
    speeds[i] = 0.35 + Math.random() * 0.65;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));

  const material = new THREE.PointsMaterial({
    size: mobile ? 0.085 : 0.12,
    map: glowTexture,
    color: 0xffc2e2,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  let enabled = true;

  function update(dt, time) {
    if (!enabled) return;
    const array = geometry.attributes.position.array;
    for (let i = 0; i < count; i++) {
      const yIndex = i * 3 + 1;
      array[yIndex] -= speeds[i] * dt;
      array[i * 3] += Math.sin(time * 0.6 + phases[i]) * 0.12 * dt;

      if (array[yIndex] < -0.6) {
        array[yIndex] = bounds.y + Math.random() * 1.5;
        array[i * 3] = (Math.random() * 2 - 1) * bounds.x;
        array[i * 3 + 2] = (Math.random() * 2 - 1) * bounds.z - 1;
      }
    }
    geometry.attributes.position.needsUpdate = true;
  }

  function setEnabled(value) {
    enabled = value;
    points.visible = value;
  }

  return { update, setEnabled };
}
