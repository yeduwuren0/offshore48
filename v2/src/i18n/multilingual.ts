import type { Lang, TransportMode } from '../core/types';

export const LANG_META: readonly { code: Lang; short: string; native: string }[] = [
  { code: 'zh', short: '中', native: '中文' },
  { code: 'bi', short: '双语', native: '中/EN' },
  { code: 'en', short: 'EN', native: 'English' },
  { code: 'ja', short: '日本語', native: '日本語' },
  { code: 'ko', short: '한국어', native: '한국어' },
  { code: 'fr', short: 'FR', native: 'Français' },
];

export function isNonZhLang(lang: Lang): boolean {
  return lang === 'en' || lang === 'ja' || lang === 'ko' || lang === 'fr';
}

/**
 * Complete dictionary mapping English/Chinese UI strings to JA / KO / FR.
 * Keys are matched by exact English phrase first, then Chinese phrase.
 */
const UI_I18N: Record<string, { ja: string; ko: string; fr: string }> = {
  'Offshore 48 Hours': { ja: 'オフショア48時間', ko: '오프쇼어 48시간', fr: '48h au Large' },
  'Classic Coast': { ja: '定番の海山', ko: '클래식 해안', fr: 'Côte Classique' },
  Lighthouse: { ja: '灯台スロー旅', ko: '등대 슬로우', fr: 'Phare & Baies' },
  'Shore Food': { ja: '港町グルメ', ko: '해안 미식', fr: 'Saveurs Côtières' },
  'Custom Plan': { ja: 'カスタム旅程', ko: '맞춤 일정', fr: 'Plan Perso' },
  Chart: { ja: '海図', ko: '해도', fr: 'Carte' },
  Satellite: { ja: '衛星', ko: '위성', fr: 'Satellite' },
  Topo: { ja: '地形', ko: '지형', fr: 'Relief' },
  'This stop': { ja: '現在の駅', ko: '현재 정류장', fr: 'Étape' },
  'Full log': { ja: '全航程', ko: '전체 일정', fr: 'Itinéraire' },
  Explore: { ja: '探索', ko: '탐색', fr: 'Explorer' },
  Budget: { ja: '予算', ko: '예산', fr: 'Budget' },
  Checklist: { ja: '出発前確認', ko: '출발 체크', fr: 'Check-list' },
  'Pass & Card': { ja: '乗船券・葉書', ko: '승선권·엽서', fr: 'Billet & Carte' },
  Photos: { ja: '写真', ko: '사진', fr: 'Photos' },
  '+ Edit route': { ja: '＋ 旅程編集', ko: '+ 일정 편집', fr: '+ Modifier' },
  'Cruise 48h': { ja: '48hクルーズ', ko: '48h 크루즈', fr: 'Croisière 48h' },
  Pause: { ja: '一時停止', ko: '일시정지', fr: 'Pause' },
  Locate: { ja: '現在地', ko: '내 위치', fr: 'Localiser' },
  Fit: { ja: '全景', ko: '전체보기', fr: 'Vue globale' },
  'Explore map': { ja: '地図を見る', ko: '지도 둘러보기', fr: 'Explorer' },
  'Sail the 48h': { ja: '48時間の旅へ', ko: '48시간 출항', fr: 'Embarquer' },
  'Play the trip': { ja: '旅を再生', ko: '여행 재생', fr: 'Lancer le voyage' },
  stops: { ja: 'スポット', ko: '정류장', fr: 'étapes' },
  pp: { ja: '1人あたり', ko: '1인당', fr: 'par pers.' },
  'pp (est. stu)': { ja: '1人(学割目安)', ko: '1인(학생할인)', fr: 'pers. (étud.)' },
  Lean: { ja: '節約', ko: '알뜰', fr: 'Éco' },
  Comfort: { ja: '快適', ko: '여유', fr: 'Confort' },
  Undo: { ja: '元に戻す', ko: '실행 취소', fr: 'Annuler' },
  Close: { ja: '閉じる', ko: '닫기', fr: 'Fermer' },
  Done: { ja: '完了', ko: '완료', fr: 'Terminer' },
  'Offline ready': { ja: 'オフライン可', ko: '오프라인 가능', fr: 'Hors-ligne OK' },
  Smart: { ja: 'スマート計画', ko: '스마트 계획', fr: 'IA Locale' },
  Tide: { ja: '潮汐', ko: '조수', fr: 'Marées' },
  Journal: { ja: '旅手帳', ko: '여행 수첩', fr: 'Carnet' },
  Share: { ja: '共有', ko: '공유', fr: 'Partager' },
  'Trip setup': { ja: '出発・設定', ko: '출발·설정', fr: 'Réglages' },
  'More tools': { ja: 'その他ツール', ko: '더보기 도구', fr: 'Plus d’outils' },
  Map: { ja: '地図', ko: '지도', fr: 'Carte' },
  Trip: { ja: '旅程', ko: '일정', fr: 'Trajet' },
  Me: { ja: 'マイページ', ko: '마이', fr: 'Moi' },
  Legend: { ja: '凡例', ko: '범례', fr: 'Légende' },
  'Passed road (solid)': { ja: '通過済み（実線）', ko: '지나온 길 (실선)', fr: 'Trajet parcouru (plein)' },
  'Upcoming road (dashed)': { ja: '予定ルート（破線）', ko: '예정 경로 (점선)', fr: 'Trajet à venir (pointillé)' },
  'Ferry / Sea cableway': { ja: 'フェリー・海上索道', ko: '페리 / 해상 케이블카', fr: 'Ferry / Téléphérique' },
  'Hainan East HSR': { ja: '海南東環高速鉄道', ko: '하이난 동환 고속철도', fr: 'TGV Hainan Est' },
  'Itinerary stop badge': { ja: '旅程スポット番号', ko: '일정 정류장 배지', fr: 'Badge d’étape' },
  Ruler: { ja: '測距', ko: '거리 측정', fr: 'Règle' },
  Tips: { ja: 'メモ', ko: '팁', fr: 'Astuces' },
  Film: { ja: 'ショート映画', ko: '단편 영화', fr: 'Film' },
  Surf: { ja: '波音', ko: '파도 소리', fr: 'Vagues' },
  '18:08 Rafts': { ja: '漁筏の点灯', ko: '어선 점등', fr: 'Lueurs 18h08' },
  Details: { ja: '詳細', ko: '상세', fr: 'Détails' },
  Ferry: { ja: 'フェリー', ko: '페리', fr: 'Ferry' },
  Taxi: { ja: 'タクシー', ko: '택시', fr: 'Taxi' },
  Car: { ja: 'レンタカー', ko: '렌터카', fr: 'Voiture' },
  Bus: { ja: 'バス', ko: '버스', fr: 'Bus' },
  'E-bike': { ja: '電動バイク', ko: '전기 스쿠터', fr: 'Scooter él.' },
  Walk: { ja: '徒歩', ko: '도보', fr: 'À pied' },
  Cableway: { ja: 'ロープウェイ', ko: '케이블카', fr: 'Téléphérique' },
  Transport: { ja: '移動手段', ko: '이동 수단', fr: 'Transport' },
  'Edit Itinerary by Day': { ja: '日別ルート編集', ko: '일차별 일정 편집', fr: 'Modifier par jour' },
  'CURRENT / NEXT': { ja: '現在・次の駅', ko: '현재 / 다음', fr: 'ÉTAPE SUIVANTE' },
  arr: { ja: '着', ko: '도착', fr: 'arr.' },
  Free: { ja: '無料', ko: '무료', fr: 'Gratuit' },
  'Cost Sheet': { ja: '費用内訳', ko: '비용 명세', fr: 'Budget détaillé' },
  'Trip Setup & Roommate Matcher': { ja: '出発設定＆ルームメイト調整', ko: '출발 설정 & 룸메이트 매칭', fr: 'Réglages & Duo' },
  'Tide & Student ID': { ja: '潮汐と学生証', ko: '조수 & 학생증', fr: 'Marée & Carte étudiant' },
  'Travel Journal': { ja: '旅の思い出帳', ko: '여행 수첩', fr: 'Carnet de voyage' },
  'Pass & Postcard': { ja: '乗船券と絵葉書', ko: '승선권과 엽서', fr: 'Billet & Carte postale' },
  'What-If & NL Plan': { ja: 'もしも＆自然言語計画', ko: '만약에 & 자연어 계획', fr: 'Simulateur & IA' },
  'Dual-Roommate Mode': { ja: '2人の好みマッチング', ko: '2인 취향 매칭', fr: 'Mode Duo' },
  'Smart Planner': { ja: 'スマート旅程プランナー', ko: '스마트 일정 플래너', fr: 'Planificateur IA' },
  Dawn: { ja: '夜明け', ko: '새벽', fr: 'Aube' },
  Morning: { ja: '朝', ko: '아침', fr: 'Matin' },
  Midday: { ja: '正午', ko: '정오', fr: 'Midi' },
  Sunset: { ja: '夕暮れ', ko: '노을', fr: 'Crépuscule' },
  '18:08 Lights': { ja: '18:08 漁火点灯', ko: '18:08 어화 점등', fr: 'Lueurs 18h08' },
  Night: { ja: '夜景', ko: '야경', fr: 'Nuit' },
  Starlight: { ja: '星空', ko: '별빛', fr: 'Étoiles' },
  'Show driver / staff': { ja: '運転手に見せる', ko: '기사님께 보여주기', fr: 'Montrer au chauffeur' },
  'Voice guide': { ja: '音声ガイド', ko: '음성 안내', fr: 'Guide audio' },
  'Collect stamp': { ja: 'スタンプ押印', ko: '스탬프 찍기', fr: 'Tamponner' },
  Stamped: { ja: '押印済み', ko: '스탬프 완료', fr: 'Tamponné' },
  'Add after': { ja: 'この後に追加', ko: '뒤에 추가', fr: 'Ajouter après' },
  'Remove stop': { ja: 'この駅を削除', ko: '정류장 삭제', fr: 'Retirer' },
  Before: { ja: '変更前', ko: '변경 전', fr: 'Avant' },
  After: { ja: '変更後', ko: '변경 후', fr: 'Après' },
  Stops: { ja: 'スポット数', ko: '정류장 수', fr: 'Étapes' },
  'Budget / pp': { ja: '1人予算', ko: '1인 예산', fr: 'Budget / pers.' },
  Yes: { ja: 'あり', ko: '있음', fr: 'Oui' },
  No: { ja: 'なし', ko: '없음', fr: 'Non' },
  Removed: { ja: '削除済み', ko: '삭제됨', fr: 'Retiré' },
  Added: { ja: '追加済み', ko: '추가됨', fr: 'Ajouté' },
  Open: { ja: '営業中', ko: '영업 중', fr: 'Ouvert' },
  Closed: { ja: '休業中', ko: '마감', fr: 'Fermé' },
  'Start date': { ja: '出発日', ko: '출발일', fr: 'Date de départ' },
  'Depart time': { ja: '出発時刻', ko: '출발 시간', fr: 'Heure de départ' },
  Party: { ja: '人数', ko: '인원', fr: 'Voyageurs' },
  'Switch to all': { ja: '全区間を一括変更', ko: '전 구간 일괄 적용', fr: 'Tout appliquer' },
  'Per-leg mode': { ja: '区間ごとに変更可', ko: '구간별 이동수단', fr: 'Par tronçon' },
  'Click to inspect': { ja: 'クリックして詳細', ko: '클릭해 보기', fr: 'Cliquer pour voir' },
  'Check locally': { ja: '現地確認', ko: '현장 확인', fr: 'À vérifier' },
  'Next phrase': { ja: '次の詩句', ko: '다음 문구', fr: 'Mot suivant' },
  'Reset rafts': { ja: '漁筏に戻す', ko: '어선 복원', fr: 'Radeaux' },
  'Lantern words': { ja: '漁火メッセージ', ko: '어화 문구', fr: 'Mots lumineux' },
  All: { ja: 'すべて', ko: '전체', fr: 'Tous' },
  FERRY: { ja: 'フェリー', ko: '페리', fr: 'FERRY' },
  Daidai: { ja: '呆呆島', ko: '다이다이', fr: 'Daidai' },
  FJZ: { ja: '分界洲', ko: '펀제저우', fr: 'FJZ' },
  Nightfall: { ja: '漁火点灯', ko: '어화 점등', fr: 'Lueurs' },
  'More ▾': { ja: '詳細 ▾', ko: '상세 ▾', fr: 'Détails ▾' },
  'No offshore ferry ✓': { ja: '離島便なし ✓', ko: '배편 없음 ✓', fr: 'Sans ferry ✓' },
  'Live Island Ferry Cutoffs': { ja: '離島最終便リアルタイム目安', ko: '섬 막배 실시간 안내', fr: 'Derniers ferries en direct' },
  'Not in plan': { ja: '旅程外', ko: '일정 외', fr: 'Hors trajet' },
  Skipped: { ja: 'スキップ済', ko: '건너뜀', fr: 'Ignoré' },
  '18:08 Raft Lights': { ja: '18:08 漁筏ライトアップ', ko: '18:08 어선 점등 쇼', fr: 'Lueurs des radeaux 18h08' },
  'Open Dec Tide Calendar': { ja: '12月潮汐カレンダーを開く', ko: '12월 조수표 열기', fr: 'Calendrier des marées' },
  'Boarding Pass & Postcard Studio': { ja: '乗船券＆絵葉書スタジオ', ko: '승선권 & 엽서 스튜디오', fr: 'Studio Billet & Carte' },
  'Download Front PNG': { ja: '表面PNGを保存', ko: '앞면 PNG 저장', fr: 'Télécharger recto' },
  'Download Back PNG': { ja: '裏面PNGを保存', ko: '뒷면 PNG 저장', fr: 'Télécharger verso' },
  'Print A4 Double-Sided': { ja: 'A4両面印刷', ko: 'A4 양면 인쇄', fr: 'Imprimer A4 R/V' },
  'Copy Restore Link': { ja: '復元リンクをコピー', ko: '복원 링크 복사', fr: 'Copier le lien' },
  'Export HD Postcard PNG (1200×800)': { ja: '高画質絵葉書を保存 (1200×800)', ko: 'HD 엽서 저장 (1200×800)', fr: 'Exporter carte HD (1200×800)' },
  'Confirm Before You Go': { ja: '出発前の確認リスト', ko: '출발 전 확인 체크리스트', fr: 'Vérifications avant départ' },
  Confirmed: { ja: '確認済み', ko: '확인 완료', fr: 'Confirmé' },
  'Foreign Roommate Pre-Trip Checklist': { ja: '外国人ルームメイト向け準備リスト', ko: '외국인 룸메이트 준비 체크리스트', fr: 'Check-list colocataire étranger' },
  'Photo Credits (17 Real-Place Photos)': { ja: '現地写真クレジット（全17枚）', ko: '현장 사진 출처 (17장)', fr: 'Crédits photos (17 lieux)' },
  'Bilingual Driver & Local Card': { ja: '運転手・現地コミュニケーションカード', ko: '기사님·현지 소통 카드', fr: 'Carte Chauffeur & Local' },
  'Large Text for Driver': { ja: '大きく表示して見せる', ko: '큰 글씨로 보여주기', fr: 'Grand format chauffeur' },
  'Normal Size': { ja: '通常サイズ', ko: '기본 크기', fr: 'Taille normale' },
  DESTINATION: { ja: '目的地', ko: '목적지', fr: 'DESTINATION' },
  'TO DRIVER': { ja: '運転手へ', ko: '기사님께', fr: 'AU CHAUFFEUR' },
  'TICKET COUNTER': { ja: '窓口・切符売場', ko: '매표소', fr: 'GUICHET' },
  'AT RESTAURANT': { ja: 'レストラン注文', ko: '식당 주문', fr: 'AU RESTAURANT' },
  'Add or move stops': { ja: 'スポットを追加・日別移動', ko: '장소 추가 / 일차 이동', fr: 'Ajouter ou déplacer' },
  'Auto best slot': { ja: '最適な順番に自動配置', ko: '최적 위치 자동 배치', fr: 'Meilleur créneau auto' },
  'First stop of day': { ja: 'その日の最初の駅に配置', ko: '당일 첫 번째 정류장', fr: 'Première étape du jour' },
  Included: { ja: '日程内', ko: '일정 포함', fr: 'Inclus' },
  'Boat req.': { ja: '要チャーター船', ko: '별도 선박 필요', fr: 'Bateau requis' },
  '+ Add': { ja: '＋ 追加', ko: '+ 추가', fr: '+ Ajouter' },
  'View New Route': { ja: '新ルートを見る', ko: '새 경로 보기', fr: 'Voir le trajet' },
  'Undo Change': { ja: '変更を取消', ko: '변경 취소', fr: 'Annuler' },
  'Click details': { ja: '詳細を見る', ko: '상세 보기', fr: 'Voir détails' },
  'Click to add': { ja: 'クリックして追加', ko: '클릭해 추가', fr: 'Cliquer pour ajouter' },
  'Details →': { ja: '詳細 →', ko: '상세 →', fr: 'Détails →' },
  'On map': { ja: '地図に表示中', ko: '지도 표시 중', fr: 'Sur carte' },
  Hidden: { ja: '非表示', ko: '숨김', fr: 'Masqué' },
  'In plan': { ja: '旅程に追加済', ko: '일정에 포함됨', fr: 'Dans le plan' },
  Enlarge: { ja: '拡大', ko: '크게 보기', fr: 'Agrandir' },
  'Driver Card': { ja: '運転手カード', ko: '기사님 카드', fr: 'Carte chauffeur' },
  'Audio Guide': { ja: '音声ガイド', ko: '음성 안내', fr: 'Guide audio' },
  Speaking: { ja: '再生中', ko: '낭독 중', fr: 'Lecture' },
  Stamp: { ja: 'スタンプ', ko: '스탬프', fr: 'Tampon' },
  'What-If': { ja: 'もしも計画', ko: '만약에 시뮬', fr: 'Simulateur' },
  Dual: { ja: '2人マッチ', ko: '2인 매칭', fr: 'Mode Duo' },
  'Flip Back': { ja: '裏面を見る', ko: '뒷면 보기', fr: 'Verso' },
  'Flip Front': { ja: '表面を見る', ko: '앞면 보기', fr: 'Recto' },
  Download: { ja: '保存', ko: '저장', fr: 'Télécharger' },
  'Tidepool': { ja: '磯遊び', ko: '갯벌 체험', fr: 'Marée basse' },
  'Local food': { ja: 'ご当地グルメ', ko: '현지 맛집', fr: 'Cuisine locale' },
  'Seafood': { ja: '海鮮', ko: '해산물', fr: 'Fruits de mer' },
  'Photo spots': { ja: '写真映え', ko: '포토 스팟', fr: 'Spots photo' },
  'Surf & water': { ja: 'サーフィン', ko: '서핑·수상', fr: 'Surf & mer' },
  'Rainforest': { ja: '熱帯雨林', ko: '열대우림', fr: 'Forêt trop.' },
  'Inaccurate IP fix? Pin your exact Lingshui spot:': {
    ja: '位置がずれていますか？陵水の現在地を選択：',
    ko: '위치가 부정확한가요? 링수이 현 위치를 선택하세요:',
    fr: 'Position imprécise ? Choisissez votre point à Lingshui :',
  },
  "Li'an Campus": { ja: '黎安キャンパス', ko: '리안 캠퍼스', fr: "Campus Li'an" },
  'Xincun Pier': { ja: '新村港', ko: '신춘 부두', fr: 'Port Xincun' },
  'Lingshui Town': { ja: '陵水県城', ko: '링수이 시내', fr: 'Ville Lingshui' },
  'Qingshui Bay': { ja: '清水湾', ko: '칭수이완', fr: 'Baie Qingshui' },
  'Lingshui HSR': { ja: '陵水駅', ko: '링수이역', fr: 'Gare Lingshui' },
  'Choose your route': { ja: 'ルートを選ぶ', ko: '여행 코스 선택', fr: 'Choisissez votre itinéraire' },
  'Trip settings': { ja: '出発設定', ko: '출발 설정', fr: 'Paramètres' },
  'Back on campus': { ja: '帰校予定', ko: '귀교 예정', fr: 'Retour campus' },
  'Est. per person': { ja: '1人予算目安', ko: '1인 예상 경비', fr: 'Budget / pers.' },
  Edit: { ja: '調整', ko: '수정', fr: 'Modifier' },
};

/** Translate pair cleanly: zh -> Chinese, bi -> "中文 · English", en -> English, ja/ko/fr -> localized or clean English fallback. */
export function translatePair(lang: Lang, pair: readonly [string, string], compactBi = false): string {
  if (lang === 'zh') return pair[0];
  if (lang === 'bi') {
    if (compactBi || !pair[1] || pair[0] === pair[1]) return pair[0];
    return `${pair[0]} · ${pair[1]}`;
  }
  if (lang === 'en') return pair[1];
  const hit = UI_I18N[pair[1]] || UI_I18N[pair[0]];
  if (hit) return hit[lang];
  return pair[1];
}

/** Localize Chinese opening-hours strings from pois.json so JA/KO/FR/EN never leak raw Chinese. */
export function localizeHours(raw: string | null | undefined, lang: Lang): string {
  if (!raw) return translatePair(lang, ['以现场为准', 'Check locally'], true);
  if (lang === 'zh') return raw;
  const en = raw
    .replace(/全天开放（建议退潮时段前往）/g, 'Open 24h (best at low tide)')
    .replace(/全天开放/g, 'Open 24h')
    .replace(/（周一常闭）/g, ' (Closed Mon)')
    .replace(/周一常闭/g, 'Closed Mon')
    .replace(/急诊24小时；门诊/g, 'ER 24h; Clinic ')
    .replace(/次日/g, 'next day ')
    .replace(/约/g, '~')
    .replace(/至/g, '–');
  if (lang === 'bi') {
    return en === raw ? raw : `${raw} · ${en}`;
  }
  if (lang === 'ja') {
    return en
      .replace(/Open 24h \(best at low tide\)/g, '24時間開放（干潮時推奨）')
      .replace(/Open 24h/g, '24時間開放')
      .replace(/Closed Mon/g, '月曜休館')
      .replace(/ER 24h; Clinic /g, '救急24h・外来 ');
  }
  if (lang === 'ko') {
    return en
      .replace(/Open 24h \(best at low tide\)/g, '24시간 개방 (간조 권장)')
      .replace(/Open 24h/g, '24시간 개방')
      .replace(/Closed Mon/g, '월요일 휴무')
      .replace(/ER 24h; Clinic /g, '응급실 24h · 외래 ');
  }
  if (lang === 'fr') {
    return en
      .replace(/Open 24h \(best at low tide\)/g, '24h/24 (marée basse)')
      .replace(/Open 24h/g, 'Ouvert 24h/24')
      .replace(/Closed Mon/g, 'Fermé lun.')
      .replace(/ER 24h; Clinic /g, 'Urgences 24h · ');
  }
  return en;
}

export function transportLabel(mode: TransportMode | 'walk' | 'ferry' | 'cable', lang: Lang): string {
  const map: Record<TransportMode | 'walk' | 'ferry' | 'cable', [string, string]> = {
    taxi: ['打车', 'Taxi'],
    car: ['自驾', 'Car'],
    bus: ['公交', 'Bus'],
    ebike: ['小电驴', 'E-bike'],
    walk: ['步行', 'Walk'],
    ferry: ['渡轮', 'Ferry'],
    cable: ['索道', 'Cableway'],
  };
  return translatePair(lang, map[mode]);
}

/** Complete translation table for all 68 OSM road names in Lingshui geo.json */
const ROAD_NAME_MAP: Record<string, { en: string; ja?: string; ko?: string; fr?: string }> = {
  '223国道': { en: 'G223 National Hwy', ja: '国道G223', ko: '국도 G223', fr: 'Nationale G223' },
  G223: { en: 'G223 Hwy', ja: '国道G223', ko: 'G223 국도', fr: 'Route G223' },
  G361: { en: 'G361 Hwy', ja: '国道G361', ko: 'G361 국도', fr: 'Route G361' },
  G98: { en: 'G98 Ring Expwy', ja: 'G98 環島高速', ko: 'G98 환도고속도로', fr: 'Autoroute G98' },
  'G98 环岛高速': { en: 'G98 Ring Expwy', ja: 'G98 環島高速', ko: 'G98 환도고속도로', fr: 'Autoroute G98' },
  '海南环线高速': { en: 'G98 Hainan Ring Expwy', ja: 'G98 海南環線高速', ko: 'G98 하이난 환선고속', fr: 'Autoroute G98 Hainan' },
  '海南环岛旅游公路': { en: 'Hainan Coastal Tourist Hwy', ja: '海南環島観光道路', ko: '하이난 해안 관광도로', fr: 'Route Côtière de Hainan' },
  '环岛旅游公路': { en: 'Coastal Tourist Hwy', ja: '環島観光道路', ko: '해안 관광도로', fr: 'Route Côtière' },
  '环热带雨林国家公园旅游公路': { en: 'Rainforest Park Scenic Hwy', ja: '熱帯雨林公園観光道', ko: '열대우림 관광도로', fr: 'Route Forêt Tropicale' },
  '山海高速': { en: 'Shanhai Expwy', ja: '山海高速', ko: '산하이 고속도로', fr: 'Autoroute Shanhai' },
  '琼乐高速': { en: 'Qiongle Expwy', ja: '瓊楽高速', ko: '충러 고속도로', fr: 'Autoroute Qiongle' },
  '陵水 - 昌江': { en: 'Lingshui–Changjiang Rd', ja: '陵水-昌江線', ko: '링수이-창장 도로', fr: 'Route Lingshui–Changjiang' },
  '万宁市X425石石线': { en: 'X425 Shishi Rd', ja: 'X425 石石線', ko: 'X425 스스선', fr: 'Route X425' },
  X661: { en: 'County Rd X661', ja: '県道X661', ko: '현도 X661', fr: 'Départ. X661' },
  X664: { en: 'County Rd X664', ja: '県道X664', ko: '현도 X664', fr: 'Départ. X664' },
  X665: { en: 'County Rd X665', ja: '県道X665', ko: '현도 X665', fr: 'Départ. X665' },
  X669: { en: 'County Rd X669', ja: '県道X669', ko: '현도 X669', fr: 'Départ. X669' },
  '清水湾大道': { en: 'Qingshui Bay Ave', ja: '清水湾大通り', ko: '칭수이완 대로', fr: 'Av. Baie Qingshui' },
  '清水湾三路': { en: 'Qingshui Bay 3rd Rd', ja: '清水湾三路', ko: '칭수이완 3로', fr: '3e Rue Qingshui' },
  '清水湾四路': { en: 'Qingshui Bay 4th Rd', ja: '清水湾四路', ko: '칭수이완 4로', fr: '4e Rue Qingshui' },
  '清水湾五路': { en: 'Qingshui Bay 5th Rd', ja: '清水湾五路', ko: '칭수이완 5로', fr: '5e Rue Qingshui' },
  '香水湾大道': { en: 'Xiangshui Bay Ave', ja: '香水湾大通り', ko: '샹수이완 대로', fr: 'Av. Baie Xiangshui' },
  '黎安大道': { en: "Li'an Ave", ja: '黎安大通り', ko: '리안 대로', fr: "Av. Li'an" },
  '文黎大道': { en: 'Wenli Ave', ja: '文黎大通り', ko: '원리 대로', fr: 'Av. Wenli' },
  '椰林大道': { en: 'Yelin Ave', ja: '椰林大通り', ko: '예린 대로', fr: 'Av. Yelin' },
  '椰林大桥': { en: 'Yelin Bridge', ja: '椰林大橋', ko: '예린 대교', fr: 'Pont Yelin' },
  '安马大道': { en: 'Anma Ave', ja: '安馬大通り', ko: '안마 대로', fr: 'Av. Anma' },
  '安马大桥': { en: 'Anma Bridge', ja: '安馬大橋', ko: '안마 대교', fr: 'Pont Anma' },
  '南湾路': { en: 'Nanwan Rd', ja: '南湾路', ko: '난완로', fr: 'Rue Nanwan' },
  '英海大道': { en: 'Yinghai Ave', ja: '英海大通り', ko: '잉하이 대로', fr: 'Av. Yinghai' },
  '珊瑚大道': { en: 'Coral Ave', ja: '珊瑚大通り', ko: '산호 대로', fr: 'Av. du Corail' },
  '海岸路': { en: 'Coastal Rd', ja: '海岸路', ko: '해안로', fr: 'Rue de la Côte' },
  '海丝路': { en: 'Maritime Silk Rd', ja: '海絲路', ko: '해사로', fr: 'Rue Soie Maritime' },
  '海棠北路': { en: 'Haitang North Rd', ja: '海棠北路', ko: '하이탕 북로', fr: 'Rue Haitang Nord' },
  '海棠南路': { en: 'Haitang South Rd', ja: '海棠南路', ko: '하이탕 남로', fr: 'Rue Haitang Sud' },
  '海田路': { en: 'Haitian Rd', ja: '海田路', ko: '하이톈로', fr: 'Rue Haitian' },
  '滨河北路': { en: 'Binhe North Rd', ja: '浜河北路', ko: '빈허 북로', fr: 'Quai Nord' },
  '滨河南路': { en: 'Binhe South Rd', ja: '浜河南路', ko: '빈허 남로', fr: 'Quai Sud' },
  '滨河南四横路': { en: 'Binhe S. 4th Cross Rd', ja: '浜河南四横路', ko: '빈허남 4횡로', fr: '4e Trav. Quai Sud' },
  '滨河南五横路': { en: 'Binhe S. 5th Cross Rd', ja: '浜河南五横路', ko: '빈허남 5횡로', fr: '5e Trav. Quai Sud' },
  '博学大道': { en: 'Boxue Ave', ja: '博学大通り', ko: '보쉐 대로', fr: 'Av. Boxue' },
  '明德大道': { en: 'Mingde Ave', ja: '明徳大通り', ko: '밍더 대로', fr: 'Av. Mingde' },
  '思源大道': { en: 'Siyuan Ave', ja: '思源大通り', ko: '쓰위안 대로', fr: 'Av. Siyuan' },
  '兴梅大道': { en: 'Xingmei Ave', ja: '興梅大通り', ko: '싱메이 대로', fr: 'Av. Xingmei' },
  '石梅大道': { en: 'Shimei Ave', ja: '石梅大通り', ko: '스메이 대로', fr: 'Av. Shimei' },
  '南门岭大道': { en: 'Nanmenling Ave', ja: '南門嶺大通り', ko: '난먼링 대로', fr: 'Av. Nanmenling' },
  '尖岭大道': { en: 'Jianling Ave', ja: '尖嶺大通り', ko: '젠링 대로', fr: 'Av. Jianling' },
  '桃源大道': { en: 'Taoyuan Ave', ja: '桃源大通り', ko: '타오위안 대로', fr: 'Av. Taoyuan' },
  '港仔大桥': { en: 'Gangzai Bridge', ja: '港仔大橋', ko: '강짜이 대교', fr: 'Pont Gangzai' },
  '水口大桥': { en: 'Shuikou Bridge', ja: '水口大橋', ko: '수이커우 대교', fr: 'Pont Shuikou' },
  '站前一横路': { en: 'Station Front Rd', ja: '駅前通り', ko: '역전 1횡로', fr: 'Rue de la Gare' },
  '建设路': { en: 'Jianshe Rd', ja: '建設路', ko: '젠서로', fr: 'Rue Jianshe' },
  '文化路': { en: 'Wenhua Rd', ja: '文化路', ko: '원화로', fr: 'Rue Wenhua' },
  '文教路': { en: 'Wenjiao Rd', ja: '文教路', ko: '원자오로', fr: 'Rue Wenjiao' },
  '新丰路': { en: 'Xinfeng Rd', ja: '新豊路', ko: '신펑로', fr: 'Rue Xinfeng' },
  '新民路': { en: 'Xinmin Rd', ja: '新民路', ko: '신민로', fr: 'Rue Xinmin' },
  '明月路': { en: 'Mingyue Rd', ja: '明月路', ko: '밍위에로', fr: 'Rue Mingyue' },
  '林旺北路': { en: 'Linwang North Rd', ja: '林旺北路', ko: '린왕 북로', fr: 'Rue Linwang Nord' },
  '林旺南路': { en: 'Linwang South Rd', ja: '林旺南路', ko: '린왕 남로', fr: 'Rue Linwang Sud' },
  '椰州路': { en: 'Yezhou Rd', ja: '椰州路', ko: '예저우로', fr: 'Rue Yezhou' },
  '江林路': { en: 'Jianglin Rd', ja: '江林路', ko: '장린로', fr: 'Rue Jianglin' },
  '花园路': { en: 'Huayuan Rd', ja: '花園路', ko: '화위안로', fr: 'Rue des Jardins' },
  '莲兴西路': { en: 'Lianxing West Rd', ja: '蓮興西路', ko: '롄싱 서로', fr: 'Rue Lianxing Ouest' },
  '藤桥路': { en: 'Tengqiao Rd', ja: '藤橋路', ko: '텅차오로', fr: 'Rue Tengqiao' },
  '陵文路': { en: 'Lingwen Rd', ja: '陵文路', ko: '링원로', fr: 'Rue Lingwen' },
  '龙海路': { en: 'Longhai Rd', ja: '龍海路', ko: '룽하이로', fr: 'Rue Longhai' },
  '万福路': { en: 'Wanfu Rd', ja: '万福路', ko: '완푸로', fr: 'Rue Wanfu' },
  '中科院路': { en: 'CAS Rd', ja: '中科院路', ko: '중과원로', fr: 'Rue CAS' },
  '北文南一路': { en: 'Beiwen S. 1st Rd', ja: '北文南一路', ko: '베이원남 1로', fr: 'Rue Beiwen Sud' },
  '北斗路': { en: 'Beidou Rd', ja: '北斗路', ko: '베이더우로', fr: 'Rue Beidou' },
};

const PEAK_NAME_MAP: Record<string, { en: string; ja: string; ko: string; fr: string }> = {
  '龙头岭': { en: 'Longtouling Peak', ja: '龍頭嶺', ko: '룽터우링 봉', fr: 'Mont Longtouling' },
  '文建岭': { en: 'Wenjianling Peak', ja: '文建嶺', ko: '원젠링 봉', fr: 'Mont Wenjianling' },
  '南湾岭': { en: 'Nanwanling Peak', ja: '南湾嶺', ko: '난완링 봉', fr: 'Mont Nanwanling' },
  '尖岭': { en: 'Jianling Peak', ja: '尖嶺', ko: '젠링 봉', fr: 'Mont Jianling' },
  '大牛岭': { en: 'Daniuling Peak', ja: '大牛嶺', ko: '다뉴링 봉', fr: 'Mont Daniuling' },
  '龙门岭': { en: 'Longmenling Peak', ja: '龍門嶺', ko: '룽먼링 봉', fr: 'Mont Longmenling' },
};

const PLACE_EXTRA_MAP: Record<string, { ja: string; ko: string; fr: string }> = {
  '新村潟湖': { ja: '新村ラグーン', ko: '신춘 석호', fr: 'Lagune Xincun' },
  '黎安潟湖': { ja: '黎安ラグーン', ko: '리안 석호', fr: "Lagune Li'an" },
  '南湾半岛': { ja: '南湾半島', ko: '난완 반도', fr: 'Péninsule Nanwan' },
  '黎安半岛': { ja: '黎安半島', ko: '리안 반도', fr: "Péninsule Li'an" },
  '陵水县城': { ja: '陵水県城', ko: '링수이 현성', fr: 'Bourg Lingshui' },
  '南 海': { ja: '南シナ海', ko: '남중국해', fr: 'Mer de Chine mérid.' },
  '清水湾': { ja: '清水湾', ko: '칭수이완', fr: 'Baie Qingshui' },
  '香水湾': { ja: '香水湾', ko: '샹수이완', fr: 'Baie Xiangshui' },
  '土福湾': { ja: '土福湾', ko: '투푸완', fr: 'Baie Tufu' },
  '英州镇': { ja: '英州鎮', ko: '잉저우진', fr: 'Yingzhou' },
  '新村镇': { ja: '新村鎮', ko: '신춘진', fr: 'Xincun' },
  '赤岭村': { ja: '赤嶺漁村', ko: '츠링 어촌', fr: 'Village Chiling' },
  '双帆石': { ja: '双帆石', ko: '솽판스', fr: 'Rochers Shuangfan' },
  '日月湾': { ja: '日月湾', ko: '르웨완', fr: 'Baie Riyue' },
  '▲ 吊罗山': { ja: '▲ 吊羅山', ko: '▲ 댜오뤄산', fr: '▲ Mt Diaoluoshan' },
  '▲ 牛岭': { ja: '▲ 牛嶺', ko: '▲ 뉴링', fr: '▲ Col Niuling' },
  '陵水河': { ja: '陵水川', ko: '링수이강', fr: 'Rivière Lingshui' },
};

export function localizeRoadName(rawZh: string, lang: Lang): string {
  const rec = ROAD_NAME_MAP[rawZh];
  if (lang === 'zh') return rawZh;
  if (!rec) return rawZh;
  if (lang === 'bi') return `${rawZh} · ${rec.en}`;
  if (lang === 'en') return rec.en;
  return rec[lang] || rec.en;
}

export function localizePeakName(rawZh: string, ele: string | undefined, lang: Lang): string {
  const rec = PEAK_NAME_MAP[rawZh];
  const suffix = ele ? ` ${ele}m` : '';
  if (lang === 'zh') return `▲ ${rawZh}${suffix}`;
  if (!rec) return `▲ ${rawZh}${suffix}`;
  if (lang === 'bi') return `▲ ${rawZh}${suffix}\n${rec.en}`;
  return `▲ ${rec[lang]}${suffix}`;
}

export function localizePlaceName(zh: string, en: string, lang: Lang): string {
  if (lang === 'zh') return zh;
  if (lang === 'bi') return `${zh}\n${en}`;
  if (lang === 'en') return en;
  const hit = PLACE_EXTRA_MAP[zh];
  return hit ? hit[lang] : en;
}
