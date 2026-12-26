import { useLoader } from "@react-three/fiber";
import { RepeatWrapping, Texture } from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

declare global {
  interface Window {
    heartAsset?: Promise<{ buffer: ArrayBuffer; images: ImageBitmap[] } | null>;
  }
}

const url = "/models/heart.glb";
class HeartLoader extends GLTFLoader {
  override load(path: string, done: (model: GLTF) => void, progress?: (e: ProgressEvent) => void,
    error?: (e: unknown) => void) {
    const fallback = () => super.load(path, done, progress, error);
    const asset = window.heartAsset;
    delete window.heartAsset;
    if (!asset) return fallback();
    asset.then(async data => {
      if (!data) return fallback();
      const loader = new GLTFLoader();
      loader.register(parser => ({
        name: "HeartMaps",
        loadTexture(index) {
          const def = parser.json.textures[index];
          const map = new Texture(data.images[def.source]);
          // The original sampler uses linear mipmaps and repeat on both axes.
          map.wrapS = map.wrapT = RepeatWrapping;
          map.flipY = false;
          map.needsUpdate = true;
          return Promise.resolve(map);
        }
      }));
      done(await loader.parseAsync(data.buffer, "/models/"));
    }).catch(fallback);
  }
}

useLoader.preload(HeartLoader, url);
export function useHeartAsset() {
  return useLoader(HeartLoader, url);
}
