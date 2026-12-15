export type Lang = 'zh' | 'bi' | 'en' | 'ja' | 'ko' | 'fr';
export type BasemapMode = 'chart' | 'sat' | 'topo';
export type TransportMode = 'taxi' | 'car' | 'bus' | 'ebike';
export type PresetName = 'classic' | 'lighthouse' | 'windy' | 'custom';
export type BudgetTier = 'lean' | 'comfort';
export type Confidence = 'verified' | 'likely' | 'estimate' | 'unconfirmed';

export interface CoordPair {
  lat: number;
  lng: number;
}

export interface StopCoord {
  precision?: string;
  wgs84: CoordPair;
  gcj02?: CoordPair;
  confidence?: Confidence;
  basis_user_zh?: string;
  basis_user_en?: string;
}

export interface HoursSpec {
  display_zh?: string;
  display_en?: string;
  intervals: [number, number][];
  closed_weekdays?: number[];
  last_entry?: number | null;
  confidence?: Confidence;
  basis_user_zh?: string;
  basis_user_en?: string;
  sub?: { intervals: [number, number][]; display_zh?: string; display_en?: string } | null;
  _wkKey?: string;
  _mergedSpans?: [number, number][];
}

export interface CostItem {
  category?: 'transport' | 'food' | 'tickets' | 'lodging';
  label_zh: string;
  label_en: string;
  min: number;
  max: number;
  confidence?: Confidence;
  optional?: boolean;
  water?: boolean;
  basis_user_zh?: string;
  basis_user_en?: string;
}

export interface SourceRef {
  title: string;
  url: string;
  accessed?: string;
}

export interface Stop {
  id: string;
  no?: string;
  kind: 'origin' | 'stop' | 'gate' | 'end';
  name_zh: string;
  name_en: string;
  card_title_zh: string;
  card_title_en: string;
  address_zh?: string;
  address_en?: string;
  coord: StopCoord;
  hours?: HoursSpec;
  arrive: number;
  depart: number;
  visitStart?: number;
  minStay?: number;
  link?: string;
  view_sunset?: boolean;
  one_liner_zh?: string;
  one_liner_en?: string;
  guide_zh?: string;
  guide_en?: string;
  roommate_en?: string;
  costs?: CostItem[];
  themes?: string[];
  sources?: SourceRef[];
  branch?: { role: 'main' | 'alternate' };
  checked_at?: string;
  poi_confidence?: Confidence;
}

export interface LegCost {
  min: number;
  max: number;
  confidence?: Confidence;
  basis_user_zh?: string;
  basis_user_en?: string;
}

export interface Leg {
  id: string;
  from: string;
  to: string;
  mode: 'taxi' | 'car' | 'bus' | 'ebike' | 'walk' | 'ferry' | 'cable';
  mode_zh: string;
  mode_en: string;
  depart: number;
  arrive: number;
  planned_min: number;
  coords: [number, number][];
  streets?: string[];
  routed?: boolean;
  cost: LegCost;
  note_zh?: string;
  note_en?: string;
  branch?: { role: 'main' | 'alternate' };
  _ebikeFallback?: boolean;
}

export interface Night {
  id: string;
  name_zh: string;
  name_en: string;
  start: number;
  end: number;
  coord: StopCoord;
  cost: LegCost;
  tier_zh?: string;
  tier_en?: string;
  note_zh?: string;
  note_en?: string;
  sources?: SourceRef[];
}

export interface VerifyItem {
  id: string;
  impact: 'high' | 'medium' | 'low';
  refs: string[];
  leg?: string;
  status?: 'verified' | 'likely' | 'check';
  checked_at?: string;
  item_zh: string;
  item_en: string;
  our_estimate_zh?: string;
  our_estimate_en?: string;
  how_zh?: string;
  how_en?: string;
  when_zh?: string;
  when_en?: string;
  channel_zh?: string;
  channel_en?: string;
  source_url?: string;
  source_title?: string;
}

export interface SunDay {
  date: string;
  sunrise: string;
  sunset: string;
}

export interface RouteMeta {
  title_zh: string;
  title_en: string;
  subtitle_zh?: string;
  subtitle_en?: string;
  reference_weekend: { fri: string; sat: string; sun: string; note_zh?: string; note_en?: string };
  start: number;
  end: number;
  weekday_by_day: [number, number, number];
  day_labels: [string, string, string];
  checked_at: string;
  sun: { sunrise: string; sunset: string; lat?: number; lng?: number; days?: SunDay[] };
  verify: {
    firm: number;
    open: number;
    total: number;
    line_zh: string;
    line_en: string;
    definition_zh: string;
    definition_en: string;
  };
  tiers: {
    formula_zh: string;
    formula_en: string;
    party_zh: string;
    party_en: string;
    student_note_zh: string;
    student_note_en: string;
  };
}

export interface CostSummaryCategory {
  label_zh: string;
  label_en: string;
  min: number;
  max: number;
  items: { ref: string; label_zh: string; label_en: string; min: number; max: number; confidence?: Confidence; optional?: boolean }[];
}

export interface RouteData {
  meta: RouteMeta;
  stops: Stop[];
  legs: Leg[];
  alt_stops: Stop[];
  alt_legs: Leg[];
  nights: Night[];
  cost_summary: {
    categories: Record<'transport' | 'food' | 'tickets' | 'lodging', CostSummaryCategory>;
    total: { min: number; max: number };
    unit: string;
  };
  verify_checklist: VerifyItem[];
}

export interface Poi {
  location_precision?: 'exact' | 'street' | 'area' | 'approx';
  id: string;
  name_zh: string;
  name_en: string;
  category: string;
  address_zh: string;
  wgs84: CoordPair;
  opening_hours: string | null;
  visit_minutes: { min: number; max: number };
  cost_cny_pp: { min: number; max: number; note: string };
  best_time: string;
  one_liner_zh: string;
  one_liner_en: string;
  intl_student_tip: string;
  sources: SourceRef[];
  confidence: Confidence;
}

export type ChainItem =
  | { type: 'stop'; x: Stop; a: number; b: number }
  | { type: 'gate'; x: Stop; a: number; b: number }
  | { type: 'leg'; x: Leg; a: number; b: number }
  | { type: 'night'; x: Night; a: number; b: number };

export interface BudgetBreakdown {
  total: number;
  by_cat: Record<'transport' | 'food' | 'tickets' | 'lodging', number>;
}

export interface BudgetResult {
  lean: BudgetBreakdown;
  comfort: BudgetBreakdown;
}

export interface TripSettings {
  depDate: string;
  depTime: string;
  transport: TransportMode;
  party: number;
  legTransports?: Record<string, TransportMode>;
}

export interface PlanSuccess {
  ok: true;
  error?: undefined;
  out: ChainItem[];
  days: [string[], string[], string[]];
  travel: number;
  score: number;
  branch: 'main' | 'alt';
  omitted?: string[];
}

export interface PlanError {
  ok: false;
  error: string;
  d?: number;
  id?: string;
}

export type PlanResult = PlanSuccess | PlanError;

export interface PackedGeo {
  enc: 1;
  bbox: [number, number, number, number];
  land: { k: string; n: string | null; r: string[] }[];
  water: { k: string; n: string | null; r: string[] }[];
  roads: { k: string; c: string }[];
  rail: { k: string; c: string }[];
  detail: {
    beaches: string[];
    greens: string[];
    urban: string[];
    aqua: string[];
    buildings: string[];
    rivers: { k: string; c: string }[];
    piers: { cl: number; c: string }[];
    streets: { k: string; n?: string; c: string }[];
    roadNames: { k: string; n: string; c: string }[];
    peaks: { n: string; ele?: string; c: [number, number] }[];
  };
}

export interface UnpackedGeo {
  bbox: [number, number, number, number];
  land: { k: string; n: string | null; r: [number, number][][] }[];
  water: { k: string; n: string | null; r: [number, number][][] }[];
  roads: { k: string; c: [number, number][] }[];
  rail: { k: string; c: [number, number][] }[];
  detail: {
    beaches: [number, number][][];
    greens: [number, number][][];
    urban: [number, number][][];
    aqua: [number, number][][];
    buildings: [number, number][][];
    rivers: { k: string; c: [number, number][] }[];
    piers: { cl: number; c: [number, number][] }[];
    streets: { k: string; n?: string; c: [number, number][] }[];
    roadNames: { k: string; n: string; c: [number, number][] }[];
    peaks: { n: string; ele?: string; c: [number, number] }[];
  };
}

export interface PhotoItem {
  id: string;
  u: string;
  w: number;
  h: number;
  st: string;
  au: string;
  lic: string;
  lu: string;
  src: string;
  yr: string;
  line: string;
  sa: boolean;
  nasa: boolean;
  cz: string;
  ce: string;
  fz: string;
  fe: string;
}

export interface PhotoSet {
  total: number;
  stops: Record<string, string[]>;
  items: Record<string, PhotoItem>;
}
