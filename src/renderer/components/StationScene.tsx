import { useEffect, useRef } from "react";
import * as THREE from "three";

export interface SceneState {
  mode: "network" | "mission" | "finale";
  azimuthDeg: number;
  targetAzimuthDeg: number | null;
  /** 0..1 derived from live pulse; drives carrier glow and haze. */
  energy: number;
  beamOn: boolean;
  /** 0..1 hold progress inside the aiming arc. */
  lockProgress: number;
  restoredCount: number;
  activeStationIndex: number;
  /** 0..1 fictional interference. */
  interference: number;
}

const DEG = Math.PI / 180;

/** Creates a tapered strut between two points (used for the lattice tower). */
function strut(
  from: THREE.Vector3,
  to: THREE.Vector3,
  radius: number,
  material: THREE.Material,
): THREE.Mesh {
  const direction = new THREE.Vector3().subVectors(to, from);
  const length = direction.length();
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 5, 1, true);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(from).addScaledVector(direction, 0.5);
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    direction.clone().normalize(),
  );
  return mesh;
}

export function StationScene({
  state,
  reducedMotion = false,
  className,
}: {
  state: SceneState;
  reducedMotion?: boolean;
  className?: string;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04070f);
    scene.fog = new THREE.FogExp2(0x04070f, 0.026);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 250);
    camera.position.set(0, 4.4, 12.5);
    camera.lookAt(0, 3.7, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    mount.appendChild(renderer.domElement);

    // ---- lighting -----------------------------------------------------------
    scene.add(new THREE.HemisphereLight(0x2a4c78, 0x05080f, 0.85));
    const keyLight = new THREE.PointLight(0xffb464, 26, 40, 2);
    keyLight.position.set(3.4, 5.2, 5.4);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0x53d8ff, 22, 45, 2);
    rimLight.position.set(-5.5, 3.2, -6);
    scene.add(rimLight);
    const dishLight = new THREE.PointLight(0x7ef0ff, 6, 14, 2);
    scene.add(dishLight);

    // ---- ground -------------------------------------------------------------
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshStandardMaterial({ color: 0x060c16, roughness: 0.96, metalness: 0.08 }),
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    const grid = new THREE.GridHelper(90, 44, 0x11304d, 0x081524);
    grid.position.y = 0.02;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.55;
    scene.add(grid);

    // ---- lattice tower ------------------------------------------------------
    const metal = new THREE.MeshStandardMaterial({
      color: 0x8fa7bd,
      roughness: 0.45,
      metalness: 0.85,
    });
    const tower = new THREE.Group();
    const height = 7.2;
    const baseR = 1.35;
    const topR = 0.34;
    const legs = 3;
    const at = (t: number, i: number) => {
      const radius = baseR + (topR - baseR) * t;
      const angle = (i / legs) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(angle) * radius, t * height, Math.sin(angle) * radius);
    };
    for (let i = 0; i < legs; i += 1) {
      tower.add(strut(new THREE.Vector3(), new THREE.Vector3(), 0, metal));
      tower.add(strut(at(0, i), at(1, i), 0.045, metal));
    }
    for (let level = 1; level <= 6; level += 1) {
      const t = level / 7;
      for (let i = 0; i < legs; i += 1) {
        tower.add(strut(at(t, i), at(t, (i + 1) % legs), 0.022, metal));
        tower.add(strut(at(t, i), at(t + 0.08, (i + 1) % legs), 0.016, metal));
      }
    }
    scene.add(tower);

    // ---- dish ---------------------------------------------------------------
    const dishPivot = new THREE.Group();
    dishPivot.position.set(0, height + 0.1, 0);
    scene.add(dishPivot);

    const dishMaterial = new THREE.MeshStandardMaterial({
      color: 0x9fb6c9,
      roughness: 0.35,
      metalness: 0.7,
      side: THREE.DoubleSide,
    });
    const dish = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2.6),
      dishMaterial,
    );
    dish.rotation.x = Math.PI / 2;
    dish.position.z = 0.35;
    dishPivot.add(dish);

    const feedMaterial = new THREE.MeshBasicMaterial({ color: 0x7ef0ff });
    const feed = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), feedMaterial);
    feed.position.set(0, 0, 1.05);
    dishPivot.add(feed);

    // ---- transmission beam ---------------------------------------------------
    const BEAM_LENGTH = 30;
    const beamMaterial = new THREE.MeshBasicMaterial({
      color: 0x7ef0ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 2.6, BEAM_LENGTH, 14, 1, true),
      beamMaterial,
    );
    beam.rotation.x = Math.PI / 2;
    beam.position.z = BEAM_LENGTH / 2;
    const beamGroup = new THREE.Group();
    beamGroup.position.set(0, height + 0.1, 0);
    beamGroup.add(beam);
    scene.add(beamGroup);

    // ---- azimuth targeting arc ----------------------------------------------
    const ARC_RADIUS = 5.6;
    const arcGeometry = new THREE.RingGeometry(ARC_RADIUS - 0.28, ARC_RADIUS, 48, 1, 0, 0.34);
    const arcMaterial = new THREE.MeshBasicMaterial({
      color: 0xffb464,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const arc = new THREE.Mesh(arcGeometry, arcMaterial);
    arc.rotation.x = -Math.PI / 2;
    arc.position.y = 0.05;
    scene.add(arc);

    // ---- receiver pylons ----------------------------------------------------
    const pylons: THREE.Mesh[] = [];
    const pylonLights: THREE.PointLight[] = [];
    const nodeGeometry = new THREE.BoxGeometry(0.42, 5.4, 0.42);
    const nodeAngles = [-64, -32, 0, 32, 64];
    for (let i = 0; i < nodeAngles.length; i += 1) {
      const angle = nodeAngles[i] * DEG;
      const radius = 15;
      const material = new THREE.MeshStandardMaterial({
        color: 0x0d2237,
        emissive: new THREE.Color(0x0a2233),
        emissiveIntensity: 0.4,
        roughness: 0.6,
        metalness: 0.4,
      });
      const pylon = new THREE.Mesh(nodeGeometry, material);
      pylon.position.set(Math.sin(angle) * radius, 2.7, Math.cos(angle) * radius);
      scene.add(pylon);
      pylons.push(pylon);

      const light = new THREE.PointLight(0x7ef0ff, 0, 22, 2);
      light.position.set(Math.sin(angle) * radius, 5.6, Math.cos(angle) * radius);
      scene.add(light);
      pylonLights.push(light);
    }

    // ---- drifting particles -------------------------------------------------
    const particleCount = 700;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 60;
      positions[i * 3 + 1] = Math.random() * 16;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particleMaterial = new THREE.PointsMaterial({
      color: 0x4f7f9e,
      size: 0.09,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    const particles = new THREE.Points(particleGeometry, particleMaterial);
    scene.add(particles);

    // ---- resize -------------------------------------------------------------
    const resize = () => {
      const width = mount.clientWidth || 1;
      const heightPx = mount.clientHeight || 1;
      renderer.setSize(width, heightPx, false);
      camera.aspect = width / heightPx;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    // ---- animation ----------------------------------------------------------
    const clock = new THREE.Clock();
    let frame = 0;
    let smoothAzimuth = 0;
    let smoothEnergy = 0.55;
    let smoothBeam = 0;

    const animate = () => {
      frame = requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.05);
      const time = clock.elapsedTime;
      const current = stateRef.current;

      smoothAzimuth += (current.azimuthDeg - smoothAzimuth) * Math.min(1, delta * 6);
      smoothEnergy += (current.energy - smoothEnergy) * Math.min(1, delta * 4);
      smoothBeam += ((current.beamOn ? 1 : 0) - smoothBeam) * Math.min(1, delta * 5);

      dishPivot.rotation.y = smoothAzimuth * DEG;
      beamGroup.rotation.y = smoothAzimuth * DEG;

      const carrier = 0.55 + smoothEnergy * 0.45;
      dishLight.intensity = 2 + carrier * 12;
      dishLight.position.set(
        Math.sin(smoothAzimuth * DEG) * 1.4,
        height + 0.4,
        Math.cos(smoothAzimuth * DEG) * 1.4,
      );
      feed.scale.setScalar(1 + carrier * 0.5 + Math.sin(time * 3) * 0.06);

      beamMaterial.opacity = smoothBeam * (0.1 + smoothEnergy * 0.42);
      beam.scale.x = beam.scale.z = 0.6 + smoothEnergy * 0.9;

      // targeting arc follows the mission's target bearing
      if (current.targetAzimuthDeg === null) {
        arc.visible = false;
      } else {
        arc.visible = true;
        const arcCenter = Math.PI / 2 - current.targetAzimuthDeg * DEG;
        arc.rotation.z = arcCenter;
        arcMaterial.color.setHex(
          current.lockProgress > 0.02
            ? 0x7ef0ff
            : 0xffb464,
        );
        arcMaterial.opacity = 0.45 + current.lockProgress * 0.5;
      }

      // restored pylons light up in cyan; the active one flickers amber
      for (let i = 0; i < pylons.length; i += 1) {
        const material = pylons[i].material as THREE.MeshStandardMaterial;
        const isRestored = i < current.restoredCount;
        const isActive = i === current.activeStationIndex && current.mode === "mission";
        const flicker = 0.75 + Math.sin(time * 5 + i) * 0.25;
        if (isRestored) {
          material.emissive.setHex(0x1d6f8e);
          material.emissiveIntensity = 0.9 + flicker * 0.35;
          pylonLights[i].intensity = 9 * flicker;
          pylonLights[i].color.setHex(0x7ef0ff);
        } else if (isActive) {
          material.emissive.setHex(0x6b4210);
          material.emissiveIntensity = 0.8;
          pylonLights[i].intensity = 4.5 * flicker;
          pylonLights[i].color.setHex(0xffb464);
        } else {
          material.emissive.setHex(0x0a2233);
          material.emissiveIntensity = 0.3;
          pylonLights[i].intensity = 0;
        }
      }

      if (current.mode === "finale") {
        for (const light of pylonLights) {
          light.intensity = 10 + Math.sin(time * 2 + light.position.x) * 4;
          light.color.setHex(0xffd9a0);
        }
      }

      if (!reducedRef.current) {
        particles.rotation.y += delta * 0.012;
        particles.position.y = Math.sin(time * 0.2) * 0.35;
      }

      // fictional interference: brief camera jitter and a red wash
      const shake = current.interference * 0.06;
      camera.position.x = (Math.random() - 0.5) * shake;
      camera.position.y = 4.4 + (Math.random() - 0.5) * shake;
      rimLight.color.setHex(current.interference > 0.4 ? 0xff6a4a : 0x53d8ff);
      rimLight.intensity = 18 + Math.sin(time * 1.6) * 4 + current.interference * 10;

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material?.dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className={className ?? "scene-canvas"} aria-hidden="true" />;
}
