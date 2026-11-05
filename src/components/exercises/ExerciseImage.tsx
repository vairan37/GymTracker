"use client";

import { useState } from "react";
import Image from "next/image";
import clsx from "clsx";
import { Dumbbell } from "lucide-react";

/**
 * An exercise's picture, or a placeholder in the accent tint when there is
 * none (custom exercise without image) or it fails to load (dead pasted
 * URL). The placeholder takes the same box as the image, so `className`
 * sizes both and the layout never moves.
 */
export function ExerciseImage({
  src,
  alt = "",
  size,
  className,
  onError,
  onLoad,
}: {
  src: string | null | undefined;
  alt?: string;
  /** Intrinsic width/height hint for next/image. */
  size: number;
  className?: string;
  /** Told when `src` can't be shown (dead link, not an image). */
  onError?: () => void;
  onLoad?: () => void;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) {
    // The image's own background class would fight the placeholder's tint.
    const box = className
      ?.split(/\s+/)
      .filter((c) => !c.startsWith("bg-"))
      .join(" ");
    return (
      <div
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
        className={clsx(box, "flex items-center justify-center bg-accent-100 text-accent")}
      >
        <Dumbbell className="h-2/5 max-h-20 w-2/5 max-w-20" strokeWidth={1.75} />
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={size}
      height={size}
      unoptimized
      onError={() => {
        setFailedSrc(src);
        onError?.();
      }}
      onLoad={onLoad}
      className={className}
    />
  );
}
