import { getImage } from 'astro:assets';

import type { ManualImageResolver, RenderedManualImage } from './markdown';

const assetReferencePattern =
  /^\.\/assets\/([a-z0-9]+(?:-[a-z0-9]+)*)\/([a-z0-9][a-z0-9.-]*\.(?:png|jpe?g|webp|svg))$/;
const bodyImageSizes = '(max-width: 60rem) 100vw, 56rem';

const importedAssets = import.meta.glob<ImageMetadata>(
  '/src/data/manuals/assets/**/*.{png,jpg,jpeg,webp,svg}',
  { eager: true, import: 'default' },
);

export function resolveManualAsset(reference: string, expectedSlug: string): ImageMetadata {
  const match = assetReferencePattern.exec(reference);
  if (!match) {
    throw new Error(`手册“${expectedSlug}”的资源“${reference}”必须使用 ./assets/{slug}/{filename} 路径`);
  }

  const [, assetSlug] = match;
  if (assetSlug !== expectedSlug) {
    throw new Error(`手册“${expectedSlug}”不能引用手册“${assetSlug}”的资源`);
  }

  const asset = importedAssets[`/src/data/manuals/${reference.slice(2)}`];
  if (!asset) {
    throw new Error(`手册资源“${reference}”不存在`);
  }
  return asset;
}

async function optimizeBodyImage(
  reference: string,
  expectedSlug: string,
): Promise<RenderedManualImage> {
  const asset = resolveManualAsset(reference, expectedSlug);
  if (asset.format === 'svg') {
    return {
      src: asset.src,
      width: asset.width,
      height: asset.height,
      loading: 'lazy',
      decoding: 'async',
    };
  }

  const primaryWidth = Math.min(896, asset.width);
  const widths = [
    ...new Set([640, 896, Math.min(asset.width, 1344), Math.min(asset.width, 1792)]),
  ]
    .filter((width) => width <= asset.width)
    .sort((a, b) => a - b);
  const image = await getImage({
    src: asset,
    width: primaryWidth,
    widths,
    sizes: bodyImageSizes,
    format: 'webp',
    quality: 'high',
  });

  return {
    src: image.src,
    srcset: image.srcSet.attribute || undefined,
    sizes: bodyImageSizes,
    width: primaryWidth,
    height: Math.round((asset.height / asset.width) * primaryWidth),
    loading: 'lazy',
    decoding: 'async',
  };
}

export function createManualImageResolver(expectedSlug: string): ManualImageResolver {
  const images = new Map<string, Promise<RenderedManualImage>>();
  return (reference) => {
    let image = images.get(reference);
    if (!image) {
      image = optimizeBodyImage(reference, expectedSlug);
      images.set(reference, image);
    }
    return image;
  };
}

export async function getManualShareImage(reference: string, expectedSlug: string) {
  const asset = resolveManualAsset(reference, expectedSlug);
  if (asset.format === 'svg') return asset.src;

  const image = await getImage({
    src: asset,
    width: Math.min(1200, asset.width),
    format: 'webp',
    quality: 'high',
  });
  return image.src;
}
