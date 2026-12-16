import { useEffect, useRef } from 'react';
import { get } from './api';
import { useToast } from './toast';
import { Ticket, User } from './types';

const KEY = 'sound';
export const soundEnabled = (): boolean => localStorage.getItem(KEY) !== 'off';
export const setSoundEnabled = (on: boolean) => localStorage.setItem(KEY, on ? 'on' : 'off');

// Les navigateurs n'autorisent le son qu'après un premier toucher ou clic.
let audio: AudioContext | null = null;
function unlockAudio() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    // audio indisponible : on ignore
  }
}

function alertUser() {
  navigator.vibrate?.(200);
  if (!soundEnabled() || !audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.frequency.value = 880;
  gain.gain.value = 0.08;
  osc.start();
  osc.stop(audio.currentTime + 0.25);
}

/** Surveille les commandes depuis n'importe quel écran : nouveaux plats (cuisine), plats prêts (serveur). */
export function useOrderNotifications(user: User | null) {
  const notify = useToast();
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    document.addEventListener('pointerdown', unlockAudio);
    return () => document.removeEventListener('pointerdown', unlockAudio);
  }, []);

  useEffect(() => {
    if (!user) return;
    seen.current = null;
    let active = true;
    const cooks = user.role !== 'SERVEUR';
    const serves = user.role !== 'CUISINIER';

    const check = async () => {
      try {
        const tickets = await get<Ticket[]>('/kitchen/tickets');
        if (!active) return;
        const current = new Set<string>();
        const messages = new Set<string>();
        for (const t of tickets) {
          const mine = user.role === 'ADMIN' || t.serverName === user.fullName;
          for (const i of t.items) {
            const key = `${i.id}:${i.status}`;
            current.add(key);
            if (!seen.current || seen.current.has(key)) continue;
            if (cooks && i.status === 'PENDING') messages.add(`Nouvelle commande : ${t.tableLabel}`);
            if (serves && mine && i.status === 'READY') messages.add(`Prêt à servir : ${t.tableLabel}`);
          }
        }
        seen.current = current;
        if (messages.size > 0) {
          notify([...messages].join(' · '), 'info');
          alertUser();
        }
      } catch {
        // réseau indisponible : nouvel essai au prochain passage
      }
    };

    void check();
    const id = setInterval(() => void check(), 5000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [user, notify]);
}
