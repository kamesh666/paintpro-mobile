import { AlphaType, ColorType, Skia } from '@shopify/react-native-skia';
import { readLook, type PhotoLook } from './colourEngine';

/** Decode a small JPEG (base64) on the phone and read its light and main colours. */
export function lookAtPhoto(base64: string): PhotoLook {
  const img = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBase64(base64));
  if (!img) throw new Error('Could not read the photo.');
  const width = img.width(), height = img.height();
  const px = img.readPixels(0, 0, { width, height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul });
  if (!px) throw new Error('Could not read the photo.');
  return readLook(px, width, height);
}
