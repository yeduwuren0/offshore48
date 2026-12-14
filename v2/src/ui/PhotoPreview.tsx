/// <reference types="vite/client" />
import type { PhotoItem } from '../core/types';

// The tiny inline frame paints even while offline or waiting for the thumbnail.
// Lightboxes and exports still request the original full-resolution photo.
const thumbnails = import.meta.glob<string>('../previews/*.webp', { eager: true, import: 'default', query: '?url' });
const tiny = import.meta.glob<string>('../previews/tiny/*.webp', { eager: true, import: 'default', query: '?inline' });

export function PhotoPreview({ photo, alt, priority = false }: { photo: PhotoItem; alt: string; priority?: boolean }) {
  const file = photo.u.split('/').pop();
  const fallback = tiny[`../previews/tiny/${file}`];
  return (
    <img
      key={photo.id}
      alt={alt}
      src={thumbnails[`../previews/${file}`] ?? photo.u}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      style={fallback ? { background: `center / cover url("${fallback}")` } : undefined}
      onError={(e) => {
        const img = e.currentTarget;
        if (fallback && img.src !== fallback) img.src = fallback;
      }}
    />
  );
}
