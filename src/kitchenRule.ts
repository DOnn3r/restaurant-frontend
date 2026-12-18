import type { Dish } from './types';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Miroir de KitchenRules.java : boissons, mine sao, soupes et snacks vont en cuisine, sauf nems, sambos et samoussas. */
export function goesToKitchen(d: Pick<Dish, 'name' | 'category'>): boolean {
  const name = plain(d.name);
  if (/\b(nems?|sambos?|samoussas?)\b/.test(name)) return false;
  return /\b(boissons?|mine ?sao|misao|soupes?|snacks?)\b/.test(`${plain(d.category)} ${name}`);
}
