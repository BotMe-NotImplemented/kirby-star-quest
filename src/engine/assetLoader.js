import { ASSET_MANIFEST } from '../config/assetManifest.js';

export class AssetLoader {
  constructor(manifest = ASSET_MANIFEST, ImageType = globalThis.Image) {
    this.manifest = manifest;
    this.ImageType = ImageType;
    this.images = new Map();
    this.pending = new Map();
  }

  get(key) { return this.images.get(key) ?? null; }

  load(key) {
    if (!Object.hasOwn(this.manifest, key) || !this.ImageType) return Promise.resolve(null);
    if (this.pending.has(key)) return this.pending.get(key);
    const request = new Promise(resolve => {
      const img = new this.ImageType();
      img.onload = () => {
        if (img.naturalWidth && img.naturalHeight) this.images.set(key, img);
        resolve(this.get(key));
      };
      img.onerror = () => resolve(null);
      img.src = this.manifest[key];
    });
    this.pending.set(key, request);
    request.then(image => { if (!image) this.pending.delete(key); });
    return request;
  }

  loadAll() { return Promise.all(Object.keys(this.manifest).map(key => this.load(key))); }

  async loadAvailable() {
    if (!this.ImageType) return [];
    return this.loadAll();
  }
}
