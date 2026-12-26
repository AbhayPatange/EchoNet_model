// Transfer the bundled GLB and its full-resolution PNG maps without extra
// main-thread copies. Unsupported asset formats use the normal glTF loader.
async function decode(buffer) {
  const length = new DataView(buffer).getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)));
  const images = await Promise.all(gltf.images.map(image => {
    const view = gltf.bufferViews[image.bufferView];
    const offset = 28 + length + (view.byteOffset || 0);
    const bytes = new Uint8Array(buffer, offset, view.byteLength);
    return createImageBitmap(new Blob([bytes], { type: image.mimeType }), {
      colorSpaceConversion: "none", premultiplyAlpha: "none"
    });
  }));
  self.postMessage({ buffer, images }, [buffer, ...images]);
}
self.onmessage = event => decode(event.data).catch(() => self.postMessage(null));
