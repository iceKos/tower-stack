import * as THREE from './vendor/three.module.js';

const scenes = {
  city: { sun: 0xffe4b5, sky: 0xd8f4ff, ground: 0xb5a894, daylight: 2.65, ambient: 1.85, glow: 0 },
  harbor: { sun: 0xffae76, sky: 0xffdedd, ground: 0xa47872, daylight: 2.45, ambient: 1.95, glow: 0.04 },
  night: { sun: 0x97c4ff, sky: 0xb8b3ff, ground: 0x382d73, daylight: 1.7, ambient: 1.7, glow: 0.33 },
};

export function createTowerScene(canvas, { facade, lobbyArt, floorHeight, baseWidth, dropDistance, effectMs }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  const ambient = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.position.set(-430, 830, 540);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -680, right: 680, top: 660, bottom: -420, near: 50, far: 1800 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.7;
  scene.add(ambient, sun, sun.target);

  const cube = new THREE.BoxGeometry(1, 1, 1);
  const sphere = new THREE.SphereGeometry(1, 8, 6);
  const steel = new THREE.MeshStandardMaterial({ color: 0xffb92c, roughness: 0.56 });
  const beamTrim = new THREE.MeshStandardMaterial({ color: 0xbc651d, roughness: 0.6 });
  const cableMaterial = new THREE.MeshStandardMaterial({ color: 0x414855, roughness: 0.8 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0xe9c8a7, roughness: 0.88 });
  const stone = new THREE.MeshStandardMaterial({ color: 0xaca0a0, roughness: 1 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x337f9f, roughness: 0.27, metalness: 0.2 });
  const darkGlass = new THREE.MeshStandardMaterial({ color: 0x24536b, roughness: 0.48 });
  const edgeFrame = new THREE.MeshStandardMaterial({ color: 0x296e75, roughness: 0.55 });
  const gold = new THREE.MeshBasicMaterial({ color: 0xffde73, transparent: true, depthWrite: false });

  function textureFor(image) {
    const texture = new THREE.Texture();
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    function upload() {
      texture.image = image;
      texture.needsUpdate = true;
    }
    if (image.complete && image.naturalWidth) upload();
    else image.addEventListener('load', upload, { once: true });
    return texture;
  }
  const fronts = new Map();
  function floorMaterial(site, level) {
    const sheet = facade(site, level);
    if (!fronts.has(sheet)) {
      const map = new THREE.CanvasTexture(sheet);
      map.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.MeshStandardMaterial({
        map, roughness: 0.38, emissiveMap: map, emissive: 0xffffff,
        emissiveIntensity: site === 'night' ? 0.85 : 0.13,
      });
      fronts.set(sheet, material);
    }
    return fronts.get(sheet);
  }
  const lobbyFront = new THREE.MeshStandardMaterial({
    map: textureFor(lobbyArt), transparent: true, alphaTest: 0.32, roughness: 0.8, color: 0xeeeeee,
    emissive: 0x80a5d7,
  });
  const depth = 80;

  function block(parent, material, x, y, z, width, height, length, shadows = false) {
    const mesh = new THREE.Mesh(cube, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, length);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    parent.add(mesh);
    return mesh;
  }

  const axis = new THREE.Vector3(0, 1, 0);
  const difference = new THREE.Vector3();
  function placeRod(mesh, a, b, size) {
    difference.subVectors(b, a);
    mesh.scale.set(size, difference.length(), size);
    mesh.position.copy(a).addScaledVector(difference, 0.5);
    mesh.quaternion.setFromUnitVectors(axis, difference.normalize());
  }
  function rod(parent, material, a, b, size) {
    const mesh = new THREE.Mesh(cube, material);
    parent.add(mesh);
    placeRod(mesh, new THREE.Vector3(...a), new THREE.Vector3(...b), size);
    return mesh;
  }

  function batchCraneParts(group) {
    const batches = new Map();
    for (const part of group.children) {
      const key = part.material.id + ':' + part.castShadow;
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(part);
    }
    for (const parts of batches.values()) {
      if (parts.length < 2) continue;
      const first = parts[0];
      const batch = new THREE.InstancedMesh(cube, first.material, parts.length);
      batch.castShadow = first.castShadow;
      batch.receiveShadow = first.receiveShadow;
      for (const [index, part] of parts.entries()) {
        part.updateMatrix();
        batch.setMatrixAt(index, part.matrix);
      }
      batch.instanceMatrix.needsUpdate = true;
      group.remove(...parts);
      group.add(batch);
    }
  }

  const foundation = new THREE.Group();
  scene.add(foundation);
  block(foundation, concrete, 0, -2, 0, baseWidth * 1.3, 6, depth + 20, true);
  block(foundation, darkGlass, 0, floorHeight / 2, 0, baseWidth - 7, floorHeight - 8, depth - 5, true);
  block(foundation, concrete, 0, floorHeight - 3, 0, baseWidth, 6, depth, true);
  for (const side of [-1, 1]) {
    for (let n = -3; n <= 3; n++) {
      block(foundation, edgeFrame, side * (baseWidth / 2 - 1.4), floorHeight / 2, n * 10, 3, floorHeight - 8, 1.8);
    }
  }
  const entrance = new THREE.Mesh(new THREE.PlaneGeometry(baseWidth * 1.286, floorHeight + 16), lobbyFront);
  entrance.position.set(0, (floorHeight - 12) / 2, depth / 2 + 0.4);
  foundation.add(entrance);

  const balconyPaint = new THREE.MeshStandardMaterial({ color: 0xfff4cf });
  const leaves = new THREE.MeshStandardMaterial({ color: 0x58be59, flatShading: true });
  function makeFloor() {
    const model = new THREE.Group();
    scene.add(model);
    const body = block(model, glass, 0, floorHeight / 2, 0, 1, floorHeight - 8, depth - 4, true);
    const roof = block(model, concrete, 0, floorHeight - 2, 0, 1, 4, depth, true);
    const sill = block(model, concrete, 0, 2, 0, 1, 4, depth, true);
    const sides = [];
    for (const side of [-1, 1]) {
      for (let n = -2; n <= 2; n++) {
        sides.push({ side, mesh: block(model, edgeFrame, 0, floorHeight / 2, n * 13, 1.7, floorHeight - 8, 1.65) });
      }
    }
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1, floorHeight), floorMaterial("city", 1));
    face.position.set(0, floorHeight / 2, depth / 2 + 0.2);
    model.add(face);
    const terrace = new THREE.Group();
    model.add(terrace);
    block(terrace, balconyPaint, 0, 5, 46, 39, 4, 13);
    block(terrace, edgeFrame, 0, 14, 52, 39, 1.4, 1.6);
    for (const dx of [-18,0,18]) block(terrace, edgeFrame, dx, 10, 52, 1, 9, 1);
    for (const dx of [-12,-6,3,11]) {
      const shrub = new THREE.Mesh(sphere, leaves);
      shrub.position.set(dx, 12, 46);
      shrub.scale.set(6, dx === -6 ? 9 : 6, 5);
      terrace.add(shrub);
    }
    return { model, body, roof, sill, sides, face, terrace };
  }

  function fitFloor(view, story, y, level) {
    view.face.material = floorMaterial(selectedSite, level);
    const bay = level % 6;
    const offset = 23.5 + bay * 43 - story.artLeft;
    view.terrace.visible = selectedSite !== 'night' && offset >= 20 && offset <= story.width - 20;
    view.terrace.position.x = offset - story.width / 2;
    const width = story.width;
    view.model.position.set(story.x + width / 2, y, 0);
    if (view.width === width && view.artLeft === story.artLeft) return;
    view.width = width;
    view.artLeft = story.artLeft;
    view.body.scale.x = Math.max(1, width - 2);
    view.roof.scale.x = view.sill.scale.x = view.face.scale.x = width;
    for (const {side, mesh} of view.sides) mesh.position.x = side * (width / 2 - 0.7);
    const uv = view.face.geometry.attributes.uv;
    const left = story.artLeft / baseWidth;
    const right = Math.min(1, left + width / baseWidth);
    for (let i = 0; i < uv.count; i++) uv.setX(i, i % 2 === 0 ? left : right);
    uv.needsUpdate = true;
  }

  const cargo = makeFloor();
  const placed = [];
  const debris = [];
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 840), new THREE.ShadowMaterial({ opacity: 0.21 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -5.2;
  ground.receiveShadow = true;
  scene.add(ground);

  const mastX = -268;
  const mastZ = -38;
  const mastSize = 27;
  const beam = new THREE.Group();
  scene.add(beam);
  block(scene, stone, mastX, 5, mastZ, 63, 19, 63, true);
  block(scene, concrete, mastX, 16, mastZ, 47, 11, 47, true);
  block(beam, steel, mastX, 19, mastZ, 32, 72, 32);
  block(beam, steel, -14, 7, mastZ, 642, 5, 23);
  block(beam, beamTrim, -14, -9, mastZ, 642, 4, 23);
  for (const z of [mastZ - 11, mastZ + 11]) {
    for (let x = -335; x < 306; x += 28) {
      rod(beam, steel, [x, -8, z], [x + 14, 7, z], 2.9);
      rod(beam, beamTrim, [x + 14, 7, z], [Math.min(307, x + 28), -8, z], 2.6);
    }
    rod(beam, cableMaterial, [-324, 8, z], [mastX, 55, z], 1.4);
    rod(beam, cableMaterial, [mastX, 55, z], [307, 7, z], 1.25);
  }
  block(beam, steel, mastX + 1, -26, mastZ + 19, 42, 27, 32, true);
  block(beam, darkGlass, mastX + 1, -26, mastZ + 36, 31, 16, 2);
  block(beam, stone, -328, -12, mastZ, 31, 29, 29, true);
  block(beam, stone, -308, -12, mastZ, 12, 23, 29);
  const stripe = new THREE.MeshStandardMaterial({ color: 0x253349 });
  const ivory = new THREE.MeshStandardMaterial({ color: 0xfff4d4 });
  const safety = new THREE.MeshStandardMaterial({ color: 0xff5324 });
  const windowPaint = new THREE.MeshStandardMaterial({ color: 0x38b6df, roughness: .22 });
  const beacon = new THREE.MeshBasicMaterial({ color: 0xff3f2e });
  block(beam, stripe, mastX, -41, 0, 53, 5, 40);
  block(beam, steel, mastX, -10, 0, 52, 5, 42);
  block(beam, windowPaint, mastX, -24, 3, 35, 16, 3);
  for (const off of [-14, 7]) block(beam, stripe, mastX + off, -24, 5, 2, 17, 2);
  for (let i=0;i<5;i++) {
    block(beam, stripe, mastX - 16 + i*8, -36, 4, 4, 6, 2).rotation.z = -.42;
    block(beam, i%2 ? ivory : safety, 262+i*10, 1, mastZ+14, 10, 19, 3);
  }
  for(const [x,y] of [[mastX,58],[303,15],[-329,15]]) {
    block(beam, stripe, x, y, mastZ, 7, 5, 7);
    block(beam, beacon, x, y+6, mastZ, 6, 8, 6);
  }
  for(let i=0;i<9;i++) block(beam, steel, -217+i*55, 16, mastZ+10, 2, 15, 2);
  block(beam, steel, 3, 23, mastZ+10, 442, 2, 2);
  batchCraneParts(beam);
  const trolley = block(beam, steel, 0, -13, mastZ + 13, 25, 11, 35);
  const hook = block(scene, steel, 0, 0, 0, 14, 10, 10);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(.47,.15,6,16), stripe);
  wheel.position.z = .58;
  hook.add(wheel);
  const cables = Array.from({ length: 3 }, () => block(scene, cableMaterial, 0, 0, 0, 1, 1, 1));
  const crew = new THREE.Group();
  scene.add(crew);
  const mastBays = [];
  function mastBay() {
    const bay = new THREE.Group();
    const half = mastSize / 2;
    for (const z of [-half, half]) {
      block(bay, steel, -half, 13, z, 4.1, 26, 4.1);
      block(bay, steel, half, 13, z, 4.1, 26, 4.1);
      rod(bay, beamTrim, [-half, 1, z], [half, 25, z], 2.6);
      rod(bay, steel, [half, 1, z], [-half, 25, z], 2.6);
    }
    block(bay, beamTrim, 0, 25, 0, mastSize + 2, 2.4, mastSize + 2);
    batchCraneParts(bay);
    crew.add(bay);
    return bay;
  }

  // Equipment and crew live outside the playable stack.
  const yard = new THREE.Group();
  scene.add(yard);
  const wheelPaint = new THREE.MeshStandardMaterial({ color: 0x243247 });
  const truck = new THREE.Group();
  yard.add(truck);
  truck.position.set(377, 0, 30);
  block(truck, stripe, 0, 16, 0, 124, 12, 47, true);
  block(truck, steel, -39, 36, 0, 44, 37, 43, true);
  block(truck, darkGlass, -42, 43, 22, 30, 16, 3);
  block(truck, ivory, -42, 56, 0, 42, 4, 46);
  block(truck, safety, 26, 37, 0, 82, 30, 49, true);
  for(let i=0;i<5;i++) block(truck, steel, -9+i*17, 38, 26, 4, 30, 3);
  block(truck, steel, 26, 53, 0, 85, 4, 53);
  for(const x of [-42, 22, 49]) {
    for(const [r,paint,z] of [[13,wheelPaint,20],[6,stone,26]]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(r,r,9,16),paint);
      tire.rotation.x = Math.PI/2;
      tire.position.set(x,10,z);
      truck.add(tire);
    }
  }
  const digger = new THREE.Group();
  yard.add(digger);
  digger.position.set(-398,0,26);
  block(digger,stripe,0,7,0,88,19,41,true);
  block(digger,steel,0,25,0,82,19,46,true);
  block(digger,darkGlass,-15,50,0,32,37,36);
  block(digger,steel,-15,70,0,41,6,40);
  for (let i=0;i<7;i++) block(digger,stone,-36+i*12,7,21,7,11,2);
  rod(digger,steel,[24,30,0],[64,98,0],12);
  rod(digger,beamTrim,[64,98,0],[92,40,0],9);
  rod(digger,stone,[20,34,7],[49,95,7],4);
  block(digger,stripe,92,35,0,25,17,28).rotation.z=-.42;
  batchCraneParts(digger);
  for(const x of [-213,222,264]) {
    const worker = new THREE.Group();
    yard.add(worker);
    worker.position.set(x, 0, 67);
    block(worker, stripe, 0, 6, 0, 10, 16, 8);
    block(worker, safety, 0, 18, 0, 15, 15, 10);
    block(worker, ivory, 0, 18, 0, 16, 3, 11);
    block(worker, beamTrim, 0, 31, 0, 11, 12, 10);
    block(worker, steel, 0, 37, 0, 15, 7, 14);
    block(worker, steel, 0, 34, 2, 19, 3, 16);
    batchCraneParts(worker);
  }
  const trees = [];
  for(const side of [-1,1]) {
    const tree = new THREE.Group();
    yard.add(tree);
    trees.push(tree);
    tree.position.set(side * 509, 0, -45);
    block(tree,beamTrim,0,39,0,13,86,14,true);
    for(const [x,y,r] of [[-23,78,34],[22,86,39],[0,115,41]]) {
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r),leaves);
      crown.position.set(x,y,0); crown.castShadow=true; tree.add(crown);
    }
    block(foundation, concrete,side*147,6,60,42,12,18,true);
    for(let i=0;i<4;i++) {
      const bush = new THREE.Mesh(sphere,leaves);
      bush.scale.set(9,10+i%2*5,9);
      bush.position.set(side*147+i*10-15,15,60);
      foundation.add(bush);
    }
  }
  const doors = [-1,1].map(side => block(foundation,windowPaint,side*11,16,42,20,32,2));
  block(foundation, stripe,0,34,47,63,4,18,true);
  const fountain = new THREE.Group();
  yard.add(fountain);
  fountain.position.set(299,0,92);
  for (const [r,h,paint] of [[27,9,ivory],[23,11,windowPaint]]) {
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,20),paint);
    basin.position.y=h/2;
    fountain.add(basin);
  }
  const jets = [-1,0,1].map(i=>block(fountain,windowPaint,i*8,17,0,3,17,3));
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  function cable(mesh, a, b, size) {
    placeRod(mesh, from.set(...a), to.set(...b), size);
  }

  const guideGeometry = new THREE.BufferGeometry();
  const guidePoints = new THREE.BufferAttribute(new Float32Array(12), 3);
  guideGeometry.setAttribute('position', guidePoints);
  const guides = new THREE.LineSegments(guideGeometry, new THREE.LineDashedMaterial({
    color: 0xffffff, transparent: true, opacity: 0.78, dashSize: 6, gapSize: 7, depthTest: false,
  }));
  guides.frustumCulled = false;
  guides.renderOrder = 4;
  scene.add(guides);
  let guideKey = '';

  const effectFrame = new THREE.Group();
  const edge = new THREE.EdgesGeometry(cube);
  const rim = new THREE.LineSegments(edge, new THREE.LineBasicMaterial({
    color: 0xffdf70, transparent: true, depthWrite: false, depthTest: false,
  }));
  rim.renderOrder = 5;
  effectFrame.add(rim);
  const sparks = Array.from({ length: 14 }, () => {
    const spark = new THREE.Mesh(sphere, gold);
    effectFrame.add(spark);
    return spark;
  });
  scene.add(effectFrame);

  function drawEffects(effect, now, reduced) {
    effectFrame.visible = Boolean(effect);
    if (!effect) return;
    const progress = (now - effect.started) / effectMs;
    const fade = 1 - progress;
    const x = effect.x + effect.width / 2;
    const y = -effect.y - floorHeight / 2;
    rim.position.set(x, y, 0);
    rim.scale.set(effect.width + 4 + 10 * progress, floorHeight + 4 + 10 * progress, depth + 4);
    rim.material.opacity = fade;
    gold.opacity = fade;
    sparks.forEach((spark, index) => {
      spark.visible = !reduced;
      const side = index % 2 ? 1 : -1;
      const position = Math.floor(index / 2) / 6;
      const spread = effect.width / 2 + 5 + progress * (18 + position * 58);
      spark.position.set(x + side * spread, y + (position - 0.5) * (28 + progress * 126) + progress * 26, depth / 2 + 8);
      spark.scale.setScalar((2.7 + index % 3) * fade);
    });
  }

  let selectedSite = '';
  let prevW = -1;
  let prevH = -1;
  let prevRatio = -1;
  function render(frame) {
    const { width, height, scale, lift, baseline, site, stories, moving, fallingProgress, activeCargo,
      showGuide, scraps, effect, reduced, now } = frame;
    const { squash, debrisMs } = frame;
    const pixelRatio = Math.min(devicePixelRatio || 1, 1.5);
    if (width !== prevW || height !== prevH || pixelRatio !== prevRatio) {
      if (pixelRatio !== prevRatio) renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      prevW = width; prevH = height; prevRatio = pixelRatio;
    }
    if (selectedSite !== site) {
      selectedSite = site;
      const mood = scenes[site];
      sun.color.setHex(mood.sun);
      sun.intensity = mood.daylight;
      ambient.color.setHex(mood.sky);
      ambient.groundColor.setHex(mood.ground);
      ambient.intensity = mood.ambient;
      concrete.color.setHex(site === 'night' ? 0x6347a4 : site === 'harbor' ? 0xffbd84 : 0xffefd7);
      edgeFrame.color.setHex(site === 'night' ? 0x58eaff : site === 'harbor' ? 0x84463e : 0x218377);
      lobbyFront.emissiveIntensity = mood.glow;
    }

    const focusY = lift + (baseline - height / 2) / scale;
    const halfWidth = width / (2 * scale);
    const halfHeight = height / (2 * scale);
    if (camera.right !== halfWidth || camera.top !== halfHeight) {
      camera.left = -halfWidth;
      camera.right = halfWidth;
      camera.top = halfHeight;
      camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
    }
    camera.position.set(204, focusY + 150, 1360);
    camera.lookAt(0, focusY, 0);

    const seconds = reduced ? 0 : now/1000;
    beacon.color.setHex(Math.sin(seconds*5) > 0 ? 0xff3024 : 0xffae39);
    yard.visible = lift < 190;
    const sway = Math.sin(seconds * 1.7) * .018;
    for (const tree of trees) tree.rotation.z = sway;
    doors.forEach((door,i) => { door.position.x = (i ? 1 : -1)*(11+Math.max(0,Math.sin(seconds))*16); });
    jets.forEach((jet,i) => { jet.scale.y = 15 + 7*Math.sin(seconds*3+i) + (i===1?9:0); });
    foundation.visible = lift < 140;
    ground.visible = lift < 130;
    sun.castShadow = ground.visible;

    const visibleFrom = Math.max(1, Math.floor((lift - 120) / floorHeight));
    const visible = stories.length - visibleFrom;
    for (let i = 0; i < Math.max(visible, placed.length); i++) {
      const view = placed[i] ?? (placed[i] = makeFloor());
      view.model.visible = i < visible;
      if (i < visible) {
        const level = visibleFrom + i;
        fitFloor(view, stories[level], level * floorHeight, level);
        view.model.scale.y = i === visible - 1 ? squash : 1;
      }
    }

    const bottom = moving.y + dropDistance - dropDistance * fallingProgress ** 2;
    cargo.model.visible = activeCargo;
    if (activeCargo) fitFloor(cargo, moving, bottom, stories.length);
    const mastTop = Math.max(455, moving.y + dropDistance + floorHeight + 80);
    beam.position.y = mastTop;
    const mastBottom = Math.max(20, Math.floor((lift - 120) / 26) * 26);
    const numberOfBays = Math.ceil((mastTop - mastBottom) / 26);
    for (let i = 0; i < Math.max(numberOfBays, mastBays.length); i++) {
      const bay = mastBays[i] ?? (mastBays[i] = mastBay());
      bay.visible = i < numberOfBays;
      if (i >= numberOfBays) continue;
      const y = mastBottom + i * 26;
      bay.position.set(mastX, y, mastZ);
      bay.scale.y = Math.min(1, (mastTop - y) / 26);
    }

    const trolleyX = moving.x + moving.width / 2;
    trolley.position.x = trolleyX;
    hook.rotation.z = reduced ? 0 : .045 * Math.sin(seconds * 3);
    wheel.rotation.z = trolleyX / 20;
    const suspended = activeCargo && fallingProgress === 0;
    hook.visible = suspended;
    cables.forEach(mesh => { mesh.visible = suspended; });
    if (suspended) {
      const hookY = bottom + floorHeight + 21;
      const reach = Math.min(65, moving.width * 0.34);
      hook.position.set(trolleyX, hookY, 0);
      cable(cables[0], [trolleyX, mastTop - 12, mastZ + 10], [trolleyX, hookY, 0], 1.8);
      cable(cables[1], [trolleyX, hookY, 0], [trolleyX - reach, bottom + floorHeight, 0], 1.7);
      cable(cables[2], [trolleyX, hookY, 0], [trolleyX + reach, bottom + floorHeight, 0], 1.7);
    }

    guides.visible = showGuide;
    guides.material.color.setHex(Math.abs(moving.x - moving.center) <= 8 ? 0xffdf45 : 0xffffff);
    if (showGuide) {
      const center = moving.center + moving.width / 2;
      const lane = moving.y + dropDistance + floorHeight * 0.42;
      const key = [center, lane, moving.range].join(':');
      if (key !== guideKey) {
        guideKey = key;
        const left = center - moving.range;
        const right = center + moving.range;
        guidePoints.array.set([left, lane, 46, right, lane, 46,
          center, moving.y, 46, center, lane - 6, 46]);
        guidePoints.needsUpdate = true;
        guides.computeLineDistances();
      }
    }

    for (let i = 0; i < Math.max(scraps.length, debris.length); i++) {
      const view = debris[i] ?? (debris[i] = makeFloor());
      const piece = scraps[i];
      view.model.visible = Boolean(piece);
      if (!piece) continue;
      const t = (now - piece.started) / debrisMs;
      fitFloor(view, piece, piece.y - 570 * t ** 2, piece.y / floorHeight);
      view.model.position.x += piece.direction * 85 * t;
      view.model.rotation.z = reduced ? 0 : -piece.direction * t;
      view.model.rotation.y = reduced ? 0 : piece.direction * t * 0.75;
    }

    drawEffects(effect, now, reduced);
    renderer.render(scene, camera);
  }

  return { render };
}
