// Regenerate the small display assets after changing the photo set or cover.
// The PWA build uses these checked-in renditions. Only regeneration needs FFmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const encode = (src, dest, width, q) => execFileSync('ffmpeg', [
  '-v','error','-nostdin','-y','-i',src,'-vf',`scale=${width}:-2:flags=lanczos`,
  '-c:v','libwebp','-quality',String(q),'-compression_level','6','-frames:v','1',dest
]);
mkdirSync('src/previews', { recursive: true });
mkdirSync('src/previews/tiny', { recursive: true });
for (const type of ['art', 'photos']) {
  const dir = 'public/media/' + type;
  for (const file of readdirSync(dir).filter(f => f.endsWith('.webp'))) {
    encode(dir + '/' + file, 'src/previews/' + file, 384, 62);
    encode(dir + '/' + file, 'src/previews/tiny/' + file, 64, 38);
  }
}
const cover = 'src/ui/boarding/';
encode(cover+'bay.webp',cover+'bay-screen.webp',1440,77);
encode(cover+'bay.webp',cover+'bay-small.webp',216,42);
