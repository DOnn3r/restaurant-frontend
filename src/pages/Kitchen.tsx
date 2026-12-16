import { useEffect, useMemo, useState } from 'react';
import { Box, Button, Card, Chip, IconButton, Typography } from '@mui/material';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import PrintIcon from '@mui/icons-material/Print';
import { errMsg, get, http } from '../api';
import { printKitchenTicket } from '../print';
import EmptyState from '../components/EmptyState';
import { ErrorBanner, Loading } from '../components/Loading';
import PageHeader from '../components/PageHeader';
import StatusChip from '../components/StatusChip';
import { useFetch } from '../hooks';
import { useToast } from '../toast';
import { setSoundEnabled, soundEnabled } from '../notifications';
import { colors } from '../theme';
import { ItemStatus, Ticket } from '../types';

const LATE_MINUTES = 15;
/** Des plats créés à moins de 2 s d'écart sur une même commande font partie du même envoi. */
const SAME_SEND_MS = 2000;

interface Batch extends Ticket { key: string; sentAt: number; addition: boolean }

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

export default function Kitchen() {
  const notify = useToast();
  const { data, error, loading, reload } = useFetch(() => get<Ticket[]>('/kitchen/tickets'), [], 5000);
  const [now, setNow] = useState(Date.now());
  const [sound, setSound] = useState(soundEnabled);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const setStatus = async (ids: number[], status: ItemStatus) => {
    try {
      await Promise.all(ids.map((id) => http.patch(`/kitchen/items/${id}/status`, { status })));
      await reload();
    } catch (e) {
      notify(errMsg(e), 'error');
      await reload();
    }
  };

  // Premier envoyé, premier préparé ; les envois terminés passent à la fin.
  const tickets = useMemo(() => {
    const active = (t: Batch) => t.items.some((i) => i.status !== 'READY');
    return toBatches(data ?? []).sort((a, b) => Number(active(b)) - Number(active(a)) || a.sentAt - b.sentAt);
  }, [data]);

  const inProgress = tickets.filter((t) => t.items.some((i) => i.status !== 'READY')).length;

  return (
    <>
      <PageHeader
        title="Cuisine"
        subtitle={data ? `${inProgress} bon${inProgress > 1 ? 's' : ''} en cours` : undefined}
        actions={
          <IconButton onClick={() => { setSoundEnabled(!sound); setSound(!sound); }} aria-pressed={sound}
                      aria-label={sound ? 'Désactiver le bip des nouvelles commandes' : 'Activer le bip des nouvelles commandes'}
                      sx={{ border: `1px solid ${colors.line}`, bgcolor: '#fff' }}>
            {sound ? <VolumeUpIcon /> : <VolumeOffIcon />}
          </IconButton>
        }
      />
      <ErrorBanner message={error} />
      {loading && !data ? <Loading /> : tickets.length === 0 ? (
        <EmptyState title="Aucune commande en cours" text="Les nouvelles commandes apparaissent ici automatiquement." />
      ) : (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', alignItems: 'start' }}>
          {tickets.map((t, index) => {
            const open = t.items.filter((i) => i.status !== 'READY');
            const allReady = open.length === 0;
            const minutes = Math.max(0, Math.floor((now - t.sentAt) / 60000));
            const time = new Date(t.sentAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
            const late = !allReady && minutes >= LATE_MINUTES;
            const pendingIds = t.items.filter((i) => i.status === 'PENDING').map((i) => i.id);
            const preparingIds = t.items.filter((i) => i.status === 'PREPARING').map((i) => i.id);
            return (
              <Card key={t.key} sx={{ p: 2, borderTop: `6px solid ${allReady ? colors.line : late ? colors.cassis : colors.green}`, opacity: allReady ? 0.75 : 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1.5 }}>
                  <Box>
                    <Typography variant="h5" component="h2">
                      {!allReady && `${index + 1}. `}{t.tableLabel}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">{time} · {t.serverName}{t.addition ? ' · Ajout' : ''}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <IconButton onClick={() => printKitchenTicket(t)} aria-label={`Imprimer le bon de ${t.tableLabel}`} size="small">
                    <PrintIcon />
                  </IconButton>
                  <Chip label={allReady ? 'À servir' : `${minutes} min`}
                        sx={late ? { bgcolor: colors.cassis, color: '#fff' } : allReady ? { bgcolor: colors.cassisSoft, color: colors.cassis } : { bgcolor: colors.greenSoft, color: colors.greenDark }} />
                  </Box>
                </Box>

                {t.items.map((i) => (
                  <Box key={i.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1, borderTop: `1px solid ${colors.line}` }}>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 800, fontSize: '1.05rem' }}>{i.quantity} × {i.dishName}</Typography>
                      {i.note && <Typography variant="body2" sx={{ fontStyle: 'italic', color: colors.cassis, fontWeight: 600 }}>{i.note}</Typography>}
                    </Box>
                    {i.status === 'PENDING' && (
                      <Button variant="outlined" onClick={() => setStatus([i.id], 'PREPARING')} aria-label={`Lancer ${i.dishName}`}>Lancer</Button>
                    )}
                    {i.status === 'PREPARING' && (
                      <Button variant="contained" onClick={() => setStatus([i.id], 'READY')} aria-label={`${i.dishName} est prêt`}>Prêt</Button>
                    )}
                    {i.status === 'READY' && <StatusChip status="READY" />}
                  </Box>
                ))}

                {(pendingIds.length > 1 || (pendingIds.length === 0 && preparingIds.length > 1) || (pendingIds.length > 0 && preparingIds.length > 0)) && (
                  <Box sx={{ mt: 1.5, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    {pendingIds.length > 0 && (
                      <Button variant="outlined" fullWidth onClick={() => setStatus(pendingIds, 'PREPARING')}>Tout lancer</Button>
                    )}
                    {preparingIds.length > 0 && (
                      <Button variant="contained" fullWidth onClick={() => setStatus(preparingIds, 'READY')}>Tout est prêt</Button>
                    )}
                  </Box>
                )}
              </Card>
            );
          })}
        </Box>
      )}
    </>
  );
}