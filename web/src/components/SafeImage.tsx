import React, { useState } from "react";

interface Props {
  src: string | null;
  alt: string;
  className?: string;
  ratio?: string;
  onError?: () => void;
}

// Loads a picture without a referrer. If it fails, calls onError so the
// parent can switch to the layout without a picture.
export default function SafeImage({ src, alt, className, ratio, onError }: Props) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    <img
      className={className}
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      style={ratio ? { aspectRatio: ratio, objectFit: "cover" } : undefined}
      onError={() => { setFailed(true); onError && onError(); }}
    />
  );
}
