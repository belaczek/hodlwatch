const hashString = (value: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

const hslToHex = (
  hue: number,
  saturation: number,
  lightness: number,
): string => {
  const s = saturation / 100;
  const l = lightness / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hPrime = hue / 60;
  const x = c * (1 - Math.abs((hPrime % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;

  if (hPrime >= 0 && hPrime < 1) {
    [r, g, b] = [c, x, 0];
  } else if (hPrime >= 1 && hPrime < 2) {
    [r, g, b] = [x, c, 0];
  } else if (hPrime >= 2 && hPrime < 3) {
    [r, g, b] = [0, c, x];
  } else if (hPrime >= 3 && hPrime < 4) {
    [r, g, b] = [0, x, c];
  } else if (hPrime >= 4 && hPrime < 5) {
    [r, g, b] = [x, 0, c];
  } else {
    [r, g, b] = [c, 0, x];
  }

  const m = l - c / 2;
  const toHex = (channel: number): string =>
    Math.round((channel + m) * 255)
      .toString(16)
      .padStart(2, "0");

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

/**
 * Generate a deterministic color from a string
 */
export const stringToColour = (value: string): string => {
  const hue = hashString(value) % 360;
  return hslToHex(hue, 60, 50);
};
