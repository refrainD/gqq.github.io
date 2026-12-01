// 3D 粒子圣诞树场景：渲染、相机、交互、粒子特效
const MOBILE_QUERY = '(max-width: 900px)';
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

const TREE_HEIGHT = 5.8;
const TREE_RADIUS = 2.05;
const TREE_BASE_Y = 0.15;

const PALETTE = [0xff8ec7, 0xffc2e2, 0xb892ff, 0xfdf6ff, 0xff5fa2, 0x8a4fa8];
const PALETTE_WEIGHTS = [0.26, 0.2, 0.18, 0.2, 0.09, 0.07];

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
  renderer.setClearColor(0x0b0612, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 200);
  camera.position.set(0, 3.2, 11.2);

  const glowTexture = createGlowTexture(THREE);

  scene.add(createStarField(THREE, glowTexture, isMobile));

  // 礼物盒需要基础布光
  scene.add(new THREE.HemisphereLight(0xffc2e2, 0x1a0c20, 1.15));
  const keyLight = new THREE.DirectionalLight(0xffe0f0, 1.8);
  keyLight.position.set(4, 8, 5);
  scene.add(keyLight);

  const treeGroup = new THREE.Group();
  scene.add(treeGroup);

  // 地面光晕
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({
      map: glowTexture,
      color: 0xff5fa2,
      transparent: true,
      opacity: 0.22,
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

  // ---- 树顶库洛米 ----
  const heartTexture = createHeartTexture(THREE);
  const batTexture = createBatTexture(THREE);

  const topperHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xff8ec7,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  topperHalo.scale.setScalar(3.2);
  topperHalo.position.set(0, TREE_BASE_Y + TREE_HEIGHT + 0.2, 0);
  topperHalo.renderOrder = 0;
  treeGroup.add(topperHalo);

  const topperBaseY = TREE_BASE_Y + TREE_HEIGHT + 0.1;
  let topper = null;
  try {
    const topperTexture = await loadTexture(THREE, './assets/kuromi-topper.png');
    const topperHeight = isMobile ? 1.9 : 2.0;
    const topperRatio = topperTexture.image.width / topperTexture.image.height;
    topper = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: topperTexture,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      })
    );
    topper.scale.set(topperHeight * topperRatio, topperHeight, 1);
    topper.position.set(0, topperBaseY, 0);
    topper.renderOrder = 1;
    treeGroup.add(topper);
  } catch (error) {
    console.warn('[christmas] 树顶库洛米素材加载失败', error);
  }

  // ---- 挂在树上的爱心与小蝙蝠 ----
  const decorations = [];
  const decorationTextures = [heartTexture, batTexture];
  const decorationColors = [0xff8ec7, 0xb892ff, 0xfdf6ff];
  const decorationCount = isMobile ? 14 : 22;
  for (let i = 0; i < decorationCount; i++) {
    const t = 0.14 + Math.random() * 0.8;
    const radius = TREE_RADIUS * (1 - t) * 0.96 + 0.05;
    const angle = Math.random() * Math.PI * 2;
    const material = new THREE.SpriteMaterial({
      map: decorationTextures[i % decorationTextures.length],
      color: decorationColors[i % decorationColors.length],
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sprite = new THREE.Sprite(material);
    const scale = 0.26 + Math.random() * 0.2;
    sprite.scale.set(scale, scale, 1);
    sprite.position.set(
      Math.cos(angle) * radius,
      TREE_BASE_Y + t * TREE_HEIGHT,
      Math.sin(angle) * radius
    );
    sprite.userData.phase = Math.random() * Math.PI * 2;
    decorations.push(sprite);
    treeGroup.add(sprite);
  }

  // ---- 树下的小库洛米 ----
  let mascotTexture;
  try {
    mascotTexture = await loadTexture(THREE, './assets/kuromi-stand.png');
  } catch (error) {
    console.warn('[christmas] 库洛米立绘加载失败，使用内置图形', error);
    mascotTexture = createMascotTexture(THREE);
  }

  const mascotScale = isMobile ? 1.15 : 1.5;

  const mascotHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0xff8ec7,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  mascotHalo.scale.setScalar(mascotScale * 1.8);

  const mascot = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: mascotTexture,
      transparent: true,
      depthWrite: false,
    })
  );
  mascot.scale.set(mascotScale * 0.897, mascotScale, 1);
  mascot.position.set(isMobile ? 1.35 : 2.55, mascotScale * 0.5, 1.5);
  mascotHalo.position.copy(mascot.position);
  mascotHalo.renderOrder = 0;
  mascot.renderOrder = 1;
  scene.add(mascotHalo, mascot);

  let mascotClickHandler = null;
  function onMascotClick(handler) {
    mascotClickHandler = handler;
  }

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

  function updateRaycaster(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
  }

  function getHitPoint(clientX, clientY) {
    updateRaycaster(clientX, clientY);
    const hits = raycaster.intersectObject(hitSphere, false);
    if (hits.length > 0) return hits[0].point.clone();
    return new THREE.Vector3(0, 2.6, 1.4);
  }

  function isPointerOnMascot(clientX, clientY) {
    updateRaycaster(clientX, clientY);
    return raycaster.intersectObject(mascot, false).length > 0;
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
      color: 0xff8ec7,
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
        if (isPointerOnMascot(event.clientX, event.clientY)) {
          const worldPoint = new THREE.Vector3();
          mascot.getWorldPosition(worldPoint);
          worldPoint.y += 0.15;
          burstAt(worldPoint);
          if (mascotClickHandler) mascotClickHandler();
        } else {
          burstAt(getHitPoint(event.clientX, event.clientY));
        }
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
    topperHalo.scale.setScalar(3.2 * pulse);
    topperHalo.material.opacity = 0.26 + 0.28 * currentBrightness;
    if (topper) {
      topper.position.y = topperBaseY + Math.sin(time * 1.8) * 0.03;
      topper.material.rotation = Math.sin(time * 1.2) * 0.03;
    }

    for (const decoration of decorations) {
      decoration.material.opacity =
        (0.55 + 0.32 * Math.sin(time * 2 + decoration.userData.phase)) *
        (0.35 + 0.65 * currentBrightness);
    }

    mascot.position.y = mascotScale * 0.5 + Math.sin(time * 1.8) * 0.025;
    mascotHalo.position.copy(mascot.position);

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
    heartTexture,
    isMobile,
    onFrame,
    setLights,
    setBrightness,
    celebrate,
    burstAt,
    onMascotClick,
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
    color: 0xffd9ee,
    transparent: true,
    opacity: 0.5,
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
    {
      color: 0x1c0f22,
      ribbon: 0xff8ec7,
      size: [0.92, 0.76, 0.92],
      position: [1.6, 0.38, 0.9],
      rotation: 0.35,
    },
    {
      color: 0x2a1335,
      ribbon: 0xb892ff,
      size: [0.72, 0.9, 0.72],
      position: [-1.55, 0.45, 0.6],
      rotation: -0.5,
    },
    {
      color: 0xff8ec7,
      ribbon: 0x2a1335,
      size: [0.62, 0.56, 0.62],
      position: [0.45, 0.28, 1.72],
      rotation: 0.8,
    },
    {
      color: 0x160b1c,
      ribbon: 0xffc2e2,
      size: [0.56, 0.5, 0.56],
      position: [-0.85, 0.25, 1.55],
      rotation: 0.2,
    },
  ];

  for (const gift of gifts) {
    const [width, height, depth] = gift.size;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({ color: gift.color, roughness: 0.55, metalness: 0.15 })
    );
    box.position.set(...gift.position);
    box.rotation.y = gift.rotation;

    const ribbonMaterial = new THREE.MeshStandardMaterial({
      color: gift.ribbon,
      roughness: 0.35,
      metalness: 0.3,
      emissive: 0x2a0a1c,
      emissiveIntensity: 0.5,
    });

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

function createHeartTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';
  traceHeart(context, 64, 68, 50);
  context.fill();
  return toTexture(THREE, canvas);
}

function createBatTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff';

  const wing = (direction) => {
    context.save();
    context.translate(64, 0);
    context.scale(direction, 1);
    context.beginPath();
    context.moveTo(-8, 60);
    context.quadraticCurveTo(-34, 48, -52, 64);
    context.quadraticCurveTo(-36, 72, -48, 90);
    context.quadraticCurveTo(-28, 82, -22, 94);
    context.quadraticCurveTo(-16, 78, -8, 76);
    context.closePath();
    context.fill();
    context.restore();
  };

  wing(1);
  wing(-1);

  context.beginPath();
  context.ellipse(64, 72, 11, 16, 0, 0, Math.PI * 2);
  context.fill();

  context.beginPath();
  context.moveTo(54, 60);
  context.lineTo(50, 38);
  context.lineTo(63, 52);
  context.closePath();
  context.fill();
  context.beginPath();
  context.moveTo(74, 60);
  context.lineTo(78, 38);
  context.lineTo(65, 52);
  context.closePath();
  context.fill();

  return toTexture(THREE, canvas);
}

function traceHeart(context, cx, cy, size) {
  context.beginPath();
  context.moveTo(cx, cy + size * 0.42);
  context.bezierCurveTo(
    cx + size * 0.95,
    cy - size * 0.12,
    cx + size * 0.62,
    cy - size * 0.78,
    cx,
    cy - size * 0.3
  );
  context.bezierCurveTo(
    cx - size * 0.62,
    cy - size * 0.78,
    cx - size * 0.95,
    cy - size * 0.12,
    cx,
    cy + size * 0.42
  );
  context.closePath();
}

function createMascotTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const context = canvas.getContext('2d');

  // 恶魔尾巴
  context.strokeStyle = '#2a1335';
  context.lineWidth = 15;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(172, 262);
  context.bezierCurveTo(224, 270, 246, 228, 228, 198);
  context.stroke();
  context.fillStyle = '#ff5fa2';
  traceHeart(context, 228, 190, 16);
  context.fill();

  // 身体
  context.shadowColor = 'rgba(255, 142, 199, 0.5)';
  context.shadowBlur = 14;
  context.fillStyle = '#22102a';
  context.beginPath();
  context.ellipse(128, 240, 54, 58, 0, 0, Math.PI * 2);
  context.fill();
  context.shadowBlur = 0;
  context.fillStyle = 'rgba(253, 246, 255, 0.92)';
  context.beginPath();
  context.ellipse(128, 246, 30, 36, 0, 0, Math.PI * 2);
  context.fill();

  // 脚
  context.fillStyle = '#1a0f22';
  context.beginPath();
  context.ellipse(103, 292, 16, 10, 0, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.ellipse(153, 292, 16, 10, 0, 0, Math.PI * 2);
  context.fill();

  // 手
  context.beginPath();
  context.ellipse(76, 224, 14, 22, -0.3, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.ellipse(180, 224, 14, 22, 0.3, 0, Math.PI * 2);
  context.fill();

  // 兜帽两侧的尖角
  const flap = () => {
    context.beginPath();
    context.moveTo(92, 92);
    context.bezierCurveTo(56, 72, 30, 86, 26, 120);
    context.bezierCurveTo(22, 152, 36, 166, 48, 176);
    context.bezierCurveTo(56, 150, 68, 130, 92, 118);
    context.closePath();
    context.fill();
  };

  context.shadowColor = 'rgba(255, 142, 199, 0.5)';
  context.shadowBlur = 14;
  context.fillStyle = '#22102a';
  flap();
  context.save();
  context.translate(256, 0);
  context.scale(-1, 1);
  flap();
  context.restore();

  // 兜帽
  context.beginPath();
  context.moveTo(128, 40);
  context.bezierCurveTo(84, 40, 70, 82, 72, 124);
  context.bezierCurveTo(74, 158, 88, 176, 96, 188);
  context.lineTo(160, 188);
  context.bezierCurveTo(168, 176, 182, 158, 184, 124);
  context.bezierCurveTo(186, 82, 172, 40, 128, 40);
  context.closePath();
  context.fill();
  context.shadowBlur = 0;

  // 兜帽尖端的粉色绒球
  context.fillStyle = '#ff8ec7';
  context.beginPath();
  context.arc(34, 170, 13, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(222, 170, 13, 0, Math.PI * 2);
  context.fill();

  // 脸
  context.fillStyle = '#fdf6ff';
  context.beginPath();
  context.ellipse(128, 124, 46, 42, 0, 0, Math.PI * 2);
  context.fill();

  // 额头骷髅徽章
  context.fillStyle = '#fdf6ff';
  context.beginPath();
  context.moveTo(128, 56);
  context.bezierCurveTo(114, 56, 110, 66, 112, 76);
  context.bezierCurveTo(114, 82, 118, 84, 120, 87);
  context.lineTo(136, 87);
  context.bezierCurveTo(138, 84, 142, 82, 144, 76);
  context.bezierCurveTo(146, 66, 142, 56, 128, 56);
  context.closePath();
  context.fill();
  context.fillStyle = '#2a1335';
  traceHeart(context, 121, 70, 4.5);
  context.fill();
  traceHeart(context, 135, 70, 4.5);
  context.fill();

  // 眼睛
  context.fillStyle = '#1a0f22';
  context.beginPath();
  context.ellipse(110, 124, 5, 8, 0, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.ellipse(146, 124, 5, 8, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = 'rgba(255, 255, 255, 0.85)';
  context.beginPath();
  context.arc(112, 121, 1.6, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(148, 121, 1.6, 0, Math.PI * 2);
  context.fill();

  // 微笑与腮红
  context.strokeStyle = '#1a0f22';
  context.lineWidth = 3;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(120, 142);
  context.quadraticCurveTo(128, 150, 136, 142);
  context.stroke();
  context.fillStyle = 'rgba(255, 142, 199, 0.35)';
  context.beginPath();
  context.ellipse(96, 138, 8, 5, 0, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.ellipse(160, 138, 8, 5, 0, 0, Math.PI * 2);
  context.fill();

  // 领口蝴蝶结
  context.save();
  context.translate(128, 192);
  context.fillStyle = '#ff8ec7';
  context.beginPath();
  context.ellipse(-14, -2, 13, 9, -0.35, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.ellipse(14, -2, 13, 9, 0.35, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#ff5fa2';
  context.beginPath();
  context.arc(0, 0, 6, 0, Math.PI * 2);
  context.fill();
  context.restore();

  return toTexture(THREE, canvas);
}

function loadTexture(THREE, url) {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
      url,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        resolve(texture);
      },
      undefined,
      reject
    );
  });
}

function toTexture(THREE, canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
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
