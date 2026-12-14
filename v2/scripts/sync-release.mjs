// Single-source release publisher for Offshore 48 Hours v2.
// 1. Syncs v2/dist/ -> docs/ (GitHub Pages) AND finals/v2-pwa/ (Finals Offline Mirror), removing stale assets.
// 2. Dynamically runs the live TypeScript RoutePlanner + computeBudget + getFerryStatuses + computeChainVerification
//    to auto-generate finals/预算与分享对照表.md (zero hardcoded budgets, stop counts, return times, or ferry reminders).
// 3. Repackages 离岸48小时-决赛预览包.zip from finals/ so the finals archive always bundles the latest v2-pwa release.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const V2 = path.resolve(__dirname, '..');
const ROOT = path.resolve(V2, '..');
const DIST = path.join(V2, 'dist');
const DOCS = path.join(ROOT, 'docs');
const FINALS = path.join(ROOT, 'finals');
const FINALS_V2 = path.join(FINALS, 'v2-pwa');
const FINALS_ZIP = path.join(ROOT, '离岸48小时-决赛预览包.zip');
const require = createRequire(import.meta.url);

function copyDirClean(src, dst, preserve = new Set()) {
  if (!fs.existsSync(src)) {
    throw new Error(`Missing build directory: ${src}. Run "npm run --prefix v2 build" first.`);
  }
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(dst, { withFileTypes: true })) {
    if (preserve.has(entry.name)) continue;
    fs.rmSync(path.join(dst, entry.name), { recursive: true, force: true });
  }
  const copyRec = (from, to) => {
    fs.mkdirSync(to, { recursive: true });
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
      const s = path.join(from, entry.name);
      const d = path.join(to, entry.name);
      if (entry.isDirectory()) {
        copyRec(s, d);
      } else if (!entry.name.endsWith('.map')) {
        fs.copyFileSync(s, d);
      }
    }
  };
  copyRec(src, dst);
}

/** Dynamically evaluate live planner metrics for all canonical routes (zero hardcoded numbers). */
function computeCanonicalRows() {
  const esbuild = require(path.join(V2, 'node_modules', 'esbuild'));
  const script = `
    import routeRaw from './src/generated/route.json';
    import poisRaw from './src/generated/pois.json';
    import geoRaw from './src/generated/geo.json';
    import { WaterIndex, unpackGeo } from './src/core/geo';
    import { RoadRouter } from './src/core/router';
    import { RoutePlanner } from './src/core/planner';
    import { computeBudget } from './src/core/budget';
    import { getFerryStatuses } from './src/core/studio';
    import { computeChainVerification } from './src/core/verify';
    import { hhmm } from './src/core/time';

    const geo = unpackGeo(geoRaw as any);
    const water = new WaterIndex(geo);
    const router = new RoadRouter(geo, water);
    const planner = new RoutePlanner(routeRaw as any, poisRaw as any, router);
    const settings = { depDate: '2026-12-18', depTime: '14:00', transport: 'taxi' as const, party: 2 };

    const specs = [
      { key: 'classic', branch: 'main' as const, name: '经典山海（原计划）', desc: '分界洲岛 + 疍家渔排晚饭 + 南湾猴岛跨海索道', url: 'https://yeduwuren0.github.io/offshore48/' },
      { key: 'classic', branch: 'alt' as const, name: '今晚改在岸上吃', desc: '保留分界洲岛与次日行程，仅次日晚改新村码头日落 + 夜市', url: 'https://yeduwuren0.github.io/offshore48/#b=alt' },
      { key: 'lighthouse', branch: 'main' as const, name: '灯塔慢游', desc: '香水湾 + 清水湾 + 龙头岭 + 自由灯塔日落（0 渡轮 0 索道）', url: 'https://yeduwuren0.github.io/offshore48/#preset=lighthouse' },
      { key: 'windy', branch: 'main' as const, name: '岸上吃货（全程不坐船）', desc: '县城夜市 + 老温焖鹅 + 疍家博物馆 + 新村夜市（0 渡轮 0 索道）', url: 'https://yeduwuren0.github.io/offshore48/#preset=windy' },
    ];

    const rows = specs.map((sp) => {
      const plan = planner.presetPlan(sp.key as any, settings, sp.branch, 'zh');
      if (!plan.ok) throw new Error('Preset failed: ' + sp.key + '/' + sp.branch + ': ' + plan.error);
      const bud = computeBudget(plan.out);
      const stopIds = new Set(plan.days.flat());
      const ferries = getFerryStatuses(16 * 60, stopIds).filter((f) => f.inRoute);
      const ferrySummary = ferries.length
        ? ferries.map((f) => f.shortZh + ' ' + f.cutStr).join(' · ')
        : '当前无离岛船程 ✓';
      const endStop = [...plan.out].reverse().find((c) => c.type === 'stop' && c.x.kind === 'end');
      const returnTime = endStop && endStop.type === 'stop' ? 'SUN ' + hhmm(endStop.x.arrive) : 'SUN 14:00';
      const ver = computeChainVerification(plan.out, routeRaw as any);
      return {
        name: sp.name,
        desc: sp.desc,
        url: sp.url,
        stops: plan.days.flat().length,
        returnTime,
        ferrySummary,
        lean: bud.lean.total,
        comfort: bud.comfort.total,
        verifyRatio: ver.firm + '/' + ver.total,
        checklistCount: ver.checklist.length,
      };
    });
    process.stdout.write(JSON.stringify(rows));
  `;
  const built = esbuild.buildSync({
    stdin: { contents: script, resolveDir: V2, loader: 'ts' },
    bundle: true,
    platform: 'node',
    write: false,
  });
  const json = execFileSync(process.execPath, [], {
    cwd: V2,
    input: built.outputFiles[0].text,
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
  });
  return JSON.parse(json);
}

function fmtMoney(n) {
  return Number(n).toLocaleString('en-US');
}

function repackageFinalsZip() {
  if (!fs.existsSync(FINALS)) return;
  const pyZip = `
import os, sys, zipfile
src = sys.argv[1]
dst = sys.argv[2]
tmp = dst + '.tmp'
count = 0
with zipfile.ZipFile(tmp, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for root, dirs, files in os.walk(src):
        dirs.sort()
        files.sort()
        for fn in files:
            full = os.path.join(root, fn)
            rel = os.path.relpath(full, src).replace('\\\\', '/')
            zf.write(full, '离岸48小时/' + rel)
            count += 1
os.replace(tmp, dst)
print(count)
`;
  const count = execFileSync('python', ['-c', pyZip, FINALS, FINALS_ZIP], { encoding: 'utf8' }).trim();
  const sizeMb = (fs.statSync(FINALS_ZIP).size / (1024 * 1024)).toFixed(1);
  console.log(`[sync-release] Repackaged ${path.basename(FINALS_ZIP)} (${count} files, ${sizeMb} MiB, includes finals/v2-pwa/).`);
}

function main() {
  // 1. Sync v2/dist -> docs/ (preserving .nojekyll)
  copyDirClean(DIST, DOCS, new Set(['.nojekyll']));
  const nojekyll = path.join(DOCS, '.nojekyll');
  if (!fs.existsSync(nojekyll)) fs.writeFileSync(nojekyll, '');

  // 2. Sync v2/dist -> finals/v2-pwa/ (byte-for-byte identical finals release mirror)
  if (fs.existsSync(FINALS)) {
    copyDirClean(DIST, FINALS_V2);

    // 3. Emit 1-click Windows offline launcher for finals venue (runs with ?offline=1)
    const launcherCmd = `@echo off
chcp 65001 >nul
cd /d "%~dp0v2-pwa"
echo ================================================================
echo   离岸48小时 Offshore 48 Hours v2 · 决赛离线展示启动器
echo   地址: http://127.0.0.1:4848/?offline=1
echo   投屏模式: http://127.0.0.1:4848/?offline=1^&present=1
echo   按 Ctrl+C 可停止本地服务
echo ================================================================
start "" "http://127.0.0.1:4848/?offline=1"
python -m http.server 4848 --bind 127.0.0.1
`;
    fs.writeFileSync(path.join(FINALS, '启动新版v2-离线展示.cmd'), launcherCmd, 'utf8');

    // 4. Dynamically compute & emit canonical single-source budget & share URL reference table
    const rows = computeCanonicalRows();
    const tableLines = rows
      .map(
        (r) =>
          `| **${r.name}** | ${r.desc} | ${r.stops} 站 · ${r.returnTime} 返校 | ${r.ferrySummary} | **¥${fmtMoney(r.lean)}–${fmtMoney(r.comfort)}** | ${r.verifyRatio}（${r.checklistCount} 项） | ${r.url} |`
      )
      .join('\n');

    const canonicalDoc = `# 《离岸48小时》决赛唯一发布版本 · 预算与分享链接对照表

> 本文档由 \`node v2/scripts/sync-release.mjs\` 调用实时规划器 \`RoutePlanner\` 自动计算生成（零硬编码），与线上站点 \`docs/\`（GitHub Pages）、决赛镜像 \`finals/v2-pwa/\` 及根目录 \`离岸48小时-决赛预览包.zip\` 保持完全一致。

## 统一路线预算（默认：2026-12-18 14:00 出发 · 2 人同行 · 网约车）

| 方案 | 行程特征 | 站数与返校 | 离岛船班提醒 | 默认人均预算 | 核实覆盖 | 专属还原链接（扫码一致） |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
${tableLines}

## 现场展示快捷入口

- **决赛强制离线模式**（0 外部瓦片请求）：\`?offline=1\`
- **决赛大屏投屏模式**（隐藏编辑控件，放大预算数字与双语字幕）：\`?offline=1&present=1\`
- **本地离线一键启动**：双击 [启动新版v2-离线展示.cmd](启动新版v2-离线展示.cmd)
`;
    fs.writeFileSync(path.join(FINALS, '预算与分享对照表.md'), canonicalDoc, 'utf8');

    // 5. Repackage root finals ZIP archive so it bundles the latest finals/v2-pwa/ & auto-generated reference table
    repackageFinalsZip();
  }

  console.log('[sync-release] Synced v2/dist -> docs/ and finals/v2-pwa/ cleanly (0 stale assets).');
}

main();
