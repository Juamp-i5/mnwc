import Image, { type ImageProps } from "next/image";

/** next/image no optimiza SVG; los demás formatos sí. */
export function SiteImage({
  src,
  alt,
  ...props
}: Omit<ImageProps, "src"> & { src: string }) {
  return (
    <Image src={src} alt={alt} unoptimized={src.endsWith(".svg")} {...props} />
  );
}
