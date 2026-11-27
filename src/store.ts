import type { Analysis, DayNum, ParseResult, Settings } from './types';
import { loadSettings } from './settings';
import { todayLocal } from './engine/dates';

export type LeftTab = 'clients' | 'invoices' | 'forecast';
export type Popover = null | 'settings' | 'import' | 'menu';
export type Drawer = null | { mode: 'client'; key: string } | { mode: 'invoice'; id: string; from?: string };
export type SceneMode = 'idle' | 'loading' | '3d' | 'lite';

export interface AppState {
  view: 'landing' | 'dashboard';
  settings: Settings;
  csvText: string | null;
  parse: ParseResult | null;
  analysis: Analysis | null;
  today: DayNum;
  isSample: boolean;
  landingError: ParseResult | null;
  reading: boolean;
  leftTab: LeftTab;
  drawer: Drawer;
  drawerSeq: number;
  highlight: string | null;
  forecastOpen: boolean;
  needsNudge: boolean;
  popover: Popover;
  sceneMode: SceneMode;
}

type Sub = (s: AppState, prev: AppState) => void;

function createStore(initial: AppState) {
  let state = initial;
  const subs = new Set<Sub>();
  return {
    get: () => state,
    set(partial: Partial<AppState>) {
      const prev = state;
      state = { ...state, ...partial };
      subs.forEach((f) => f(state, prev));
    },
    subscribe(f: Sub) {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
  };
}

export const store = createStore({
  view: 'landing',
  settings: loadSettings(),
  csvText: null,
  parse: null,
  analysis: null,
  today: todayLocal(),
  isSample: false,
  landingError: null,
  reading: false,
  leftTab: 'clients',
  drawer: null,
  drawerSeq: 0,
  highlight: null,
  forecastOpen: false,
  needsNudge: true,
  popover: null,
  sceneMode: 'idle',
});

export type Store = typeof store;
