import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Card, Chip, IconButton, Typography } from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import LocalFireDepartmentIcon from '@mui/icons-material/LocalFireDepartment';
import SendIcon from '@mui/icons-material/Send';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import { errMsg, get, http } from '../api';
import { useFetch } from '../hooks';
import { printKitchenTicket } from '../print';
import { setSoundEnabled, soundEnabled } from '../notifications';
import { useToast } from '../toast';
import { colors } from '../theme';
import EmptyState from '../components/EmptyState';
import { ErrorBanner, Loading } from '../components/Loading';
import NotificationSwitch from '../components/NotificationSwitch';
import PageHeader from '../components/PageHeader';
import { NAV_SPACE } from '../components/MobileNav';
import { ItemStatus, OrderItem, Ticket } from '../types';

/** Des plats créés à moins de 2 s d'écart sur une même commande font partie du même envoi. */
const SAME_SEND_MS = 2000;
const WARN_MINUTES = 10;
const LATE_MINUTES = 15;
const UNDO_MS = 8000;
const TOUCH = 52; // mains occupées : gros boutons

interface Batch extends Ticket { key: string; sentAt: number; addition: boolean }
interface Undo { text: string; previous: Map<number, ItemStatus> }

function toBatches(tickets: Ticket[]): Batch[] {
  return tickets.flatMap((t) => {
    const batches: Batch[] = [];
    const sorted = [...t.items].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
    for (const item of sorted) {
      const at = new Date(item.createdAt).getTime();
      const last = batches[batches.length - 1];
      if (last && at - last.sentAt <= SAME_SEND_MS) last.items.push(item);
      else {
        // Un ajout : envoyé après l'ouverture de la commande (même si les premiers plats sont déjà servis).
        const addition = at - new Date(t.createdAt).getTime() > SAME_SEND_MS;
        batches.push({ ...t, items: [item], key: `${t.orderId}-${item.id}`, sentAt: at, addition });
      }
    }
    return batches;
  });
}

function Counter({ label, value, color, bg }: { label: string; value: number; color: string; bg: string }) {
  return (
    <Card sx={{ flex: '1 1 0', minWidth: 0, px: { xs: 1.5, sm: 2 }, py: 1.25, bgcolor: bg, boxShadow: 'none' }}>
      <Typography component="p" sx={{ fontSize: { xs: '1.6rem', sm: '2rem' }, fontWeight: 800, lineHeight: 1.1, color }}>{value}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 700, color }}>{label}</Typography>
    </Card>
  );
}

export default function Kitchen() {
  const notify = useToast();
  const { data, error, loading, reload } = useFetch(() => get<Ticket[]>('/kitchen/tickets'), [], 5000);
  const [sound, setSound] = useState(soundEnabled);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState<Set<number>>(new Set()); // évite les doubles touchers
  const [undo, setUndo] = useState<Undo | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => { clearInterval(id); clearTimeout(undoTimer.current); };
  }, []);

  const setStatus = useCallback(async (ids: number[], status: ItemStatus) => {
    setBusy((s) => new Set([...s, ...ids]));
    try {
      await Promise.all(ids.map((id) => http.patch(`/kitchen/items/${id}/status`, { status })));
      return true;
    } catch (e) {
      notify(errMsg(e), 'error');
      return false;
    } finally {
      await reload();
      setBusy((s) => { const n = new Set(s); ids.forEach((id) => n.delete(id)); return n; });
    }
  }, [notify, reload]);

  /** « Envoyé » : le plat part en salle et disparaît de l'écran. « Annuler » le remet pendant 8 secondes. */
  const send = async (items: OrderItem[], tableLabel: string) => {
    const previous = new Map(items.map((i) => [i.id, i.status] as const));
    if (!(await setStatus(items.map((i) => i.id), 'READY'))) return;
    clearTimeout(undoTimer.current);
    const text = items.length === 1 ? `${items[0].quantity} × ${items[0].dishName} envoyé (${tableLabel})` : `${items.length} plats envoyés (${tableLabel})`;
    setUndo({ text, previous });
    undoTimer.current = setTimeout(() => setUndo(null), UNDO_MS);
  };

  const cancelUndo = async () => {
    if (!undo) return;
    clearTimeout(undoTimer.current);
    const groups = new Map<ItemStatus, number[]>();
    undo.previous.forEach((st, id) => groups.set(st, [...(groups.get(st) ?? []), id]));
    setUndo(null);
    for (const [st, ids] of groups) await setStatus(ids, st);
  };

  const all = useMemo(() => data ?? [], [data]);
  // Les plats déjà envoyés (READY) ne s'affichent plus : seuls ceux à faire restent.
  const batches = useMemo(() => {
    const open = all.map((t) => ({ ...t, items: t.items.filter((i) => i.toKitchen && (i.status === 'PENDING' || i.status === 'PREPARING')) })).filter((t) => t.items.length > 0);
    return toBatches(open).sort((a, b) => a.sentAt - b.sentAt);
  }, [all]);

  const count = (s: ItemStatus) => all.reduce((n, t) => n + t.items.filter((i) => i.status === s).length, 0);
  // Total par plat, les plus demandés d'abord.
  const totals = useMemo(() => {
    const sum = new Map<string, number>();
    batches.forEach((t) => t.items.forEach((i) => sum.set(i.dishName, (sum.get(i.dishName) ?? 0) + i.quantity)));
    return [...sum].sort((a, b) => b[1] - a[1]);
  }, [batches]);

  return (
    <>
      <PageHeader
        title="Cuisine"
        subtitle={data ? `${batches.length} bon${batches.length > 1 ? 's' : ''} en cours. Un plat envoyé disparaît de l'écran.` : undefined}
        actions={
          <>
            <NotificationSwitch />
            <IconButton onClick={() => { setSoundEnabled(!sound); setSound(!sound); }} aria-pressed={sound}
                        aria-label={sound ? 'Désactiver le son' : 'Activer le son'} sx={{ width: 48, height: 48, border: `1px solid ${colors.line}`, bgcolor: '#fff' }}>
              {sound ? <VolumeUpIcon /> : <VolumeOffIcon />}
            </IconButton>
          </>
        }
      />
      <ErrorBanner message={error} />

      {data && (
        <Box sx={{ display: 'flex', gap: 1.5, mb: 2.5 }} role="status" aria-label="Résumé des plats">
          <Counter label="À faire" value={count('PENDING')} color={colors.black} bg="#fff" />
          <Counter label="Commencés" value={count('PREPARING')} color={colors.greenDark} bg={colors.greenSoft} />
          <Counter label="Envoyés, à servir" value={count('READY')} color={colors.cassis} bg={colors.cassisSoft} />
        </Box>
      )}

      {loading && !data ? <Loading /> : batches.length === 0 ? (
        <EmptyState title="Rien à préparer" text="Les nouvelles commandes apparaissent ici automatiquement, avec un bip et une notification." />
      ) : (
        <>
          {totals.length > 1 && (
            <Box aria-label="Total à préparer" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
              {totals.map(([name, q]) => <Chip key={name} label={`${q} × ${name}`} sx={{ fontWeight: 700, bgcolor: '#fff', border: `1px solid ${colors.line}` }} />)}
            </Box>
          )}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))', alignItems: 'start' }}>
            {batches.map((t, index) => {
              const minutes = Math.max(0, Math.floor((now - t.sentAt) / 60000));
              const late = minutes >= LATE_MINUTES;
              const warn = !late && minutes >= WARN_MINUTES;
              const time = new Date(t.sentAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
              const border = late ? colors.cassis : warn ? colors.amber : colors.green;
              const items = [...t.items].sort((a, b) => a.id - b.id);
              return (
                <Card key={t.key} component="article" aria-label={`${t.tableLabel}, ${minutes} minutes${late ? ', en retard' : ''}`}
                      sx={{ p: 0, overflow: 'hidden', borderTop: `6px solid ${border}` }}>
                  <Box sx={{ p: 2, pb: 1.25, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="h5" component="h2" sx={{ lineHeight: 1.15 }}>
                        <Box component="span" sx={{ color: colors.muted, mr: 0.75 }}>{index + 1}.</Box>{t.tableLabel}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                        {time} · {t.serverName}
                        {t.addition && <Chip size="small" label="Ajout" sx={{ ml: 1, height: 22, bgcolor: colors.cassisSoft, color: colors.cassisDeep }} />}
                      </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                      <IconButton onClick={() => printKitchenTicket(t)} aria-label={`Imprimer le bon de ${t.tableLabel}`}><PrintIcon /></IconButton>
                      <Chip icon={late ? <WarningAmberIcon /> : <AccessTimeIcon />} label={late ? `En retard · ${minutes} min` : `${minutes} min`}
                            sx={{
                              '& .MuiChip-icon': { color: 'inherit' },
                              ...(late ? { bgcolor: colors.cassis, color: '#fff' } : warn ? { bgcolor: colors.amberSoft, color: colors.amberText } : { bgcolor: colors.greenSoft, color: colors.greenDark }),
                            }} />
                    </Box>
                  </Box>

                  <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                    {items.map((i) => (
                      <Box component="li" key={i.id} sx={{ px: 2, py: 1.5, borderTop: `1px solid ${colors.line}` }}>
                        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
                          <Box aria-hidden sx={{ flexShrink: 0, minWidth: 44, height: 44, px: 0.5, borderRadius: 1.5, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '1.35rem', bgcolor: colors.black, color: '#fff' }}>
                            {i.quantity}
                          </Box>
                          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                            <Typography sx={{ fontWeight: 800, fontSize: '1.15rem', lineHeight: 1.25 }}>
                              <Box component="span" sx={{ position: 'absolute', left: -9999 }}>{i.quantity} ×</Box>{i.dishName}
                            </Typography>
                            {i.status === 'PREPARING' && <Typography variant="body2" sx={{ fontWeight: 700, color: colors.greenDark }}>En préparation</Typography>}
                            {i.note && (
                              <Box sx={{ mt: 0.5, display: 'flex', gap: 0.75, alignItems: 'flex-start', p: 0.75, borderRadius: 1, bgcolor: colors.cassisSoft, color: colors.cassisDeep }}>
                                <ChatBubbleOutlineIcon sx={{ fontSize: 18, mt: '2px' }} aria-hidden />
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>{i.note}</Typography>
                              </Box>
                            )}
                          </Box>
                        </Box>
                        <Box sx={{ mt: 1.25, display: 'grid', gridTemplateColumns: i.status === 'PENDING' ? '1fr 1.2fr' : '1fr', gap: 1 }}>
                          {i.status === 'PENDING' && (
                            <Button variant="outlined" startIcon={<LocalFireDepartmentIcon />} disabled={busy.has(i.id)}
                                    onClick={() => setStatus([i.id], 'PREPARING')} aria-label={`Commencer ${i.dishName}`}
                                    sx={{ minHeight: TOUCH, borderWidth: 2, '&:hover': { borderWidth: 2 } }}>
                              Commencer
                            </Button>
                          )}
                          <Button variant="contained" startIcon={<SendIcon />} disabled={busy.has(i.id)}
                                  onClick={() => void send([i], t.tableLabel)} aria-label={`Envoyer ${i.dishName} à la salle`}
                                  sx={{ minHeight: TOUCH, fontSize: '1rem' }}>
                            Envoyé
                          </Button>
                        </Box>
                      </Box>
                    ))}
                  </Box>

                  {items.length > 1 && (
                    <Box sx={{ p: 2, pt: 1.5, borderTop: `1px solid ${colors.line}`, bgcolor: colors.bg }}>
                      <Button variant="contained" fullWidth startIcon={<SendIcon />} disabled={items.some((i) => busy.has(i.id))}
                              onClick={() => void send(items, t.tableLabel)} sx={{ minHeight: TOUCH }}>
                        Tout envoyer ({items.length})
                      </Button>
                    </Box>
                  )}
                </Card>
              );
            })}
          </Box>
        </>
      )}

      {undo && (
        <Box role="status" sx={{
          position: 'fixed', zIndex: (t) => t.zIndex.snackbar, left: '50%', transform: 'translateX(-50%)',
          bottom: { xs: `calc(${NAV_SPACE} + 8px)`, md: 24 }, width: 'min(92vw, 520px)',
          display: 'flex', alignItems: 'center', gap: 1, p: 0.75, pl: 2, borderRadius: 3,
          bgcolor: colors.black, color: '#fff', boxShadow: '0 8px 24px rgba(0,0,0,.3)',
        }}>
          <Typography sx={{ flexGrow: 1, fontWeight: 700, fontSize: '0.95rem' }}>{undo.text}</Typography>
          <Button onClick={() => void cancelUndo()} sx={{ color: '#fff', border: '1px solid rgba(255,255,255,.5)', minHeight: 44 }}>Annuler</Button>
        </Box>
      )}
    </>
  );
}
