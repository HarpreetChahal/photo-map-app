import { useState } from 'react';

export default function PhotoPreview({ src, alt, className }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className={className} role="img" aria-label={alt}>
        Preview unavailable
      </div>
    );
  }

  return <img src={src} alt={alt} className={className} onError={() => setFailed(true)} />;
}
