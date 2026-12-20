import { useEffect, useState, type ImgHTMLAttributes } from "react";
import { FALLBACK_IMAGE_URL } from "@/constants/appConfig";

interface SafeImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src: string | null | undefined;
  alt: string;
}

export function SafeImage({ src, alt, ...props }: SafeImageProps) {
  const normalizedSrc = src?.trim() || FALLBACK_IMAGE_URL;
  const [currentSrc, setCurrentSrc] = useState<string>(normalizedSrc);

  useEffect(() => {
    setCurrentSrc(src?.trim() || FALLBACK_IMAGE_URL);
  }, [src]);

  return (
    <img
      src={currentSrc}
      alt={alt}
      loading="lazy"
      onError={() => {
        if (currentSrc !== FALLBACK_IMAGE_URL) {
          setCurrentSrc(FALLBACK_IMAGE_URL);
        }
      }}
      {...props}
    />
  );
}

