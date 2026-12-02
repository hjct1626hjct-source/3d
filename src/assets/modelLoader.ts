import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface LoadedModel {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
  isFallback: boolean;
}

export type FallbackBuilder = () => THREE.Object3D;

interface CachedEntry {
  gltf: GLTF | null;
}

const MODEL_BASE_PATH = `${import.meta.env.BASE_URL}models/`;

class ModelLoader {
  private readonly gltfLoader = new GLTFLoader();
  private readonly cache = new Map<string, Promise<CachedEntry>>();

  /**
   * Loads a `.glb` model from `public/models/` with asynchronous caching.
   * Applies `castShadow` and `receiveShadow` to every mesh.
   * If the file is missing or fails to parse, returns a fallback primitive mesh instead of throwing.
   */
  public async load(
    fileName: string,
    fallbackBuilder?: FallbackBuilder,
  ): Promise<LoadedModel> {
    const normalizedName = fileName.endsWith('.glb') ? fileName : `${fileName}.glb`;
    const url = `${MODEL_BASE_PATH}${normalizedName}`;

    let pending = this.cache.get(url);
    if (!pending) {
      pending = this.fetchAndParse(url);
      this.cache.set(url, pending);
    }

    const entry = await pending;

    if (entry.gltf) {
      const clonedScene = SkeletonUtils.clone(entry.gltf.scene);
      this.enableShadows(clonedScene);
      return {
        scene: clonedScene,
        animations: entry.gltf.animations.map((clip) => clip.clone()),
        isFallback: false,
      };
    }

    const fallbackScene = fallbackBuilder
      ? fallbackBuilder()
      : this.createDefaultFallback();
    this.enableShadows(fallbackScene);

    return {
      scene: fallbackScene,
      animations: [],
      isFallback: true,
    };
  }

  private async fetchAndParse(url: string): Promise<CachedEntry> {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        return { gltf: null };
      }

      const buffer = await response.arrayBuffer();
      // Verify GLB magic header ("glTF" = 0x46546C67) so HTML 404/SPA fallbacks are rejected cleanly
      if (buffer.byteLength < 12) {
        return { gltf: null };
      }
      const magic = new DataView(buffer).getUint32(0, true);
      if (magic !== 0x46546c67) {
        return { gltf: null };
      }

      const gltf = await new Promise<GLTF>((resolve, reject) => {
        this.gltfLoader.parse(buffer, MODEL_BASE_PATH, resolve, reject);
      });

      return { gltf };
    } catch {
      return { gltf: null };
    }
  }

  private enableShadows(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat) {
            mat.side = THREE.DoubleSide;
          }
        }
      }
    });
  }

  private createDefaultFallback(): THREE.Object3D {
    const group = new THREE.Group();
    const geometry = new THREE.BoxGeometry(0.6, 1.2, 0.6);
    const material = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.6,
      metalness: 0.2,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = 0.6;
    group.add(mesh);
    return group;
  }

  public clearCache(): void {
    this.cache.clear();
  }
}

export const modelLoader = new ModelLoader();
