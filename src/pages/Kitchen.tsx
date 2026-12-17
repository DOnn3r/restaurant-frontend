import { useMemo, useState } from 'react';
import { Box, Button, Card, Chip, IconButton, Typography } from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import { get } from '../api';
import { useFetch } from '../hooks';
import { printKitchenTicket } from '../print';
import { setSoundEnabled, soundEnabled } from '../notifications';
import { enablePush, pushSupported } from '../push';
import { useToast } from '../toast';
import { colors } from '../theme';
import EmptyState from '../components/EmptyState';
import { ErrorBanner, Loading } from '../components/Loading';
import PageHeader from '../components/PageHeader';
import { Ticket } from '../types';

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
  const { data, error, loading } = useFetch(() => get<Ticket[]>('/kitchen/tickets'), [], 5000);
  const [sound, setSound] = useState(soundEnabled);
  const notify = useToast();
  const tickets = useMemo(() => toBatches(data ?? []).sort((a, b) => a.sentAt - b.sentAt), [data]);
  // Total par plat, les plus demandés d'abord.
  const totals = useMemo(() => {
    const sum = new Map<string, number>();
    tickets.forEach((t) => t.items.forEach((i) => sum.set(i.dishName, (sum.get(i.dishName) ?? 0) + i.quantity)));
    return [...sum].sort((a, b) => b[1] - a[1]);
  }, [tickets]);

  const activate = () => enablePush()
    .then(() => notify('Notifications activées sur cet appareil', 'info'))
    .catch(() => notify('Activation impossible. Vérifiez les autorisations du navigateur.', 'info'));

  return (
    <>
      <PageHeader
        title="Cuisine"
        subtitle={data ? `${tickets.length} bon${tickets.length > 1 ? 's' : ''} en attente` : undefined}
        actions={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {pushSupported && <Button variant="outlined" onClick={activate} sx={{ minHeight: 44 }}>Activer les notifications</Button>}
            <IconButton onClick={() => { setSoundEnabled(!sound); setSound(!sound); }} aria-pressed={sound}
                        aria-label={sound ? 'Désactiver le son' : 'Activer le son'} sx={{ width: 44, height: 44 }}>
              {sound ? <VolumeUpIcon /> : <VolumeOffIcon />}
            </IconButton>
          </Box>
        }
      />
      <ErrorBanner message={error} />
      {loading && !data ? <Loading /> : tickets.length === 0 ? (
        <EmptyState title="Aucune commande en cours" text="Les nouvelles commandes apparaissent ici automatiquement." />
      ) : (
        <>
          <Box aria-label="Total à préparer" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
            {totals.map(([name, q]) => <Chip key={name} label={`${q} × ${name}`} sx={{ fontWeight: 700, fontSize: '1rem' }} />)}
          </Box>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))', alignItems: 'start' }}>
            {tickets.map((t, index) => (
              <Card key={t.key} sx={{ overflow: 'hidden', border: index === 0 ? `3px solid ${colors.green}` : `1px solid ${colors.line}` }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5, bgcolor: index === 0 ? colors.greenDark : colors.greenSoft, color: index === 0 ? '#fff' : colors.greenDark }}>
                  <Typography sx={{ fontSize: '2rem', fontWeight: 800 }}>{index + 1}</Typography>
                  <Box sx={{ flexGrow: 1 }}>
                    <Typography variant="h5" component="h2">{t.tableLabel}</Typography>
                    <Typography variant="body2">
                      {new Date(t.sentAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · {t.serverName}{t.addition ? ' · Ajout' : ''}
                    </Typography>
                  </Box>
                  <IconButton color="inherit" onClick={() => printKitchenTicket(t)} aria-label={`Imprimer le bon de ${t.tableLabel}`} sx={{ width: 44, height: 44 }}>
                    <PrintIcon />
                  </IconButton>
                </Box>
                {t.items.map((i) => (
                  <Box key={i.id} sx={{ display: 'flex', gap: 1.5, px: 1.5, py: 1.25, borderTop: `1px solid ${colors.line}` }}>
                    <Typography sx={{ fontSize: '1.4rem', fontWeight: 800, minWidth: 40 }}>{i.quantity}×</Typography>
                    <Box>
                      <Typography sx={{ fontSize: '1.2rem', fontWeight: 700 }}>{i.dishName}</Typography>
                      {i.note && <Typography sx={{ fontWeight: 700, color: colors.cassis }}>Note : {i.note}</Typography>}
                    </Box>
                  </Box>
                ))}
              </Card>
            ))}
          </Box>
        </>
      )}
    </>
  );
}
