import { useMemo, useState } from 'react';
import { Box, Button, Card, Chip, IconButton, Typography } from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import LocalFireDepartmentIcon from '@mui/icons-material/LocalFireDepartment';
import SendIcon from '@mui/icons-material/Send';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ScheduleIcon from '@mui/icons-material/Schedule';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutline';
import { errMsg, get, http } from '../api';
import { durationLabel, minutesSince } from '../config';
import { useFetch, useNow } from '../hooks';
import { printKitchenTicket } from '../print';
import { setSoundEnabled, soundEnabled } from '../notifications';
import { enablePush, pushSupported } from '../push';
import { useToast } from '../toast';
import { colors } from '../theme';
import EmptyState from '../components/EmptyState';
import { ErrorBanner, Loading } from '../components/Loading';
import PageHeader from '../components/PageHeader';
import { ItemStatus, OrderItem, Ticket } from '../types';

/** Des plats créés à moins de 2 s d'écart sur une même commande font partie du même envoi. */
const SAME_SEND_MS = 2000;
/** Au-delà, un bon est « en retard » (badge cassis). */
const LATE_MINUTES = 15;

interface Batch extends Ticket { key: string; sentAt: number; addition: boolean }
interface KitchenSummary { sentToday: number }

const inKitchen = (i: OrderItem) => i.status === 'PENDING' || i.status === 'PREPARING';

function toBatches(tickets: Ticket[]): Batch[] {
  return tickets.flatMap((t) => {
    const batches: Batch[] = [];
    // Seuls les plats à préparer restent à l'écran : un plat envoyé à la salle disparaît.
    const sorted = t.items.filter(inKitchen).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id);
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

export default function Kitchen() {
  const { data, error, loading, reload } = useFetch(() => get<Ticket[]>('/kitchen/tickets'), [], 5000);
  const summary = useFetch(() => get<KitchenSummary>('/kitchen/summary'), [], 10000);
  const [sound, setSound] = useState(soundEnabled);
  const [busy, setBusy] = useState<Set<number>>(new Set());
  const notify = useToast();
  const now = useNow();
  const tickets = useMemo(() => toBatches(data ?? []).sort((a, b) => a.sentAt - b.sentAt), [data]);

  const lines = tickets.flatMap((t) => t.items);
  const toLaunch = lines.filter((i) => i.status === 'PENDING').length;
  const preparing = lines.filter((i) => i.status === 'PREPARING').length;

  // Total par plat à préparer, les plus demandés d'abord.
  const totals = useMemo(() => {
    const sum = new Map<string, number>();
    tickets.forEach((t) => t.items.forEach((i) => sum.set(i.dishName, (sum.get(i.dishName) ?? 0) + i.quantity)));
    return [...sum].sort((a, b) => b[1] - a[1]);
  }, [tickets]);

  const activate = () => enablePush()
    .then(() => notify('Notifications activées sur cet appareil', 'info'))
    .catch(() => notify('Activation impossible. Vérifiez les autorisations du navigateur.', 'info'));

  /** Change l'état de plusieurs plats d'un coup ; renvoie ceux qui ont réussi. */
  const setStatus = async (items: OrderItem[], status: ItemStatus): Promise<OrderItem[]> => {
    setBusy((b) => new Set([...b, ...items.map((i) => i.id)]));
    const done: OrderItem[] = [];
    try {
      await Promise.all(items.map(async (i) => {
        await http.patch(`/kitchen/items/${i.id}/status`, { status });
        done.push(i);
      }));
    } catch (e) {
      notify(errMsg(e), 'error');
    } finally {
      setBusy((b) => { const n = new Set(b); items.forEach((i) => n.delete(i.id)); return n; });
      await Promise.all([reload(), summary.reload()]);
    }
    return done;
  };

  const launch = async (t: Batch, items: OrderItem[]) => {
    const done = await setStatus(items, 'PREPARING');
    if (done.length > 0) {
      notify(`${done.length > 1 ? `${done.length} plats lancés` : `${done[0].dishName} lancé`} (${t.tableLabel})`, 'info',
        { label: 'Annuler', onClick: () => { void setStatus(done, 'PENDING'); } });
    }
  };

  const send = async (t: Batch, items: OrderItem[]) => {
    const done = await setStatus(items, 'READY');
    if (done.length > 0) {
      const what = done.length > 1 ? `${done.length} plats envoyés` : `${done[0].dishName} × ${done[0].quantity} envoyé`;
      notify(`${what} à la salle (${t.tableLabel})`, 'success',
        { label: 'Annuler', onClick: () => { void setStatus(done, 'PREPARING'); } });
    }
  };

  return (
    <>
      <PageHeader
        title="Cuisine"
        subtitle="Seuls les plats à préparer restent à l'écran. Un plat envoyé disparaît."
        actions={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {pushSupported && <Button variant="outlined" onClick={activate} sx={{ minHeight: 52 }}>Activer les notifications</Button>}
            <IconButton onClick={() => { setSoundEnabled(!sound); setSound(!sound); }} aria-pressed={sound}
                        aria-label={sound ? 'Désactiver le son' : 'Activer le son'} sx={{ width: 52, height: 52, border: `1px solid ${colors.line}`, bgcolor: '#fff' }}>
              {sound ? <VolumeUpIcon /> : <VolumeOffIcon />}
            </IconButton>
          </Box>
        }
      />
      <ErrorBanner message={error} />

      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(3, 1fr)', mb: 2 }} aria-label="Résumé de la cuisine">
        {[
          { n: toLaunch, label: 'À lancer', soft: false },
          { n: preparing, label: 'En préparation', soft: true },
          { n: summary.data?.sentToday ?? 0, label: "Envoyés aujourd'hui", soft: false },
        ].map((k) => (
          <Card key={k.label} sx={{ p: 1.5, bgcolor: k.soft ? colors.greenSoft : '#fff' }}>
            <Typography sx={{ fontSize: '1.7rem', fontWeight: 800, lineHeight: 1.1 }}>{k.n}</Typography>
            <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }}>{k.label}</Typography>
          </Card>
        ))}
      </Box>

      {loading && !data ? <Loading /> : tickets.length === 0 ? (
        <EmptyState title="Aucune commande en cours" text="Les nouvelles commandes apparaissent ici automatiquement." />
      ) : (
        <>
          <Box aria-label="Total à préparer" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
            {totals.map(([name, q]) => <Chip key={name} label={`${q} × ${name}`} sx={{ fontWeight: 700, fontSize: '1rem' }} />)}
          </Box>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))', alignItems: 'start' }}>
            {tickets.map((t, index) => {
              const minutes = minutesSince(new Date(t.sentAt).toISOString(), now);
              const late = minutes >= LATE_MINUTES;
              const pending = t.items.filter((i) => i.status === 'PENDING');
              const cooking = t.items.filter((i) => i.status === 'PREPARING');
              return (
                <Card key={t.key} sx={{ overflow: 'hidden', borderTop: `6px solid ${late ? colors.cassis : colors.green}` }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1.5 }}>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography variant="h5" component="h2">
                        <Box component="span" sx={{ color: colors.muted, mr: 0.75 }}>{index + 1}.</Box>{t.tableLabel}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" component="div" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                        {new Date(t.sentAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · {t.serverName}
                        {t.addition && <Chip size="small" label="Ajout" sx={{ bgcolor: colors.cassisSoft, color: colors.cassis, height: 22 }} />}
                      </Typography>
                    </Box>
                    <Chip
                      icon={late ? <WarningAmberIcon /> : <ScheduleIcon />}
                      label={late ? `En retard · ${durationLabel(minutes)}` : durationLabel(minutes)}
                      sx={late ? { bgcolor: colors.cassis, color: '#fff', '& .MuiChip-icon': { color: '#fff' } }
                               : { bgcolor: colors.greenSoft, color: colors.greenDark, '& .MuiChip-icon': { color: 'inherit' } }}
                    />
                    <IconButton onClick={() => printKitchenTicket(t)} aria-label={`Imprimer le bon de ${t.tableLabel}`} sx={{ width: 48, height: 48 }}>
                      <PrintIcon />
                    </IconButton>
                  </Box>

                  {t.items.map((i) => (
                    <Box key={i.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 1.5, py: 1.25, borderTop: `1px solid ${colors.line}` }}>
                      <Box aria-label={`Quantité ${i.quantity}`} sx={{ minWidth: 40, height: 40, borderRadius: 1.5, bgcolor: colors.black, color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '1.2rem' }}>
                        {i.quantity}
                      </Box>
                      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Typography sx={{ fontSize: '1.1rem', fontWeight: 800 }}>{i.dishName}</Typography>
                        {i.status === 'PREPARING' && <Typography variant="body2" sx={{ color: colors.greenDark, fontWeight: 700 }}>En préparation</Typography>}
                        {i.note && (
                          <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, mt: 0.5, px: 1, py: 0.25, borderRadius: 1, bgcolor: colors.cassisSoft, color: colors.cassis, fontWeight: 700 }}>
                            <ChatBubbleOutlineIcon sx={{ fontSize: 16 }} /> {i.note}
                          </Box>
                        )}
                      </Box>
                      {i.status === 'PENDING' ? (
                        <Button variant="outlined" startIcon={<LocalFireDepartmentIcon />} disabled={busy.has(i.id)}
                                onClick={() => launch(t, [i])} sx={{ minHeight: 52, minWidth: 124, fontWeight: 800 }}>
                          Lancer
                        </Button>
                      ) : (
                        <Button variant="contained" startIcon={<SendIcon />} disabled={busy.has(i.id)}
                                onClick={() => send(t, [i])} sx={{ minHeight: 52, minWidth: 124, fontWeight: 800 }}>
                          Envoyé
                        </Button>
                      )}
                    </Box>
                  ))}

                  {(pending.length > 1 || cooking.length > 1) && (
                    <Box sx={{ display: 'grid', gap: 1, p: 1.5, bgcolor: colors.bg, borderTop: `1px solid ${colors.line}` }}>
                      {pending.length > 1 && (
                        <Button variant="outlined" startIcon={<LocalFireDepartmentIcon />} onClick={() => launch(t, pending)} sx={{ minHeight: 52, fontWeight: 800 }}>
                          Tout lancer ({pending.length})
                        </Button>
                      )}
                      {cooking.length > 1 && (
                        <Button variant="contained" startIcon={<SendIcon />} onClick={() => send(t, cooking)} sx={{ minHeight: 52, fontWeight: 800 }}>
                          Tout envoyer ({cooking.length})
                        </Button>
                      )}
                    </Box>
                  )}
                </Card>
              );
            })}
          </Box>
        </>
      )}
    </>
  );
}
