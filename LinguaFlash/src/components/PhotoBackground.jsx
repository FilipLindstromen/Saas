import { useState } from 'react';

export default function PhotoBackground({ photo }) {
  const [failedSrc, setFailedSrc] = useState(null);
  if (!photo || failedSrc === photo.src) return null;
  return (
    <>
      <img className="pair-background-image" src={photo.src} alt="" aria-hidden="true"
        draggable="false" onError={() => setFailedSrc(photo.src)} />
      <a className="pair-photo-credit" href={photo.url} target="_blank" rel="noreferrer">
        Photo by {photo.photographer} on Pexels
      </a>
    </>
  );
}
