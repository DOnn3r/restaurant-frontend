import { useEffect, useMemo, useState } from 'react';
import { Box, Button, Card, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { ErrorBanner } from '../../components/Loading';
import PageHeader from '../../components/PageHeader';
import { errMsg, get, http } from '../../api';
import { currencyLabel, dayLabel, fromDisplay, money, toInput } from '../../config';
import ConfirmDialog from '../../components/ConfirmDialog';
import { useFetch } from '../../hooks';
import { useToast } from '../../toast';
import { colors } from '../../theme';

interface Summary { date: string; opening: number; cashSales: number; cashOrders: number; expenses: number; expected: number; closed: boolean }
interface Closure { day: string; expected: number; counted: number; closedBy: string; motive: string | null }
const DENOMS = [20000, 10000, 5000, 2000, 1000, 500, 200];
const label = (d: number) => (d === 200 ? `${money(d)} et moins` : money(d));
const gapText = (g: number) => (g === 0 ? '0 · juste' : `${g > 0 ? '+' : '−'} ${money(Math.abs(g))}`);

export default function Cash() {
  const notify = useToast();
  const summary = useFetch(() => get<Summary>('/cash/summary'), []);
  const history = useFetch(() => get<Closure[]>('/cash/history'), []);
  const [mode, setMode] = useState<'notes' | 'direct'>('notes');
  const [qty, setQty] = useState<Record<number, string>>({});
  const [direct, setDirect] = useState('');
  const [opening, setOpening] = useState('');
  const [motive, setMotive] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const s = summary.data;
  useEffect(() => { if (s) setOpening(toInput(s.opening)); }, [s]);

  const counted = useMemo(
    () => (mode === 'direct' ? fromDisplay(Number(direct.replace(',', '.')) || 0) : DENOMS.reduce((t, d) => t + d * (Number(qty[d]) || 0), 0)),
    [mode, direct, qty]);
  const fund = fromDisplay(Number(opening.replace(',', '.')) || 0);
  const expected = s ? fund + s.cashSales - s.expenses : 0;
  const gap = counted - expected;

  const close = async () => {
    if (!s) return;
    setBusy(true);
    try {
      await http.post('/cash/close', { date: s.date, opening: fund, counted, motive });
      notify('Caisse clôturée', 'success');
      summary.reload(); history.reload();
    } catch (e) { notify(errMsg(e), 'error'); } finally { setBusy(false); setConfirmOpen(false); }
  };

  const row = (a: string, b: string, strong = false) => (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.75, fontWeight: strong ? 800 : 400 }}><span>{a}</span><span>{b}</span></Box>);

  return (
    <>
      <PageHeader title="Clôture de caisse" subtitle="Comptez l'argent du tiroir : l'application calcule l'écart." />
      <ErrorBanner message={summary.error} />
      {s?.closed && <Typography role="status" sx={{ mb: 2, fontWeight: 700 }}>La caisse du {s.date} est déjà clôturée.</Typography>}
      {s && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' }, alignItems: 'start' }}>
          <Box sx={{ display: 'grid', gap: 2 }}>
            <Card sx={{ p: 2.5 }}>
              <Typography variant="h6" component="h2">1. Ce que l'application a calculé</Typography>
              <TextField label={`Fond de caisse du matin (${currencyLabel()})`} type="number" value={opening} onChange={(e) => setOpening(e.target.value)}
                         disabled={s.closed} sx={{ my: 1.5, maxWidth: 280 }} inputProps={{ inputMode: 'numeric', min: 0 }} />
              {row(`Ventes payées en espèces (${s.cashOrders} commandes)`, `+ ${money(s.cashSales)}`)}
              {row('Dépenses payées avec la caisse', `− ${money(s.expenses)}`)}
              {row('Attendu dans le tiroir', money(expected), true)}
              <Typography variant="body2" color="text.secondary">MVola, Orange Money, Airtel Money et carte ne sont pas comptés : ils ne passent pas par le tiroir.</Typography>
            </Card>
            <Card sx={{ p: 2.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1 }}>
                <Typography variant="h6" component="h2">2. Ce que vous avez compté</Typography>
                <ToggleButtonGroup exclusive size="small" value={mode} onChange={(_, v) => v && setMode(v)} aria-label="Mode de comptage">
                  <ToggleButton value="notes" sx={{ minHeight: 44 }}>Billets et pièces</ToggleButton>
                  <ToggleButton value="direct" sx={{ minHeight: 44 }}>Total direct</ToggleButton>
                </ToggleButtonGroup>
              </Box>
              {mode === 'direct' ? (
                <TextField label={`Total compté (${currencyLabel()})`} type="number" value={direct} onChange={(e) => setDirect(e.target.value)} fullWidth inputProps={{ inputMode: 'numeric', min: 0 }} />
              ) : DENOMS.map((d) => (
                <Box key={d} sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 0.5, borderBottom: `1px solid ${colors.line}` }}>
                  <Typography sx={{ flex: 1 }}>{label(d)}</Typography>
                  <TextField size="small" type="number" value={qty[d] ?? ''} onChange={(e) => setQty({ ...qty, [d]: e.target.value })}
                             inputProps={{ inputMode: 'numeric', min: 0, 'aria-label': `Quantité de ${label(d)}`, style: { textAlign: 'right' } }} sx={{ width: 96 }} />
                  <Typography sx={{ width: 120, textAlign: 'right', fontWeight: 700 }}>{money(d * (Number(qty[d]) || 0))}</Typography>
                </Box>
              ))}
              {row('Total compté', money(counted), true)}
            </Card>
            <Card sx={{ p: 2.5 }}>
              <Typography variant="h6" component="h2" sx={{ mb: 1 }}>3. Expliquer l'écart</Typography>
              <TextField multiline minRows={2} fullWidth value={motive} onChange={(e) => setMotive(e.target.value)} disabled={s.closed}
                         label={gap !== 0 ? 'Motif (obligatoire)' : 'Motif (facultatif)'} error={gap !== 0 && !motive.trim()}
                         helperText={gap !== 0 && !motive.trim() ? 'Expliquez l’écart avant de valider.' : ' '} />
            </Card>
          </Box>
          <Card sx={{ p: 2.5, position: { md: 'sticky' }, top: 16 }}>
            <Typography variant="h6" component="h2">Résultat</Typography>
            {row('Attendu', money(expected))}
            {row('Compté', money(counted))}
            <Box role="status" sx={{ my: 1.5, p: 1.5, borderRadius: 2, bgcolor: gap === 0 ? colors.greenSoft : colors.cassisSoft, color: gap === 0 ? colors.greenDark : colors.cassis, fontWeight: 800 }}>
              Écart : {gapText(gap)}
              <Typography variant="body2" sx={{ fontWeight: 400 }}>{gap === 0 ? 'La caisse est juste.' : gap < 0 ? 'Il manque de l’argent.' : 'Il y a plus d’argent que prévu.'}</Typography>
            </Box>
            <Button variant="contained" fullWidth size="large" disabled={s.closed || busy || (gap !== 0 && !motive.trim())} onClick={() => setConfirmOpen(true)} sx={{ minHeight: 52 }}>
              Valider la clôture
            </Button>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Une fois validée, la clôture est enregistrée avec votre nom et ne peut plus être modifiée.</Typography>
          </Card>
        </Box>
      )}
      <ConfirmDialog
        open={confirmOpen} title="Valider la clôture ?" loading={busy}
        message={`La clôture du ${s?.date ?? ''} sera enregistrée avec votre nom (écart : ${gapText(gap)}). Elle ne pourra plus être modifiée.`}
        confirmLabel="Valider la clôture" onConfirm={close} onClose={() => setConfirmOpen(false)}
      />
      <Card sx={{ p: 2.5, mt: 2 }}>
        <Typography variant="h6" component="h2" sx={{ mb: 1 }}>Dernières clôtures</Typography>
        {(history.data ?? []).length === 0 ? <Typography color="text.secondary">Aucune clôture pour le moment.</Typography> : (history.data ?? []).map((c) => (
          <Box key={c.day} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: '1.2fr 1fr 1fr 1fr 1fr' }, gap: 1, py: 1, borderTop: `1px solid ${colors.line}` }}>
            <b>{dayLabel(String(c.day).slice(0, 10))}</b>
            <span>Attendu {money(c.expected)}</span><span>Compté {money(c.counted)}</span>
            <b style={{ color: c.counted === c.expected ? colors.greenDark : colors.cassis }}>Écart : {gapText(c.counted - c.expected)}</b>
            <span>{c.closedBy}</span>
            {c.motive && <Typography variant="body2" color="text.secondary" sx={{ gridColumn: '1 / -1' }}>Motif : {c.motive}</Typography>}
          </Box>))}
      </Card>
    </>
  );
}
