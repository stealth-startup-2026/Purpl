'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { readHeroScrollRange } from './heroScroll';
import { pebbleHeld } from './holdPebble';
import { UPGRADES } from '@/lib/upgrades';
import type { Kind } from '@/components/enquiry/b2/sentence';
import type { HandUniforms } from './clayHands';
import type { Clay } from './clayShapes';
import { modelCoastDuration, modelFlickVelocity, modelReleaseVelocity, modelReturnStrength, modelScrollMoved, modelSwipeIntent, stepModelRotation, type RotationSample } from './modelRotation';

export const finishes = {
  clay: { label: 'Matte clay', color: '#310c5d', roughness: 1, metalness: 0, transmission: 0, clearcoat: 0, specularIntensity: 0.08 },
  resin: { label: 'Purple resin', color: '#8240d4', roughness: 0.12, metalness: 0, transmission: 0.72, clearcoat: 1, specularIntensity: 1 },
  chrome: { label: 'Liquid metal', color: '#a777e0', roughness: 0.19, metalness: 0.96, transmission: 0, clearcoat: 1, specularIntensity: 1 },
};
export type Finish = keyof typeof finishes;

/** What the page hears from the clay when it can take other shapes (see clayShapes.ts). */
export interface ClayEvents {
  /** Pressed, not dragged, while it is not a folder. */
  onTap: () => void;
  /** What the clay is now, or has begun to turn into, and whether the picture of its job is there for it. `movable`: there is a small part on it that keys can move. */
  onFace: (kind: Kind | null, pictured: boolean, movable: boolean) => void;
}

export function usePurplModel({ lockOpenMorph = false, onFolderBottomChange, clayEvents }: { lockOpenMorph?: boolean; onFolderBottomChange?: (ratio: number) => void; clayEvents?: ClayEvents } = {}) {
  const host = useRef<HTMLDivElement>(null);
  const folderBottomCallback = useRef(onFolderBottomChange);
  folderBottomCallback.current = onFolderBottomChange;
  const events = useRef(clayEvents);
  events.current = clayEvents;
  const settings = useRef({ finish: 'clay' as Finish, paused: false, reset: 0, morph: 0, folderOpen: false, manualMorph: false, shape: null as Kind | null, carried: null as Kind | null });
  const clayRef = useRef<Clay | null>(null);
  const [finish, setFinish] = useState<Finish>('clay');
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState('Loading the shape…');
  const [lost, setLost] = useState(false);
  const [morph, setMorph] = useState(0);
  const [folderOpen, setFolderOpen] = useState(false);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    let disposed = false;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setStatus('3D is unavailable in this browser.');
      return;
    }
    const pixelRatio = () => Math.min(window.devicePixelRatio, 1.75);
    renderer.setPixelRatio(pixelRatio());
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.85;
    renderer.domElement.setAttribute('aria-label', 'Interactive Purpl logo. Scroll to form the folder, then click to open. Drag to rotate.');
    renderer.domElement.setAttribute('role', 'img');
    container.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 0, 4.7);
    let environment: THREE.WebGLRenderTarget | undefined;
    const lightRoom = () => {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      environment = pmrem.fromScene(room, 0.04);
      scene.environment = environment.texture;
      room.dispose();
      pmrem.dispose();
    };
    lightRoom();
    // The browser can take the graphics context back and return it later. The
    // still picture stands in meanwhile, and the room light, drawn once on the
    // graphics card, has to be drawn again.
    /** How much of the words may show: none while the sheet out of the folder is where they are, however quickly the page got back to the top. */
    let words = 1;
    const showWords = (to: number) => {
      if (to === words) return;
      words = to;
      container.parentElement?.style.setProperty('--words', to.toFixed(3));
    };
    const contextLost = () => {
      // Without its context the canvas can turn into a blank sheet over the picture.
      renderer.domElement.style.visibility = 'hidden';
      showWords(1);
      setLost(true);
      setStatus('Loading the shape…');
    };
    const contextRestored = () => {
      lightRoom();
      renderer.domElement.style.visibility = '';
      setLost(false);
      if (model) setStatus('Drag to explore the shape');
    };
    renderer.domElement.addEventListener('webglcontextlost', contextLost);
    renderer.domElement.addEventListener('webglcontextrestored', contextRestored);
    scene.add(new THREE.HemisphereLight('#efe8ff', '#48306b', 0.8));
    const key = new THREE.DirectionalLight('#fff4e9', 3.2);
    key.position.set(-3, 4, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#c8acff', 2);
    rim.position.set(4, 1, -2);
    scene.add(rim);
    const fill = new THREE.DirectionalLight('#ddd4ff', 0.55);
    fill.position.set(1, -2, 3);
    scene.add(fill);
    const { label: _initialLabel, ...initialMaterial } = finishes.clay;
    const material = new THREE.MeshPhysicalMaterial({ ...initialMaterial, thickness: 1.2, ior: 1.46, envMapIntensity: 0.8 });
    const grainUniform = { value: 0.22 };
    // The grain scales the surface colour, which barely registers on the dark
    // body (#310c5d is ~0.1 in linear blue) next to the lighter folder cover.
    // A small additive lift, in the surface's own hue, gives the blob's grain
    // the same visible shimmer under the moving lights.
    const BODY_GRAIN_LIFT = 0.05;
    const bodyGrainLift = { value: BODY_GRAIN_LIFT };
    const coverGrainLift = { value: 0 };
    const withGrain = (grainLift: { value: number }) => (shader: THREE.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.grainAmount = grainUniform;
      shader.uniforms.grainLift = grainLift;
      shader.vertexShader = 'varying vec3 vClayPosition;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvClayPosition = position;');
      shader.fragmentShader = 'uniform float grainAmount;\nuniform float grainLift;\nvarying vec3 vClayPosition;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec3 grainCell = floor(vClayPosition * 460.0);
        float clayGrain = fract(sin(dot(grainCell, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
        vec3 grainHue = normalize(diffuseColor.rgb + 0.0001);
        diffuseColor.rgb = diffuseColor.rgb * (1.0 + (clayGrain - 0.5) * grainAmount * 2.0) + (clayGrain - 0.5) * grainLift * grainHue;
      `);
    };
    const dent = { value: new THREE.Vector3() };
    material.onBeforeCompile = withGrain(bodyGrainLift);
    let model: THREE.Object3D | undefined;
    let clay: Clay | null = null;
    // Fetched beside the much larger model, so it is here before the pebble is.
    const shapes = UPGRADES.blank && events.current ? import('./clayShapes') : null;
    // Here before the model is, so the clay's shader is built once, with the dent in it.
    let hands: HandUniforms | undefined;
    void shapes?.then(({ withDent, handsOn }) => {
      hands = handsOn();
      const grain = withGrain(bodyGrainLift);
      material.onBeforeCompile = shader => { grain(shader); withDent(shader, dent, hands); };
      material.customProgramCacheKey = () => 'clay-with-a-dent';
      material.needsUpdate = true;
    }, () => {});
    const hitArea = container.querySelector<HTMLElement>('[data-model-hit-area]');
    const hitMeshes: { mesh: THREE.Mesh; blob: THREE.Box3; folder: THREE.Box3 }[] = [];
    const details = new THREE.Group();
    // Each sheet is ruled like a project card, square with a thin outline: pale
    // on the left, softer purple on the right, darkest on the one in front.
    const PAPER_LINES = ['#d8cbe3', '#a57fcb', '#310c5d'];
    const PAPER_LINE_WIDTH = 0.018;
    const paperMaterials: THREE.MeshStandardMaterial[] = [];
    const papers: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const width = 1.35 + i * 0.12, height = [1.06, 0.98, 1.06][i];
      const paperMaterial = new THREE.MeshStandardMaterial({ color: '#eee5f6', roughness: 1, transparent: !UPGRADES.base, opacity: UPGRADES.base ? 1 : 0 });
      paperMaterial.onBeforeCompile = shader => {
        shader.uniforms.paperHalf = { value: new THREE.Vector2(width / 2, height / 2) };
        shader.uniforms.paperLineWidth = { value: PAPER_LINE_WIDTH };
        // Drawn after lighting and tone mapping, so it stays the cards' exact colour.
        shader.uniforms.paperLine = { value: new THREE.Color(PAPER_LINES[i]).convertLinearToSRGB() };
        shader.vertexShader = 'varying vec2 vPaper;\n' + shader.vertexShader
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaper = position.xy;');
        shader.fragmentShader = 'uniform vec2 paperHalf;\nuniform float paperLineWidth;\nuniform vec3 paperLine;\nvarying vec2 vPaper;\n' + shader.fragmentShader
          .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
        vec2 paperInset = paperHalf - abs(vPaper);
        float paperEdge = min(paperInset.x, paperInset.y);
        float paperSoft = max(fwidth(paperEdge), 0.0001);
        gl_FragColor.rgb = mix(paperLine, gl_FragColor.rgb, smoothstep(-0.5, 0.5, (paperEdge - paperLineWidth) / paperSoft));`);
      };
      paperMaterials.push(paperMaterial);
      const paper = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.018), paperMaterial);
      paper.position.set(0, -0.02, 0.06 + i * 0.024);
      details.add(paper);
      papers.push(paper);
    }
    const coverMaterial = material.clone();
    coverMaterial.color.set('#582b85');
    const bodyColor = material.color.clone(), coverColor = coverMaterial.color.clone();
    coverMaterial.onBeforeCompile = withGrain(coverGrainLift);
    coverMaterial.transparent = !UPGRADES.base;
    coverMaterial.opacity = UPGRADES.base ? 1 : 0;
    const coverHinge = new THREE.Group();
    coverHinge.position.set(0, -0.67, 0.16);
    const cover = new THREE.Mesh(new RoundedBoxGeometry(1.98, 1.18, 0.06, 5, 0.05), coverMaterial);
    cover.position.y = 0.65;
    coverHinge.add(cover);
    details.add(coverHinge);
    const folderYaw = 0.2 + THREE.MathUtils.degToRad(5), folderPitch = 0.14;
    const folderRestRotation = new THREE.Euler(folderPitch, folderYaw, 0);
    const folderRestPoints: THREE.Vector3[] = [];
    // Project the actual open folder geometry at its resting angle. Ignore drag
    // and idle motion so the surrounding page never shifts while it is handled.
    cover.updateMatrix();
    const coverPositions = cover.geometry.attributes.position;
    for (let i = 0; i < coverPositions.count; i++) {
      folderRestPoints.push(new THREE.Vector3().fromBufferAttribute(coverPositions, i)
        .applyMatrix4(cover.matrix).applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.65)
        .add(coverHinge.position).applyEuler(folderRestRotation));
    }
    const disposeModel = (object: THREE.Object3D) => object.traverse(child => {
      if (child instanceof THREE.Mesh) child.geometry.dispose();
    });
    new GLTFLoader().load('/models/purpl-pebble.glb', gltf => {
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(child => {
        if (child instanceof THREE.Mesh) {
          const original = Array.isArray(child.material) ? child.material : [child.material];
          original.forEach(m => m.dispose());
          child.material = material;
          const positions = child.geometry.attributes.position;
          const blob = new THREE.Box3().setFromBufferAttribute(positions);
          const folder = blob.clone();
          const folderPositions = child.geometry.morphAttributes.position?.[0];
          if (folderPositions) {
            folder.makeEmpty();
            const base = new THREE.Vector3();
            for (let i = 0; i < folderPositions.count; i++) {
              const point = new THREE.Vector3().fromBufferAttribute(folderPositions, i);
              if (child.geometry.morphTargetsRelative) {
                point.add(base.fromBufferAttribute(child.geometry.attributes.position, i));
              }
              folder.expandByPoint(point);
              folderRestPoints.push(point.applyMatrix4(child.matrixWorld).applyEuler(folderRestRotation));
            }
          }
          hitMeshes.push({ mesh: child, blob, folder });
        }
      });
      if (disposed) { disposeModel(gltf.scene); return; }
      model = gltf.scene;
      model.add(details);
      scene.add(model);
      resize();
      if (!renderer.getContext().isContextLost()) setStatus('Drag to explore the shape');
      void shapes?.then(({ createClay }) => {
        if (disposed || !model || !hitMeshes[0]) return;
        clay = createClay({ mesh: hitMeshes[0].mesh, model, scene, camera, renderer, dent, hands, onFace: (kind, pictured, movable) => events.current?.onFace(kind, pictured, movable) });
        clayRef.current = clay;
      }).catch(() => {
        // The words still work without the shapes.
      });
    }, undefined, () => {
      if (!disposed) setStatus('The model could not load. Refresh to try again.');
    });

    const resize = () => {
      // Layout dimensions exclude the parent's animated CSS scale.
      const width = container.clientWidth, height = container.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.position.z = camera.aspect < 1 ? 4.7 / camera.aspect : 4.7;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      if (folderBottomCallback.current) {
        const projected = new THREE.Vector3();
        let bottom = 0.5;
        for (const point of folderRestPoints) {
          projected.copy(point).project(camera);
          bottom = Math.max(bottom, (1 - projected.y) / 2);
        }
        folderBottomCallback.current(bottom);
      }
      // A new size wipes the canvas, and nothing else would draw it again.
      if (pebbleHeld()) renderer.render(scene, camera);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();
    // Drag offsets spring back to zero. Only the folder adds the angled resting pose.
    const restingYaw = 0, restingPitch = 0;
    let yaw = restingYaw, pitch = restingPitch, yawVelocity = 0, pitchVelocity = 0;
    let targetYaw = restingYaw, targetPitch = restingPitch;
    const dragSamples: RotationSample[] = [];
    let releasedFor = Infinity, coastDuration = 0, returnAligned = true;
    let scrollOrigin = window.scrollY, scrollReturning = false;
    let drag = false, lastX = 0, lastY = 0, downX = 0, downY = 0;
    let pointer: number | null = null;
    let moved = false;
    /** The hand has something on the clay, and not the clay. */
    let holding = false;
    // A mouse always spins. Touch waits for the swipe's direction, then keeps it
    // until the finger lifts: near-vertical scrolls the page, the rest spins.
    let intent: 'scroll' | 'spin' | undefined;
    const raycaster = new THREE.Raycaster();
    const aim = (event: PointerEvent) => {
      const whole = container.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2((event.clientX - whole.left) / whole.width * 2 - 1, -(event.clientY - whole.top) / whole.height * 2 + 1), camera);
      return raycaster.ray;
    };
    const onModel = (event: PointerEvent) => {
      if (!model) return false;
      const rect = container.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1), camera);
      return raycaster.intersectObject(model, true).length > 0;
    };
    /** Where on the clay the finger came down. */
    let landed: THREE.Vector3 | null = null;
    const down = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0 || pointer !== null) return;
      pointer = event.pointerId;
      moved = false;
      intent = event.pointerType === 'mouse' ? 'spin' : undefined;
      drag = true; lastX = event.clientX; lastY = event.clientY;
      scrollOrigin = window.scrollY;
      scrollReturning = false;
      yawVelocity = 0; pitchVelocity = 0;
      targetYaw = yaw; targetPitch = pitch;
      dragSamples.length = 0;
      dragSamples.push({ x: event.clientX, y: event.clientY, time: event.timeStamp });
      downX = event.clientX; downY = event.clientY;
      if (clay && displayedMorph < 0.1) {
        const rect = (hitArea ?? container).getBoundingClientRect(), ray = aim(event);
        holding = clay.grab(ray);
        if (holding) drag = false;
        else {
          landed = clay.hit(ray);
          clay.press((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1, landed);
        }
      }
      container.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (holding && event.pointerId === pointer) {
        moved ||= Math.hypot(event.clientX - downX, event.clientY - downY) >= 7;
        if (moved) clay?.slide(aim(event));
        return;
      }
      if (UPGRADES.room && pointer === null && event.pointerType === 'mouse') clay?.hover(aim(event));
      if (!drag || event.pointerId !== pointer) return;
      moved ||= Math.hypot(event.clientX - downX, event.clientY - downY) >= 7;
      if (moved) clay?.release();
      if (intent !== 'spin') {
        intent ??= modelSwipeIntent(event.clientX - downX, event.clientY - downY);
        // Start the spin from here so the shape doesn't jump to catch up.
        lastX = event.clientX; lastY = event.clientY;
        return;
      }
      targetYaw += (event.clientX - lastX) * 0.014;
      // Past the end of its tilt, a room follows the hand by a third.
      const tilt = clay?.tilt, tip = (event.clientY - lastY) * 0.014;
      targetPitch += tilt && (tip > 0 ? targetPitch > tilt.max : targetPitch < tilt.min) ? tip / 3 : tip;
      if (tilt) targetPitch = THREE.MathUtils.clamp(targetPitch, tilt.min - 0.25, tilt.max + 0.25);
      dragSamples.push({ x: event.clientX, y: event.clientY, time: event.timeStamp });
      while (dragSamples.length > 2 && dragSamples[1].time < event.timeStamp - 100) dragSamples.shift();
      lastX = event.clientX; lastY = event.clientY;
    };
    // touch-action allows vertical panning, and browsers count anything up to about
    // 45 degrees as vertical. Claim spins here so our narrower angle wins.
    const claimSpin = (event: TouchEvent) => {
      // A finger moving the chair keeps the page still whichever way it goes.
      if (holding && event.cancelable) { event.preventDefault(); return; }
      if (!drag || event.touches.length !== 1) return;
      const touch = event.touches[0];
      intent ??= modelSwipeIntent(touch.clientX - downX, touch.clientY - downY);
      if (intent === 'spin' && event.cancelable) event.preventDefault();
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      if (event.type === 'lostpointercapture'
        && (event.target !== container || container.hasPointerCapture(event.pointerId))) return;
      if (holding) {
        holding = false;
        pointer = null;
        if (container.hasPointerCapture(event.pointerId)) container.releasePointerCapture(event.pointerId);
        clay?.drop(event.type === 'pointerup' && !moved);
        return;
      }
      const isClick = drag && !moved && Math.hypot(event.clientX - downX, event.clientY - downY) < 7;
      pointer = null;
      drag = false;
      clay?.release();
      if (container.hasPointerCapture(event.pointerId)) container.releasePointerCapture(event.pointerId);
      const releasedDrag = event.type === 'pointerup' && !isClick && intent === 'spin';
      const flick = releasedDrag
        ? modelFlickVelocity(dragSamples, event.timeStamp) : { yaw: 0, pitch: 0 };
      // A stale hand sample must never erase momentum the mesh still has.
      // Taps and cancelled gestures still stop cleanly, without a throw.
      yawVelocity = releasedDrag ? modelReleaseVelocity(yawVelocity, flick.yaw) : 0;
      pitchVelocity = releasedDrag ? modelReleaseVelocity(pitchVelocity, flick.pitch) : 0;
      const speed = Math.hypot(yawVelocity, pitchVelocity);
      coastDuration = modelCoastDuration(speed);
      releasedFor = 0;
      returnAligned = false;
      scrollOrigin = window.scrollY;
      if (!isClick || event.type !== 'pointerup') return;
      // An empty square of the planner's floor.
      if (UPGRADES.room3d && displayedMorph < 0.1 && clay?.tap(aim(event))) return;
      if (!model) {
        // The still picture stands in for the folder until the model arrives.
        if (settings.current.morph < 0.9) return;
        settings.current.folderOpen = !settings.current.folderOpen;
        setFolderOpen(settings.current.folderOpen);
        return;
      }
      if (displayedMorph < 0.1 && events.current) {
        if (clay ? landed : onModel(event)) events.current.onTap();
        return;
      }
      if (displayedMorph < 0.9) return;
      if (onModel(event)) {
        settings.current.folderOpen = !settings.current.folderOpen;
        setFolderOpen(settings.current.folderOpen);
      }
    };
    container.addEventListener('pointerdown', down);
    container.addEventListener('pointermove', move);
    container.addEventListener('touchmove', claimSpin, { passive: false });
    container.addEventListener('pointerup', up);
    const left = () => { clay?.hover(null); };
    container.addEventListener('pointerleave', left);
    container.addEventListener('pointercancel', up);
    container.addEventListener('lostpointercapture', up);
    const returnOnScroll = () => {
      const position = window.scrollY;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (!modelScrollMoved(scrollOrigin, position, maxScroll)) return;
      scrollOrigin = position;
      if (drag || scrollReturning) return;
      scrollReturning = true;
      coastDuration = 0;
      // Engage the return without snapping the angle or zeroing its velocity.
      // Subsequent scroll events don't repeatedly restart or strengthen it.
      releasedFor = Math.max(releasedFor, 0.25);
      returnAligned = false;
    };
    window.addEventListener('scroll', returnOnScroll, { passive: true });
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let lastFinish: Finish = 'clay', lastReset = 0, time = 0, previous = 0, displayedMorph = 0, displayedOpen = 0;
    const hitBox = new THREE.Box3(), point = new THREE.Vector3();
    let lastHitInset = '';
    // Eight projected corners per mesh, not a per-frame vertex scan. Bounds
    // interpolate with the morph and follow rotations without a full-canvas overlay.
    const updateHitArea = () => {
      if (!model || !hitArea || drag) return;
      model.updateMatrixWorld(true);
      let left = 1, top = 1, right = -1, bottom = -1;
      const projectBox = (box: THREE.Box3, matrix: THREE.Matrix4) => {
        for (let i = 0; i < 8; i++) {
          point.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z)
            .applyMatrix4(matrix).project(camera);
          left = Math.min(left, point.x); right = Math.max(right, point.x);
          top = Math.min(top, -point.y); bottom = Math.max(bottom, -point.y);
        }
      };
      for (const { mesh, blob, folder } of hitMeshes) {
        hitBox.min.copy(blob.min).lerp(folder.min, displayedMorph);
        hitBox.max.copy(blob.max).lerp(folder.max, displayedMorph);
        clay?.fit(hitBox, displayedMorph);
        projectBox(hitBox, mesh.matrixWorld);
      }
      if (displayedMorph > 0.85) {
        for (const mesh of [cover, ...papers]) {
          if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
          projectBox(mesh.geometry.boundingBox!, mesh.matrixWorld);
        }
      }
      const inset = [top + 1, 1 - right, 1 - bottom, left + 1]
        .map(edge => `${Math.max(0, edge * 50 - 1).toFixed(1)}%`).join(' ');
      if (inset !== lastHitInset) {
        hitArea.style.inset = inset;
        lastHitInset = inset;
      }
    };
    // Nothing is drawn while the shape is scrolled out of view.
    let inView = true;
    const seen = new IntersectionObserver(entries => { inView = entries[entries.length - 1].isIntersecting; });
    seen.observe(container);
    renderer.setAnimationLoop(now => {
      const delta = Math.min((now - previous) / 1000, 0.05);
      previous = now;
      if (document.hidden || !inView || pebbleHeld()) return;
      // Moving to a sharper screen may not change the element's size.
      if (renderer.getPixelRatio() !== pixelRatio()) renderer.setPixelRatio(pixelRatio());
      if (lastFinish !== settings.current.finish) {
        lastFinish = settings.current.finish;
        const { label: _label, color, ...properties } = finishes[lastFinish];
        material.color.set(color);
        material.setValues(properties);
        coverMaterial.color.set(lastFinish === 'clay' ? '#582b85' : color).lerp(new THREE.Color('#c6a4e0'), lastFinish === 'clay' ? 0 : 0.2);
        coverMaterial.setValues(properties);
        coverMaterial.needsUpdate = true;
        grainUniform.value = lastFinish === 'clay' ? 0.22 : 0.025;
        bodyGrainLift.value = lastFinish === 'clay' ? BODY_GRAIN_LIFT : 0;
        material.needsUpdate = true;
      }
      if (lastReset !== settings.current.reset) {
        lastReset = settings.current.reset; yaw = restingYaw; pitch = restingPitch;
        targetYaw = restingYaw; targetPitch = restingPitch;
        yawVelocity = 0; pitchVelocity = 0; time = 0;
        releasedFor = Infinity; coastDuration = 0; returnAligned = true;
      }
      if (motion.matches) {
        yaw = drag ? targetYaw : restingYaw;
        pitch = drag ? targetPitch : restingPitch;
        yawVelocity = 0; pitchVelocity = 0;
      } else {
        if (!drag) releasedFor += delta;
        const returnStrength = modelReturnStrength(releasedFor, coastDuration);
        if (!drag && !returnAligned && returnStrength > 0) {
          // Choose the nearest equivalent resting angle only after coasting,
          // so full turns don't make the model unwind on its way home.
          yaw = restingYaw + THREE.MathUtils.euclideanModulo(yaw - restingYaw + Math.PI, Math.PI * 2) - Math.PI;
          pitch = restingPitch + THREE.MathUtils.euclideanModulo(pitch - restingPitch + Math.PI, Math.PI * 2) - Math.PI;
          returnAligned = true;
        }
        const nextYaw = stepModelRotation(yaw, yawVelocity, drag ? targetYaw : restingYaw, delta, drag, returnStrength);
        const nextPitch = stepModelRotation(pitch, pitchVelocity, drag ? targetPitch : restingPitch, delta, drag, returnStrength);
        yaw = nextYaw.angle; yawVelocity = nextYaw.velocity;
        pitch = nextPitch.angle; pitchVelocity = nextPitch.velocity;
        // Thrown past the end of its tilt, a room is caught there, softly.
        const tilt = drag ? null : clay?.tilt, past = tilt ? pitch - THREE.MathUtils.clamp(pitch, tilt.min, tilt.max) : 0;
        if (past) { pitch -= past * (1 - Math.exp(-delta * 10)); if (past * pitchVelocity > 0) pitchVelocity *= Math.exp(-delta * 24); }
      }
      const animate = !motion.matches && !settings.current.paused;
      if (animate) time += delta;
      // A broader, slow studio-light sweep reveals the matte surface and panel edges.
      key.position.set(-2.4 + Math.sin(time * 0.4) * 3, 3.5 + Math.cos(time * 0.32), 3.5 + Math.sin(time * 0.26) * 0.7);
      key.intensity = 3.2 + Math.sin(time * 0.4) * 0.3;
      rim.position.set(3.5 + Math.cos(time * 0.34), 1.2 + Math.sin(time * 0.3) * 1.5, -0.6 + Math.sin(time * 0.34) * 1.6);
      rim.intensity = 2 + Math.sin(time * 0.34) * 0.35;
      fill.position.set(1 - Math.sin(time * 0.28) * 1.5, -2, 3);
      if (model) {
        const ease = motion.matches ? 1 : 1 - Math.exp(-delta * 9);
        const scrolled = THREE.MathUtils.smoothstep(settings.current.morph, 0, 1), before = displayedMorph;
        const folded = THREE.MathUtils.lerp(displayedMorph, scrolled, ease);
        // With a shape to lose on the way, a quick scroll would skip the steps. So it never goes faster than they can be seen.
        displayedMorph = clay && !motion.matches ? THREE.MathUtils.clamp(folded, displayedMorph - delta * 1.7, displayedMorph + delta * 1.7) : folded;
        if (clay && !motion.matches) displayedMorph = clay.hold(displayedMorph, before);
        const openTarget = settings.current.morph > 0.8 ? Number(settings.current.folderOpen) : 0;
        displayedOpen = THREE.MathUtils.lerp(displayedOpen, openTarget, ease);
        const folder = clay?.folder(displayedMorph) ?? displayedMorph;
        model.traverse(child => {
          if (child instanceof THREE.Mesh && child.morphTargetInfluences) child.morphTargetInfluences[0] = folder;
        });
        details.visible = displayedMorph > 0.75;
        if (UPGRADES.base) {
          // Solid from the start, a little small and sunk inside the body. The
          // body thins until they are what is left at the front.
          const emerge = THREE.MathUtils.smoothstep(displayedMorph, 0.75, 1);
          details.scale.set(0.8 + 0.2 * emerge, 0.8 + 0.2 * emerge, 1);
          details.position.z = (emerge - 1) * 0.14;
          // It starts as the body's own clay, so no edge shows where it breaks the surface.
          if (lastFinish === 'clay') {
            const lighten = THREE.MathUtils.smoothstep(displayedMorph, 0.86, 1);
            coverMaterial.color.lerpColors(bodyColor, coverColor, lighten);
            coverGrainLift.value = BODY_GRAIN_LIFT * (1 - lighten);
          }
        } else {
          const paperOpacity = THREE.MathUtils.smoothstep(displayedMorph, 0.82, 1);
          paperMaterials.forEach(paper => { paper.opacity = paperOpacity; });
          coverMaterial.opacity = THREE.MathUtils.smoothstep(displayedMorph, 0.75, 1);
        }
        coverHinge.rotation.x = Math.max(displayedOpen * 0.65, clay?.ajar ?? 0);
        papers[2].visible = !clay?.carrying;
        papers.forEach((paper, i) => {
          // Fanned out, with every bottom edge still down inside the folder.
          paper.position.x = [-0.34, 0.36, 0][i] * displayedOpen;
          paper.position.y = -0.02 + [0.46, 0.44, 0.6][i] * displayedOpen
            // Lower while the cover leans open for the printed sheet, or their edges would show over it.
            - 0.12 * (clay?.ajar ?? 0) / 0.35 * (1 - displayedOpen);
          paper.rotation.z = [0.2, -0.2, -0.07][i] * displayedOpen;
        });
        const lift = animate ? Math.sin(time * 0.8) * 0.035 : 0;
        clay?.update({ delta, morph: displayedMorph, scrolled, kind: settings.current.shape, carried: settings.current.carried, lift, light: key.position, cut: motion.matches, open: displayedOpen });
        model.rotation.set(
          (clay?.pose.pitch ?? 0) + pitch + displayedMorph * (folderPitch + (animate ? Math.sin(time * 0.5) * 0.045 : 0)),
          (clay?.pose.yaw ?? 0) + yaw + displayedMorph * folderYaw,
          0,
        );
        model.position.y = lift + (clay?.pose.up ?? 0);
        if (clay) {
          model.position.x = clay.pose.side; model.position.z = clay.pose.back;
          model.scale.multiplyScalar(clay.shrink(camera));
          // A room turns about its own middle, which is in front of the wall.
          if (clay.pivot.z) model.position.sub(point.copy(clay.pivot).multiply(model.scale).applyEuler(model.rotation));
          if (UPGRADES.carry) {
            model.updateMatrixWorld(true);
            showWords(clay.covers(camera) ? 0 : motion.matches ? 1 : Math.min(1, words + delta / 0.16));
          }
        }
      }
      updateHitArea();
      renderer.render(scene, camera);
    });
    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      observer.disconnect();
      seen.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', contextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', contextRestored);
      container.removeEventListener('pointerdown', down);
      container.removeEventListener('pointermove', move);
      container.removeEventListener('touchmove', claimSpin);
      container.removeEventListener('pointerup', up);
      container.removeEventListener('pointerleave', left);
      container.removeEventListener('pointercancel', up);
      container.removeEventListener('lostpointercapture', up);
      window.removeEventListener('scroll', returnOnScroll);
      clay?.dispose();
      clayRef.current = null;
      if (model) disposeModel(model);
      else disposeModel(details);
      material.dispose();
      paperMaterials.forEach(paper => paper.dispose());
      coverMaterial.dispose();
      environment?.dispose();
      renderer.dispose();
      // Browsers allow only a few contexts, and would keep this one for a while.
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      if (lockOpenMorph && settings.current.folderOpen) {
        settings.current.morph = 1;
        setMorph(1);
        return;
      }
      if (settings.current.manualMorph) return;
      const { start, distance } = readHeroScrollRange();
      const value = THREE.MathUtils.clamp((window.scrollY - start) / distance, 0, 1);
      settings.current.morph = value;
      if (value < 0.8) { settings.current.folderOpen = false; setFolderOpen(false); }
      setMorph(value);
    };
    onScroll();
    const resumeScroll = () => { settings.current.manualMorph = false; };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', resumeScroll, { passive: true });
    window.addEventListener('touchmove', resumeScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    const observer = new ResizeObserver(onScroll);
    const intro = document.querySelector('[data-hero-intro]');
    if (intro) observer.observe(intro);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', resumeScroll);
      window.removeEventListener('touchmove', resumeScroll);
      window.removeEventListener('resize', onScroll);
      observer.disconnect();
    };
  }, [lockOpenMorph]);

  return { host, settings, clay: clayRef, finish, setFinish, paused, setPaused, status, lost, morph, setMorph, folderOpen, setFolderOpen };
}
