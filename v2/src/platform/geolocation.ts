import type { Lang } from '../core/types';
import { tx } from '../i18n/dict';

export interface UserLocation {
  lng: number;
  lat: number;
  accuracy?: number;
  simulated: boolean;
  calibrated?: boolean;
  labelZh?: string;
  labelEn?: string;
  reasonZh?: string;
  reasonEn?: string;
}

export const LINGSHUI_ANCHORS: readonly { id: string; zh: string; en: string; coord: [number, number] }[] = [
  { id: 'lian', zh: '黎安校区', en: "Li'an Campus", coord: [110.01209, 18.39861] },
  { id: 'xincun', zh: '新村港', en: 'Xincun Pier', coord: [109.97588, 18.41227] },
  { id: 'town', zh: '陵水县城', en: 'Lingshui Town', coord: [110.0328, 18.5056] },
  { id: 'qingshui', zh: '清水湾', en: 'Qingshui Bay', coord: [109.8995, 18.3962] },
  { id: 'station', zh: '陵水高铁站', en: 'Lingshui HSR', coord: [110.0398, 18.5234] },
];

const DEMO_PIER: [number, number] = [109.97588, 18.41227];

function inLingshui(lat: number, lng: number): boolean {
  return lat >= 18.2 && lat <= 18.88 && lng >= 109.65 && lng <= 110.4;
}

function inHainan(lat: number, lng: number): boolean {
  return lat >= 18.08 && lat <= 20.2 && lng >= 108.55 && lng <= 111.15;
}

/**
 * Sample high-accuracy GPS/OS positioning for up to `maxWaitMs` using watchPosition,
 * discarding stale cache (`maximumAge: 0`) and keeping the reading with the lowest accuracy radius.
 * Resolves early as soon as a crisp fix (`<= 45m`) arrives!
 */
function sampleBestPosition(maxWaitMs = 4500): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    let best: GeolocationPosition | null = null;
    let settled = false;
    let watchId: number | null = null;

    const finish = (pos: GeolocationPosition | null, err?: GeolocationPositionError) => {
      if (settled) return;
      settled = true;
      if (watchId != null) {
        try {
          navigator.geolocation.clearWatch(watchId);
        } catch {
          // ignore
        }
      }
      window.clearTimeout(timer);
      if (pos) resolve(pos);
      else reject(err || { code: 3, message: 'timeout' });
    };

    const timer = window.setTimeout(() => {
      finish(best);
    }, maxWaitMs);

    if (typeof navigator.geolocation.watchPosition === 'function') {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (!best || (pos.coords.accuracy || 99999) < (best.coords.accuracy || 99999)) {
            best = pos;
          }
          if ((pos.coords.accuracy || 99999) <= 45) {
            finish(best);
          }
        },
        (err) => {
          if (err.code === 1) {
            // Permission denied immediately
            finish(null, err);
          } else if (best) {
            finish(best);
          }
        },
        { enableHighAccuracy: true, timeout: maxWaitMs, maximumAge: 0 }
      );
    } else {
      navigator.geolocation.getCurrentPosition(
        (pos) => finish(pos),
        (err) => finish(null, err),
        { enableHighAccuracy: true, timeout: maxWaitMs, maximumAge: 0 }
      );
    }
  });
}

export async function requestUserLocation(lang: Lang): Promise<{ loc: UserLocation; message: string }> {
  const isSecure =
    typeof window !== 'undefined' &&
    (window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1');

  const fallback = (reasonZh: string, reasonEn: string) => ({
    loc: { lng: DEMO_PIER[0], lat: DEMO_PIER[1], simulated: true, reasonZh, reasonEn },
    message: tx(lang, [
      `定位参考·新村码头（${reasonZh}）`,
      `Reference pin at Xincun Pier (${reasonEn})`,
    ]),
  });

  if (!isSecure) {
    return fallback('本地 file:// 环境禁用 GPS，可在下方手动点选你的真实位置', 'GPS disabled on file:// — pick your spot below');
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation?.getCurrentPosition) {
    return fallback('浏览器不支持定位接口', 'Geolocation API unavailable');
  }

  let pos: GeolocationPosition | null = null;
  let lastErrCode = 0;

  try {
    pos = await sampleBestPosition(4800);
  } catch (err) {
    lastErrCode = (err as GeolocationPositionError)?.code || 0;
    if (lastErrCode !== 1) {
      try {
        pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 4000,
            maximumAge: 10000,
          });
        });
      } catch (err2) {
        lastErrCode = (err2 as GeolocationPositionError)?.code || lastErrCode;
      }
    }
  }

  if (!pos) {
    if (lastErrCode === 1) {
      return fallback('未获定位权限，可在下方一键校准所在位置', 'Permission denied — pick your spot below');
    }
    return fallback('定位超时，可在下方一键校准所在位置', 'Location timed out — pick your spot below');
  }

  const lat = pos.coords.latitude;
  const lng = pos.coords.longitude;
  const acc = Math.round(pos.coords.accuracy || 0);

  if (inLingshui(lat, lng)) {
    const accStr = acc >= 1000 ? `${(acc / 1000).toFixed(1)}km` : `${acc}m`;
    const isCoarse = acc > 150;
    return {
      loc: { lng, lat, accuracy: acc, simulated: false },
      message: isCoarse
        ? tx(lang, [
            `已定位在陵水（网络粗定位 ±${accStr}，可点下方快捷按钮精准校准）`,
            `Located in Lingshui (coarse ±${accStr} — tap an anchor below to calibrate)`,
          ])
        : tx(lang, [
            `精准定位成功（${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E · ±${accStr}）`,
            `High-accuracy fix (${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E · ±${accStr})`,
          ]),
    };
  }

  if (inHainan(lat, lng) || acc >= 2000) {
    const accStr = acc >= 1000 ? `${(acc / 1000).toFixed(0)} km` : `${acc} m`;
    return fallback(
      `电脑/宽带 IP 定位偏至 ${lat.toFixed(2)}°N, ${lng.toFixed(2)}°E（误差 ±${accStr}），可点下方按钮一键校准陵水真实位置`,
      `Network IP fix drifted to ${lat.toFixed(2)}°N, ${lng.toFixed(2)}°E (±${accStr}) — tap an anchor below to pin your exact spot`
    );
  }

  return fallback(
    `设备回报坐标 ${lat.toFixed(2)}°N, ${lng.toFixed(2)}°E 超出陵水海图范围，可在下方一键校准`,
    `Reported fix ${lat.toFixed(2)}°N, ${lng.toFixed(2)}°E is outside Lingshui — pick an anchor below`
  );
}
