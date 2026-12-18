import type { DisposableBag } from '@engine/core/disposable';
import * as THREE from 'three/webgpu';
import { createG1000Avionics } from '@/avionics/g1000-system';
import { ASSET_BASE } from '@/config/constants';
import type { CameraMode } from '@/contracts';
import { configureAircraftMaterials, type ConfiguredAircraftMaterials } from './materials';
import { loadWebPTexture } from '../../texture-loader';
import { isMesh } from '../../mesh';
import type { Airframe, AssemblyContext } from '../../runtime';
import { cirrusRig, prepareCirrusWings } from './paint';

/** Hide the old metallic G7 imprint beneath the painted tail roundels. */
function tailRoundelMetalness(source: THREE.Texture, bag: DisposableBag): THREE.Texture {
  const image = source.image as CanvasImageSource & { width: number; height: number };
  if (typeof document === 'undefined' || !image?.width || !image.height) return source;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return source;
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (const port of [true, false]) {
    const v = port ? 0.985 : 0.65;
    const cx = port ? 0.891 : 0.109;
    const cy = 1 - v + 0.31 * (1 - (0.943 + 0.54) / 2.15);
    const radius = 0.038;
    for (
      let y = Math.floor((cy - radius) * canvas.height);
      y <= (cy + radius) * canvas.height;
      y++
    ) {
      for (
        let x = Math.floor((cx - radius) * canvas.width);
        x <= (cx + radius) * canvas.width;
        x++
      ) {
        if ((x / canvas.width - cx) ** 2 + (y / canvas.height - cy) ** 2 <= radius ** 2) {
          pixels.data[(y * canvas.width + x) * 4 + 2] = 0;
        }
      }
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const texture = bag.track(new THREE.CanvasTexture(canvas));
  texture.flipY = false;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = source.anisotropy;
  return texture;
}

function applyAircraftWetnessAndCanopyLook(
  materials: ConfiguredAircraftMaterials,
  cameraMode: CameraMode,
  rainWetness: number,
  sunElevation: number,
): void {
  const isInside = cameraMode === 'cockpit';
  const daylight = THREE.MathUtils.smoothstep(sunElevation, -5, 18) * (1 - 0.25 * rainWetness);
  for (const mat of materials.displays) {
    mat.emissiveIntensity = THREE.MathUtils.lerp(0.45, 1.19, daylight);
  }
  materials.panelBounce.intensity = THREE.MathUtils.lerp(0.009, 0.042, daylight);
  materials.mapLight.intensity = 0.68 * (1 - THREE.MathUtils.smoothstep(sunElevation, -6, 5));
  for (const mat of materials.backlights) {
    mat.emissiveIntensity = THREE.MathUtils.lerp(0.22, 0.54, daylight);
  }
  for (const glass of materials.canopyGlassMaterials) {
    glass.opacity = isInside ? 0.055 : 0.39 + rainWetness * 0.065;
    glass.roughness = 0.078 + rainWetness * 0.085;
    glass.envMapIntensity = isInside ? 0.21 : 0.82;
  }

  for (const mat of materials.fuselagePaintMaterials) {
    mat.roughness = THREE.MathUtils.lerp(1, 0.75, rainWetness);
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      mat.clearcoatRoughness = THREE.MathUtils.lerp(0.17, 0.065, rainWetness);
    }
  }
}

function preparePreview(model: THREE.Object3D, bag: DisposableBag) {
  model.traverse((obj) => {
    if (!isMesh(obj)) return;
    if (!Array.isArray(obj.material) && obj.material.name === 'Mat_PropBlur') obj.visible = false;
    if (!Array.isArray(obj.material) && obj.material.name === 'Mat_PropBlade') {
      const blade = bag.track(obj.material.clone());
      blade.opacity = 1;
      blade.depthWrite = true;
      blade.transparent = false;
      obj.material = blade;
    }
  });
}

export async function assemble(context: AssemblyContext<'sr22t'>): Promise<Airframe> {
  const {
    card,
    bag,
    loadModel,
    params,
    sampleElevation,
    sampleCloudDensity,
    getSatelliteMapSource,
  } = context;
  const { textures } = card.assets;
  const color = (file: string) =>
    loadWebPTexture(ASSET_BASE + '/' + file, THREE.SRGBColorSpace, bag);
  const data = (file: string) => loadWebPTexture(ASSET_BASE + '/' + file, THREE.NoColorSpace, bag);
  const loadCockpit = () =>
    Promise.all([
      color(textures.cockpitColor),
      data(textures.cockpitNormal),
      data(textures.cockpitArm),
    ]);

  const [{ scene: root }, fuselageColor, fuselageNormal, fuselageArm, propBlur, cockpit] =
    await Promise.all([
      loadModel(),
      color(textures.fuselageColor),
      data(textures.fuselageNormal),
      data(textures.fuselageArm),
      color(textures.propBlur),
      params.cameraMode === 'cockpit' ? loadCockpit() : null,
    ]);
  if (bag.isDisposed) throw new Error('Flight closed during cockpit texture load');
  const avionics = bag.track(
    createG1000Avionics({
      isAutopilotActive: () => params.autopilot,
      sampleCloudDensity,
      sampleElevation,
    }),
  );
  const { pfdTexture, mfdTexture, instrumentFaces } = avionics;
  for (const screen of [pfdTexture, mfdTexture]) {
    screen.flipY = false;
    screen.needsUpdate = true;
  }
  const materials = configureAircraftMaterials(
    root,
    {
      fuselageColor,
      fuselageNormal,
      fuselageArm,
      propBlur,
      cockpitColor: cockpit?.[0] ?? null,
      cockpitNormal: cockpit?.[1] ?? null,
      cockpitArm: cockpit?.[2] ?? null,
      pfdTexture,
      mfdTexture,
    },
    bag,
  );
  const tailMetalness = tailRoundelMetalness(fuselageArm, bag);
  for (const material of materials.fuselagePaintMaterials) {
    material.metalnessMap = tailMetalness;
    material.needsUpdate = true;
  }
  if (!cockpit) {
    // Keep startup responsive from exterior cameras. The neutral atlas remains usable offline.
    void loadCockpit()
      .then((maps) => {
        if (!bag.isDisposed) materials.cockpitAtlas.update(...maps);
      })
      .catch(() => {
        // An optional cockpit map can fail independently of the exterior model.
      });
  }
  prepareCirrusWings(root, bag);
  root.add(instrumentFaces);
  materials.displays.push(instrumentFaces.material);
  return {
    root,
    exterior: root,
    rig: cirrusRig(fuselageColor.image as CanvasImageSource, card.model),
    preparePreview,
    activate() {
      const source = getSatelliteMapSource();
      if (source) avionics.setSatelliteMapSource?.(source);
    },
    update(telemetry, dt, elapsed, wetness, rain) {
      applyAircraftWetnessAndCanopyLook(
        materials,
        params.cameraMode,
        Math.min(wetness, rain * 1.5),
        params.sunElevation,
      );
      avionics.update(dt, elapsed, telemetry, params.cameraMode === 'cockpit');
    },
  };
}
