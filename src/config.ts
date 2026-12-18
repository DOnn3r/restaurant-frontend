import type { Role } from './types';

/** Nom affiché par défaut (connexion, serveurs, cuisiniers). */
export const APP_NAME = "Ô'Délice";
/** Nom affiché pour l'administrateur. */
export const APP_NAME_ADMIN = "Ô'Délice gestion";

export const appNameFor = (role?: Role | null): string => (role === 'ADMIN' ? APP_NAME_ADMIN : APP_NAME);

// ---------------------------------------------------------------------------
// Devise : l'utilisateur choisit entre l'Ariary (Ar) et le Franc malgache (Fmg).
// Le serveur travaille TOUJOURS en Ariary ; le choix ne change que l'affichage et la saisie.
// 1 Ariary = 5 Fmg.
// ---------------------------------------------------------------------------
export type CurrencyChoice = 'MGA' | 'FMG';
export const FMG_PER_ARIARY = 5;

/** Devise « fixe » de l'établissement (VITE_CURRENCY). MGA / FMG : l'utilisateur peut basculer ; autre (EUR…) : fixe. */
export const BASE_CURRENCY: string = import.meta.env.VITE_CURRENCY || 'MGA';
export const CURRENCY_SWITCHABLE = BASE_CURRENCY === 'MGA' || BASE_CURRENCY === 'FMG';

const STORAGE_KEY = 'odelice.currency';
const listeners = new Set<() => void>();

function readChoice(): CurrencyChoice {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'MGA' || v === 'FMG') return v;
  } catch { /* stockage indisponible : on garde la valeur par défaut */ }
  return BASE_CURRENCY === 'FMG' ? 'FMG' : 'MGA';
}

let current: CurrencyChoice = readChoice();

export const getCurrency = (): CurrencyChoice => current;
export function setCurrency(c: CurrencyChoice): void {
  if (c === current) return;
  current = c;
  try { localStorage.setItem(STORAGE_KEY, c); } catch { /* ignoré */ }
  listeners.forEach((l) => l());
}
export const subscribeCurrency = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

/** Ariary (valeur du serveur) -> nombre affiché dans la devise choisie. */
export const toDisplay = (ariary: number): number => (CURRENCY_SWITCHABLE && current === 'FMG' ? ariary * FMG_PER_ARIARY : ariary);
/** Nombre saisi dans la devise choisie -> Ariary (ce que le serveur attend). */
export const fromDisplay = (shown: number): number => (CURRENCY_SWITCHABLE && current === 'FMG' ? shown / FMG_PER_ARIARY : shown);
/** Texte à mettre dans un champ de saisie à partir d'un montant en Ariary. */
export const toInput = (ariary: number): string => String(Math.round(toDisplay(ariary) * 100) / 100);
/** Symbole affiché : « Ar » ou « Fmg ». */
export const currencyLabel = (): string => (CURRENCY_SWITCHABLE ? (current === 'FMG' ? 'Fmg' : 'Ar') : BASE_CURRENCY);

const formatter = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: CURRENCY_SWITCHABLE ? 'MGA' : BASE_CURRENCY });
const plain = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });

/** Montant (en Ariary, comme renvoyé par le serveur) écrit dans la devise choisie : « 3 500 Ar » ou « 17 500 Fmg ». */
export const money = (n: number): string =>
  CURRENCY_SWITCHABLE ? `${plain.format(Math.round(toDisplay(n)))} ${currencyLabel()}` : formatter.format(n);
export const moneyCompact = (n: number): string => compact.format(toDisplay(n));

/** Minutes écoulées depuis un instant ISO. */
export const minutesSince = (iso: string, now: number = Date.now()): number => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
/** « 38 min », « 1 h 05 » */
export const durationLabel = (min: number): string => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`);
/** « Jeu 17 déc. » */
export const dayLabel = (ymdStr: string): string => {
  const [y, m, d] = ymdStr.split('-').map(Number);
  const txt = new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  return txt.charAt(0).toUpperCase() + txt.slice(1);
};

export const dateTime = (iso: string): string =>
  new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export const shortDate = (ymd: string): string => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
};

/** yyyy-mm-dd en heure locale (et non UTC). */
export const ymd = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;