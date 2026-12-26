import { motionEnergy } from "./motionEnergy";

self.onmessage = async ({ data: frames }: MessageEvent<string[]>) => {
  try {
    const measure = motionEnergy();
    const motion: ImageData[] = [];
    const energy: number[] = [];
    let canvas: OffscreenCanvas | undefined;
    for (const src of frames) {
      const encoded = src.split(",")[1];
      const binary = atob(encoded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const image = await createImageBitmap(new Blob([bytes], {type:"image/jpeg"}));
      const { width, height } = image;
      canvas ??= new OffscreenCanvas(width, height);
      const ctx = canvas.getContext("2d", {willReadFrequently:true})!;
      ctx.drawImage(image, 0, 0);
      image.close();
      const data = ctx.getImageData(0, 0, width, height);
      energy.push(measure(data));
      // The color map is already at display precision. Transfer its storage
      // directly instead of allocating a GPU surface for each sampled frame.
      motion.push(data);
    }
    self.postMessage({ motion, energy }, {transfer:motion.map(frame => frame.data.buffer)});
  } catch {
    self.postMessage(null);
  }
};
