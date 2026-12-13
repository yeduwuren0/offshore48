import type { Lang } from '../core/types';
import { tx } from '../i18n/dict';

export interface UserLocation {
  lng: number;
  lat: number;
  simulated: boolean;
  reasonZh?: string;
  reasonEn?: string;
}

const DEMO_PIER: [number, number] = [109.97588, 18.41227];

export function requestUserLocation(lang: Lang): Promise<{ loc: UserLocation; message: string }> {
  const isSecure = typeof window !== 'undefined' && (window.isSecureContext || location.hostname === 'localhost');
  const fallback = (reasonZh: string, reasonEn: string) => ({
    loc: { lng: DEMO_PIER[0], lat: DEMO_PIER[1], simulated: true, reasonZh, reasonEn },
    message: tx(lang, [
      `📍 模拟定位·新村码头（${reasonZh}）`,
      `📍 Demo pin at Xincun Pier (${reasonEn})`,
    ]),
  });

  if (!isSecure) {
    return Promise.resolve(
      fallback('当前为本地 file:// 非 HTTPS 环境，浏览器禁用 GPS', 'GPS disabled on local file:// (requires HTTPS)')
    );
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation?.getCurrentPosition) {
    return Promise.resolve(fallback('浏览器不支持定位接口', 'Geolocation API unavailable'));
  }

  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback('定位超时，已切新村码头示意', 'GPS timed out — showing Xincun Pier demo'));
      }
    }, 4600);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (lat >= 18.2 && lat <= 18.75 && lng >= 109.7 && lng <= 110.35) {
          resolve({
            loc: { lng, lat, simulated: false },
            message: tx(lang, ['📍 已获取陵水现场 GPS 定位（仅本机使用）', '📍 Live GPS in Lingshui (local only, never uploaded)']),
          });
        } else {
          resolve(
            fallback('您当前不在陵水境内，已定位至新村码头演示', 'Outside Lingshui bounds — showing Xincun Pier demo')
          );
        }
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(fallback('未获定位权限，已定位至新村码头演示', 'Permission denied — showing Xincun Pier demo'));
      },
      { enableHighAccuracy: false, timeout: 4500, maximumAge: 60000 }
    );
  });
}
