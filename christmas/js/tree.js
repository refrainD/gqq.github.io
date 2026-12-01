// 3D 粒子圣诞树场景：渲染、相机、交互、粒子特效
const MOBILE_QUERY = '(max-width: 900px)';
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

const TREE_HEIGHT = 5.8;
const TREE_RADIUS = 2.05;
const TREE_BASE_Y = 0.15;

const PALETTE = [0xfff3cf, 0xf5c96a, 0x3ee6a8, 0x9fc6ff, 0xe85d75, 0xffb27a];
const PALETTE_WEIGHTS = [0.3, 0.22, 0.2, 0.14, 0.07, 0.07];

export async function createTreeScene(canvas) {
  const THREE = await import('three');
  const isMobile = window.matchMedia(MOBILE_QUERY).matches;
  const reduced = window.matchMedia(REDUCED_QUERY).matches;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.75 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x060b18, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 200);
  camera.position.set(0, 3.2, 11.2);

  const glowTexture = createGlowTexture(THREE);

  scene.add(createStarField(THREE, glowTexture, isMobile));

  // 礼物盒需要基础布光
  scene.add(new THREE.HemisphereLight(0x9db8ff, 0x160f22, 1.2));
  const keyLight = new THREE.DirectionalLight(0xffe3b8, 1.9);
  keyLight.position.set(4, 8, 5);
  scene.add(keyLight);

  const treeGroup = new THREE.Group();
  scene.add(treeGroup);

  // 地面光晕
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({
      map: glowTexture,
      color: 0x2fae7d,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.02;
  treeGroup.add(ground);

  createGifts(THREE, treeGroup);

  // ---- 树体粒子 ----
  const particleCount = isMobile ? 3600 : 7200;
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  const sizes = new Float32Array(particleCount);
  const phases = new Float32Array(particleCount);
  const paletteColors = PALETTE.map((hex) => new THREE.Color(hex));

  for (let i = 0; i < particleCount; i++) {
    // 底部更密，形成稳定的锥形轮廓
    const t = 1 - Math.sqrt(1 - Math.random());
    const maxRadius = TREE_RADIUS * (1 - t) + 0.03;
    const garland = Math.random() < 0.58;
    const radius = garland
      ? maxRadius * (0.93 + (Math.random() - 0.5) * 0.1)
      : maxRadius * Math.pow(Math.random(), 0.4);
    const angle = garland
      ? t * 16 * Math.PI * 2 + (Math.random() - 0.5) * 0.12
      : Math.random() * Math.PI * 2;

    positions[i * 3] = Math.cos(angle) * radius + (Math.random() - 0.5) * 0.03;
    positions[i * 3 + 1] = TREE_BASE_Y + t * TREE_HEIGHT + (Math.random() - 0.5) * 0.04;
    positions[i * 3 + 2] = Math.sin(angle) * radius + (Math.random() - 0.5) * 0.03;

    const colorIndex = pickWeighted(PALETTE_WEIGHTS);
    const color = paletteColors[colorIndex];
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;

    const ornament = colorIndex >= 4;
    sizes[i] = ornament
      ? 5.2 + Math.random() * 3.4
      : 2.1 + Math.random() * 2.7;
    phases[i] = Math.random();
  }

  const treeGeometry = new THREE.BufferGeometry();
  treeGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  treeGeometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  treeGeometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  treeGeometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const treeMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBrightness: { value: 1 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uTexture: { value: glowTexture },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;

      uniform float uTime;
      uniform float uBrightness;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float twinkle = 0.55 + 0.45 * sin(uTime * 1.7 + aPhase * 6.2831853);
        vAlpha = (0.4 + 0.6 * twinkle) * uBrightness;
        gl_PointSize = aSize * uPixelRatio * (10.0 / max(0.001, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTexture;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec4 tex = texture2D(uTexture, gl_PointCoord);
        float alpha = tex.a * vAlpha;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(vColor, alpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const treePoints = new THREE.Points(treeGeometry, treeMaterial);
  treePoints.frustumCulled = false;
  treeGroup.add(treePoints);

  // ---- 树顶星星 ----
  const starGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xffd77a,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  starGlow.scale.setScalar(2.6);
  starGlow.position.set(0, TREE_BASE_Y + TREE_HEIGHT + 0.4, 0);

  const starCore = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xfff6dd,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  starCore.scale.setScalar(1.1);
  starCore.position.copy(starGlow.position);

  treeGroup.add(starGlow, starCore);

  // ---- 点击爆裂粒子 ----
  const burstLimit = isMobile ? 160 : 260;
  const burstPositions = new Float32Array(burstLimit * 3);
  const burstColors = new Float32Array(burstLimit * 3);
  const burstGeometry = new THREE.BufferGeometry();
  burstGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(burstPositions, 3).setUsage(THREE.DynamicDrawUsage)
  );
  burstGeometry.setAttribute(
    'color',
    new THREE.BufferAttribute(burstColors, 3).setUsage(THREE.DynamicDrawUsage)
  );
  burstGeometry.setDrawRange(0, 0);

  const burstMaterial = new THREE.PointsMaterial({
    size: 0.17,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const burstPoints = new THREE.Points(burstGeometry, burstMaterial);
  burstPoints.frustumCulled = false;
  scene.add(burstPoints);

  const burstParticles = [];
  const rings = [];
  const ringGeometry = new THREE.RingGeometry(0.86, 1, 64);

  // 不可见的球体，用于把点击位置投射到树附近
  const hitSphere = new THREE.Mesh(
    new THREE.SphereGeometry(2.55, 16, 16),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitSphere.position.set(0, 2.9, 0);
  scene.add(hitSphere);

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  function getHitPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObject(hitSphere, false);
    if (hits.length > 0) return hits[0].point.clone();
    return new THREE.Vector3(0, 2.6, 1.4);
  }

  function spawnBurst(point) {
    const amount = isMobile ? 40 : 64;
    for (let i = 0; i < amount && burstParticles.length < burstLimit; i++) {
      const direction = new THREE.Vector3(
        Math.random() * 2 - 1,
        Math.random() * 2 - 1,
        Math.random() * 2 - 1
      ).normalize();
      burstParticles.push({
        pos: point.clone(),
        vel: direction.multiplyScalar(1.2 + Math.random() * 2.6),
        life: 0,
        ttl: 1.1 + Math.random() * 0.6,
        color: new THREE.Color(PALETTE[(Math.random() * PALETTE.length) | 0]),
      });
    }
  }

  function spawnRing(point) {
    const material = new THREE.MeshBasicMaterial({
      color: 0xf5c96a,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(ringGeometry, material);
    mesh.position.copy(point);
    mesh.quaternion.copy(camera.quaternion);
    mesh.scale.setScalar(0.4);
    scene.add(mesh);
    rings.push({ mesh, life: 0, ttl: 0.9 });
  }

  function burstAt(point) {
    spawnRing(point);
    spawnBurst(point);
  }

  function updateBursts(dt) {
    let written = 0;
    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const particle = burstParticles[i];
      particle.life += dt;
      if (particle.life >= particle.ttl) {
        burstParticles.splice(i, 1);
        continue;
      }
      particle.vel.y -= 1.4 * dt;
      particle.vel.multiplyScalar(0.985);
      particle.pos.addScaledVector(particle.vel, dt);

      burstPositions[written * 3] = particle.pos.x;
      burstPositions[written * 3 + 1] = particle.pos.y;
      burstPositions[written * 3 + 2] = particle.pos.z;
      burstColors[written * 3] = particle.color.r;
      burstColors[written * 3 + 1] = particle.color.g;
      burstColors[written * 3 + 2] = particle.color.b;
      written++;
    }
    burstGeometry.setDrawRange(0, written);
    burstGeometry.attributes.position.needsUpdate = true;
    burstGeometry.attributes.color.needsUpdate = true;

    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      ring.life += dt;
      const progress = ring.life / ring.ttl;
      if (progress >= 1) {
        scene.remove(ring.mesh);
        ring.mesh.material.dispose();
        rings.splice(i, 1);
        continue;
      }
      ring.mesh.quaternion.copy(camera.quaternion);
      ring.mesh.scale.setScalar(0.4 + progress * 2.8);
      ring.mesh.material.opacity = (1 - progress) * 0.7;
    }
  }

  function celebrate() {
    treeGroup.updateMatrixWorld(true);
    const t = 0.35 + Math.random() * 0.45;
    const radius = TREE_RADIUS * (1 - t) * 0.9;
    const angle = Math.random() * Math.PI * 2;
    const point = new THREE.Vector3(
      Math.cos(angle) * radius,
      TREE_BASE_Y + t * TREE_HEIGHT,
      Math.sin(angle) * radius
    );
    treeGroup.localToWorld(point);
    burstAt(point);
  }

  // ---- 灯光状态 ----
  let lightsOn = true;
  let brightnessLevel = 1;
  let targetBrightness = 1;
  let currentBrightness = 1;

  function setLights(on) {
    lightsOn = on;
    targetBrightness = on ? brightnessLevel : 0.16;
  }

  function setBrightness(value) {
    brightnessLevel = clamp(value, 0.1, 1);
    if (lightsOn) targetBrightness = brightnessLevel;
  }

  // ---- 指针交互 ----
  const pointers = new Map();
  let dragging = false;
  let dragMoved = 0;
  let lastX = 0;
  let lastY = 0;
  let downTime = 0;
  let pinchStartDistance = 0;
  let pinchStartZ = camera.position.z;
  let targetZ = camera.position.z;
  let targetRotation = 0;
  let chaseRotation = 0;
  let autoRotation = 0;
  let parallaxX = 0;
  let parallaxY = 0;

  function pointerDistance() {
    const values = [...pointers.values()];
    const dx = values[0].x - values[1].x;
    const dy = values[0].y - values[1].y;
    return Math.hypot(dx, dy) || 1;
  }

  canvas.addEventListener('pointerdown', (event) => {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      dragging = true;
      dragMoved = 0;
      lastX = event.clientX;
      lastY = event.clientY;
      downTime = performance.now();
      canvas.classList.add('is-grabbing');
      if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
    } else if (pointers.size === 2) {
      dragging = false;
      pinchStartDistance = pointerDistance();
      pinchStartZ = targetZ;
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    if (pointers.has(event.pointerId)) {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }

    if (pointers.size === 2) {
      const distance = pointerDistance();
      targetZ = clamp(pinchStartZ * (pinchStartDistance / distance), 6.5, 13);
      return;
    }

    if (dragging) {
      const dx = event.clientX - lastX;
      lastX = event.clientX;
      lastY = event.clientY;
      dragMoved += Math.abs(dx);
      targetRotation += dx * 0.005;
    } else {
      parallaxX = (event.clientX / window.innerWidth) * 2 - 1;
      parallaxY = (event.clientY / window.innerHeight) * 2 - 1;
    }
  });

  function endPointer(event) {
    pointers.delete(event.pointerId);

    if (pointers.size === 0) {
      if (dragging && dragMoved < 8 && performance.now() - downTime < 450) {
        burstAt(getHitPoint(event.clientX, event.clientY));
      }
      dragging = false;
      canvas.classList.remove('is-grabbing');
    }
    if (pointers.size < 2) {
      pinchStartDistance = 0;
    }
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      targetZ = clamp(targetZ + event.deltaY * 0.0016, 6.5, 13);
    },
    { passive: false }
  );

  // ---- 尺寸与帧循环 ----
  const frameCallbacks = [];
  const clock = new THREE.Clock();
  let animationId = 0;
  let resizeTimer = 0;

  function onFrame(callback) {
    frameCallbacks.push(callback);
  }

  function handleResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.75 : 2));
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    treeMaterial.uniforms.uPixelRatio.value = renderer.getPixelRatio();
  }

  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(handleResize, 150);
  });

  const ease = (dt, speed) => 1 - Math.exp(-speed * dt);

  function animate() {
    animationId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const time = clock.elapsedTime;

    autoRotation += dt * (reduced ? 0.02 : 0.12);
    chaseRotation += (targetRotation - chaseRotation) * ease(dt, 8);
    treeGroup.rotation.y = autoRotation + chaseRotation;

    const parallaxFactor = ease(dt, 3.2);
    camera.position.x += (parallaxX * 0.6 - camera.position.x) * parallaxFactor;
    camera.position.y += (3.2 - parallaxY * 0.3 - camera.position.y) * parallaxFactor;
    camera.position.z += (targetZ - camera.position.z) * ease(dt, 5);
    camera.lookAt(0, 3.4, 0);

    currentBrightness += (targetBrightness - currentBrightness) * ease(dt, 5);
    treeMaterial.uniforms.uTime.value = time;
    treeMaterial.uniforms.uBrightness.value = currentBrightness;

    const pulse = 1 + Math.sin(time * 1.6) * 0.08;
    starGlow.scale.setScalar(2.6 * pulse);
    starGlow.material.opacity = 0.4 + 0.4 * currentBrightness;
    starCore.scale.setScalar(1.1 + Math.sin(time * 2.2) * 0.06);

    updateBursts(dt);

    for (const callback of frameCallbacks) callback(dt, time);

    renderer.render(scene, camera);
  }

  function start() {
    if (!animationId) {
      clock.getDelta();
      animate();
    }
  }

  function stop() {
    if (animationId) {
      cancelAnimationFrame(animationId);
      animationId = 0;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });

  function snapshot() {
    renderer.render(scene, camera);
    return canvas.toDataURL('image/png');
  }

  start();

  return {
    THREE,
    scene,
    camera,
    glowTexture,
    isMobile,
    onFrame,
    setLights,
    setBrightness,
    celebrate,
    burstAt,
    snapshot,
    stop,
    start,
  };
}

function createGlowTexture(THREE) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(0.55, 'rgba(255,255,255,0.28)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createStarField(THREE, glowTexture, isMobile) {
  const count = isMobile ? 260 : 520;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const radius = 24 + Math.random() * 34;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi) * 0.6 + 9;
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    size: 0.5,
    map: glowTexture,
    color: 0xbfd4ff,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

function createGifts(THREE, group) {
  const gifts = [
    { color: 0xc94a5a, size: [0.92, 0.76, 0.92], position: [1.6, 0.38, 0.9], rotation: 0.35 },
    { color: 0x2f7a5c, size: [0.72, 0.9, 0.72], position: [-1.55, 0.45, 0.6], rotation: -0.5 },
    { color: 0xd9a441, size: [0.62, 0.56, 0.62], position: [0.45, 0.28, 1.72], rotation: 0.8 },
    { color: 0x7d6bb3, size: [0.56, 0.5, 0.56], position: [-0.85, 0.25, 1.55], rotation: 0.2 },
  ];

  const ribbonMaterial = new THREE.MeshStandardMaterial({
    color: 0xf5c96a,
    roughness: 0.35,
    metalness: 0.3,
    emissive: 0x3a2a05,
    emissiveIntensity: 0.6,
  });

  for (const gift of gifts) {
    const [width, height, depth] = gift.size;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({ color: gift.color, roughness: 0.55, metalness: 0.15 })
    );
    box.position.set(...gift.position);
    box.rotation.y = gift.rotation;

    const ribbonA = new THREE.Mesh(
      new THREE.BoxGeometry(width * 1.02, height * 1.02, depth * 0.16),
      ribbonMaterial
    );
    const ribbonB = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.16, height * 1.02, depth * 1.02),
      ribbonMaterial
    );
    box.add(ribbonA, ribbonB);
    group.add(box);
  }
}

function pickWeighted(weights) {
  let value = Math.random();
  for (let i = 0; i < weights.length; i++) {
    value -= weights[i];
    if (value <= 0) return i;
  }
  return weights.length - 1;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
