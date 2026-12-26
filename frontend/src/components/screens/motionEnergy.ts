export function motionEnergy() {
    // Absolute difference of consecutive decoded grayscale frames in a shared color scale.
    let prior: Uint8ClampedArray | undefined;
    const ramp = [
      [0, 0, 0],
      [37, 11, 74],
      [101, 25, 178],
      [202, 52, 135],
      [253, 119, 32],
      [255, 221, 87],
      [255, 255, 221],
    ];

    return (data: ImageData) => {
      const current = data.data.slice();
      let sum = 0;
      for (let j = 0; j < current.length; j += 4) {
        const d = prior
          ? Math.abs(
              0.299 * (current[j] - prior[j]) +
                0.587 * (current[j + 1] - prior[j + 1]) +
                0.114 * (current[j + 2] - prior[j + 2]),
            )
          : 0;
        sum += d;
        const t = Math.min(5.999, Math.pow(d / 255, 0.35) * 6),
          a = Math.floor(t);
        for (let k = 0; k < 3; k++) data.data[j + k] = ramp[a][k] + (ramp[a + 1][k] - ramp[a][k]) * (t - a);
      }
      prior = current;
      return sum / (data.width * data.height);
    };
}
