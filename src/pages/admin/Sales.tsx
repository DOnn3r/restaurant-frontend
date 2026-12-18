import { useState } from 'react';
import { Box, Card, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import EmptyState from '../../components/EmptyState';
import { ErrorBanner, Loading } from '../../components/Loading';
import PageHeader from '../../components/PageHeader';
import { get } from '../../api';
import { money, ymd } from '../../config';
import { useFetch } from '../../hooks';
import { colors } from '../../theme';

interface Category { name: string; qty: number; revenue: number; share: number; deltaPct: number | null }
interface DishStat { name: string; category: string; qty: number; revenue: number; price: number; weekly: number[] }
interface Stats { from: string; to: string; totalQty: number; totalRevenue: number; categories: Category[]; dishes: DishStat[] }

function Spark({ pts }: { pts: number[] }) {
  const max = Math.max(...pts, 1);
  const d = pts.map((p, i) => `${(i * 80) / 7},${28 - (p / max) * 24}`).join(' ');
  return <svg width="80" height="30" viewBox="0 0 80 30" aria-hidden="true"><polyline points={d} fill="none" stroke={colors.green} strokeWidth="2" /></svg>;
}
function trend(w: number[]) {
  const a = w.slice(0, 4).reduce((s, x) => s + x, 0), b = w.slice(4).reduce((s, x) => s + x, 0);
  return b > a * 1.1 ? '▲ en hausse' : b < a * 0.9 ? '▼ en baisse' : '= stable';
}
const shortDay = (ymdStr: string) => { const [y, m, d] = ymdStr.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }); };
const delta = (p: number | null) => (p === null ? '—' : p === 0 ? '= 0 %' : `${p > 0 ? '▲ +' : '▼ −'}${Math.abs(p)} %`);

export default function Sales() {
  const [days, setDays] = useState<number | 'custom'>(30);
  const [from, setFrom] = useState(() => { const d = new Date(); d.setDate(d.getDate() - 29); return ymd(d); });
  const [to, setTo] = useState(() => ymd(new Date()));
  const [tab, setTab] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const { data, error, loading } = useFetch(
    () => get<Stats>('/sales/stats', days === 'custom' ? { from, to } : { days: String(days) }),
    [days, days === 'custom' ? from : '', days === 'custom' ? to : '']);
  const cat = selected ?? data?.categories[0]?.name;
  const dishes = (data?.dishes ?? []).filter((d) => tab === 1 || d.category === cat);

  return (
    <>
      <PageHeader title="Historique des ventes" subtitle="Ce qui se vend le mieux, par catégorie puis par plat. Le plus vendu est toujours en premier."
        actions={<ToggleButtonGroup exclusive size="small" value={days} onChange={(_, v: number | 'custom' | null) => v && setDays(v)} aria-label="Période">
          <ToggleButton value={7} sx={{ minHeight: 44 }}>7 jours</ToggleButton><ToggleButton value={30} sx={{ minHeight: 44 }}>30 jours</ToggleButton><ToggleButton value={90} sx={{ minHeight: 44 }}>3 mois</ToggleButton><ToggleButton value="custom" sx={{ minHeight: 44 }}>Choisir les dates</ToggleButton>
        </ToggleButtonGroup>} />
      {days === 'custom' && (
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 2 }}>
          <TextField type="date" label="Du" value={from} onChange={(e) => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} />
          <TextField type="date" label="Au" value={to} onChange={(e) => setTo(e.target.value)} InputLabelProps={{ shrink: true }} />
        </Box>
      )}
      <ErrorBanner message={error} />
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}><Tab label="Par catégorie" /><Tab label="Par plat" /></Tabs>
      {loading && !data ? <Loading /> : !data || data.categories.length === 0 ? <EmptyState title="Aucune vente sur cette période" text="Les ventes encaissées apparaîtront ici." /> : (
        <Box sx={{ display: 'grid', gap: 2 }}>
          {tab === 0 && (
            <Card sx={{ p: 2, overflowX: 'auto' }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1 }}>
                <Typography variant="h6" component="h2">Catégories, du {shortDay(data.from)} au {shortDay(data.to)}</Typography>
                <Typography color="text.secondary">Total : {money(data.totalRevenue)} · {data.totalQty} articles</Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Classé par chiffre d'affaires. Touchez une catégorie pour voir ses plats.</Typography>
              <Table size="small"><TableHead><TableRow><TableCell>Catégorie</TableCell><TableCell align="right">Vendus</TableCell><TableCell align="right">Chiffre d’affaires</TableCell><TableCell align="right">Part</TableCell><TableCell align="right">Vs période précédente</TableCell></TableRow></TableHead>
                <TableBody>{data.categories.map((c, i) => (
                  <TableRow key={c.name} hover selected={c.name === cat} onClick={() => setSelected(c.name)} sx={{ cursor: 'pointer', '& td': { py: 1.5 } }}>
                    <TableCell><b>{i + 1}. {c.name}</b></TableCell><TableCell align="right">{c.qty}</TableCell>
                    <TableCell align="right"><b>{money(c.revenue)}</b></TableCell><TableCell align="right">{c.share} %</TableCell><TableCell align="right">{delta(c.deltaPct)}</TableCell>
                  </TableRow>))}</TableBody></Table>
            </Card>)}
          <Card sx={{ p: 2, overflowX: 'auto' }}>
            <Typography variant="h6" component="h2" sx={{ mb: 1 }}>{tab === 0 ? `Plats de la catégorie « ${cat} »` : 'Tous les plats'}</Typography>
            <Table size="small"><TableHead><TableRow><TableCell>Plat</TableCell><TableCell align="right">Vendus</TableCell><TableCell align="right">Chiffre d’affaires</TableCell><TableCell align="right">Prix</TableCell><TableCell>8 dernières semaines</TableCell></TableRow></TableHead>
              <TableBody>{dishes.map((d, i) => (
                <TableRow key={d.name} sx={{ '& td': { py: 1.25 } }}>
                  <TableCell><b>{i + 1}. {d.name}</b>{tab === 1 && <Typography variant="body2" color="text.secondary">{d.category}</Typography>}</TableCell>
                  <TableCell align="right">{d.qty}</TableCell><TableCell align="right"><b>{money(d.revenue)}</b></TableCell><TableCell align="right">{money(d.price)}</TableCell>
                  <TableCell><Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Spark pts={d.weekly} /><span>{trend(d.weekly)}</span></Box></TableCell>
                </TableRow>))}</TableBody></Table>
          </Card>
        </Box>)}
    </>
  );
}
