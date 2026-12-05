import { imageDerivatives } from "../../lib/images";

// One rendering path for every illustration on the site's pages.
//
// Raster sources (the photography set) are looked up in
// lib/image-manifest.json: the component emits avif/webp <source> sets with
// the source's own width and height, so the layout never shifts while the
// image loads. Hand-made SVG illustrations pass through as a plain <img> and
// the caller supplies fixed width and height — a required pair, so every
// image on every page is CLS-safe.
export function MediaImage({
  src,
  alt,
  width,
  height,
  className,
  loading = "lazy",
  sizes,
}: {
  src: string;
  alt: string;
  /** Required for SVG sources; raster sources take the manifest's values. */
  width?: number;
  height?: number;
  className?: string;
  loading?: "lazy" | "eager";
  sizes?: string;
}) {
  const d = imageDerivatives(src);
  if (!d) {
    if (!width || !height) {
      throw new Error(`MediaImage: ${src} needs fixed width and height`);
    }
    return (
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        className={className}
        loading={loading}
        decoding="async"
      />
    );
  }
  return (
    <picture>
      {d.sources.map((s) => (
        <source key={s.type} type={s.type} srcSet={s.srcSet} sizes={sizes} />
      ))}
      <img
        src={src}
        alt={alt}
        width={d.width}
        height={d.height}
        className={className}
        loading={loading}
        decoding="async"
        sizes={sizes}
      />
    </picture>
  );
}
