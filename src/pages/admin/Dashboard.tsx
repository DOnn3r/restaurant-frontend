import { ReactNode, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Card, Chip, Link, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { get } from '../../api';
import { money, moneyCompact, shortDate, ymd } from '../../config';
import EmptyState from '../../components/EmptyState';
import { ErrorBanner, Loading } from '../../components/Loading';
import PageHeader from '../../components/PageHeader';
import { useFetch } from '../../hooks';
import { colors } from '../../theme';
import { PAYMENT_LABEL, Stats } from '../../types';

type Preset = 'today' | '7d' | '30d' | 'month' | 'custom';

function rangeFor(p: Exclude<Preset, 'custom'>): [string, string] {
  const end = new Date();
  const start = new Date();
  if (p === '7d') start.setDate(end.getDate() - 6);
  if (p === '30d') start.setDate(end.getDate() - 29);
  if (p === 'month') start.setDate(1);
  return [ymd(start), ymd(end)];
}

/** Évolution par rapport à la période précédente : flèche + signe + pourcentage + écart, jamais la couleur seule. */
function Delta({ now, before, goodWhenUp }: { now: number; before: number; goodWhenUp: boolean }) {
  if (before <= 0) return null;
  const diff = now - before;
  const pct = Math.round((diff / before) * 100);
  if (diff === 0) return <Typography variant="body2" color="text.secondary">= stable vs période précédente</Typography>;
  const good = (diff > 0) === goodWhenUp;
  const Icon = diff > 0 ? ArrowUpwardIcon : ArrowDownwardIcon;
  return (
    <Typography variant="body2" component="div" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: good ? colors.greenDark : colors.cassis, fontWeight: 700 }}>
      <Icon sx={{ fontSize: 16 }} aria-hidden /> {pct > 0 ? '+' : '−'}{Math.abs(pct)} % <Box component="span" sx={{ fontWeight: 400, color: 'text.secondary' }}>({diff > 0 ? '+' : '−'}{money(Math.abs(diff))})</Box>
    </Typography>
  );
}

function Kpi({ label, value, hint, soft, delta }: { label: string; value: string; hint?: string; soft?: boolean; delta?: ReactNode }) {
  return (
    <Card sx={{ p: 2.5, bgcolor: soft ? colors.greenSoft : '#fff', borderColor: soft ? colors.greenSoft : colors.line }}>
      <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.secondary' }}>{label}</Typography>
      <Typography sx={{ fontFamily: "'Manrope Variable', sans-serif", fontWeight: 800, fontSize: '1.9rem', lineHeight: 1.2, mt: 0.5, color: soft ? colors.greenDark : 'text.primary' }}>{value}</Typography>
      {delta}
      {hint && <Typography variant="body2" sx={{ mt: 0.5, color: 'text.secondary' }}>{hint}</Typography>}
    </Card>
  );
}

const WEEKDAY = (ymdStr: string) => { const [y, m, d] = ymdStr.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long' }); };

const PAY_COLORS = [colors.greenDark, colors.cassis, '#86A898', '#C9A3C0', '#9AA19B', '#D5D8D5'];

function Bars({ rows }: { rows: { label: string; value: number; display: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      {rows.map((r) => (
        <Box key={r.label}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, mb: 0.5 }}>
            <Typography sx={{ fontWeight: 700 }}>{r.label}</Typography>
            <Typography sx={{ fontWeight: 700 }}>{r.display}</Typography>
          </Box>
          <Box sx={{ height: 8, bgcolor: colors.greenSoft, borderRadius: 4 }}>
            <Box sx={{ height: 8, width: `${(r.value / max) * 100}%`, bgcolor: colors.green, borderRadius: 4 }} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

export default function Dashboard() {
  const [preset, setPreset] = useState<Preset>('today');
  const [[from, to], setRange] = useState<[string, string]>(rangeFor('today'));
  const { data, error, loading } = useFetch(() => get<Stats>('/stats', { from, to }), [from, to], 30000);

  const choose = (p: Preset | null) => {
    if (!p) return;
    setPreset(p);
    if (p !== 'custom') setRange(rangeFor(p));
  };

  const activeDays = (data?.days ?? []).filter((d) => d.revenue > 0);
  const best = activeDays.length >= 3 ? activeDays.reduce((a, b) => (b.revenue > a.revenue ? b : a)) : null;
  const worst = activeDays.length >= 3 ? activeDays.reduce((a, b) => (b.revenue < a.revenue ? b : a)) : null;
  const paymentsTotal = data?.payments.reduce((t, p) => t + p.amount, 0) ?? 0;
  const chartData = data?.days.map((d) => ({ label: shortDate(d.date), Ventes: d.revenue, Dépenses: d.expenses })) ?? [];

  return (
    <>
      <PageHeader title="Tableau de bord" subtitle={`${from === to ? new Date(from).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) : `Du ${shortDate(from)} au ${shortDate(to)}`} · comparé à la période précédente`} />

      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', mb: 3 }}>
        <Box sx={{ maxWidth: '100%', overflowX: 'auto' }}>
        <ToggleButtonGroup exclusive value={preset} onChange={(_, v: Preset | null) => choose(v)} color="primary" aria-label="Période">
          <ToggleButton value="today" sx={{ minHeight: 44 }}>Aujourd'hui</ToggleButton>
          <ToggleButton value="7d" sx={{ minHeight: 44 }}>7 jours</ToggleButton>
          <ToggleButton value="30d" sx={{ minHeight: 44 }}>30 jours</ToggleButton>
          <ToggleButton value="month" sx={{ minHeight: 44 }}>Ce mois</ToggleButton>
          <ToggleButton value="custom" sx={{ minHeight: 44 }}>Personnalisé</ToggleButton>
        </ToggleButtonGroup>
        </Box>
        {preset === 'custom' && (
          <>
            <TextField type="date" label="Du" value={from} onChange={(e) => setRange([e.target.value, to])} InputLabelProps={{ shrink: true }} />
            <TextField type="date" label="Au" value={to} onChange={(e) => setRange([from, e.target.value])} InputLabelProps={{ shrink: true }} />
          </>
        )}
      </Box>

      <ErrorBanner message={error} />
      {loading && !data ? <Loading /> : data && (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, mb: 3 }}>
            <Kpi label="Chiffre d'affaires" value={money(data.revenue)} delta={<Delta now={data.revenue} before={data.previousRevenue} goodWhenUp />} />
            <Kpi label="Dépenses" value={money(data.expenses)} delta={<Delta now={data.expenses} before={data.previousExpenses} goodWhenUp={false} />} />
            <Kpi soft label="Bénéfice" value={money(data.profit)}
                 hint={data.profit < 0 ? 'Les dépenses dépassent les ventes' : data.revenue > 0 ? `${Math.round((data.profit / data.revenue) * 100)} % du chiffre d'affaires` : 'Ventes moins dépenses'} />
            <Kpi label="Commandes" value={String(data.orders)} hint={data.orders > 0 ? `Ticket moyen : ${money(data.averageTicket)}` : undefined}
                 delta={<Delta now={data.orders} before={data.previousOrders} goodWhenUp />} />
          </Box>

          {data.orders === 0 && data.expenses === 0 ? (
            <EmptyState title="Rien à afficher sur cette période" text="Les chiffres apparaîtront dès qu'une commande sera encaissée ou qu'une dépense sera saisie." />
          ) : (
            <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' }, alignItems: 'start' }}>
              <Card sx={{ p: 2.5 }}>
                <Typography variant="h6" component="h2" sx={{ mb: 2 }}>Ventes et dépenses par jour</Typography>
                <Box sx={{ width: '100%', height: 300 }} role="img" aria-label="Graphique des ventes et des dépenses par jour">
                  <ResponsiveContainer>
                    <BarChart data={chartData} margin={{ left: 0, right: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={colors.line} />
                      <XAxis dataKey="label" tick={{ fill: colors.muted, fontSize: 12 }} />
                      <YAxis tick={{ fill: colors.muted, fontSize: 12 }} width={52} tickFormatter={(v: number) => moneyCompact(v)} />
                      <Tooltip formatter={(v: number) => money(v)} />
                      <Legend />
                      <Bar dataKey="Ventes" fill={colors.green} radius={[4, 4, 0, 0]} />
                      <Bar dataKey="Dépenses" fill={colors.cassis} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
                {best && worst && best.date !== worst.date && (
                  <Typography sx={{ mt: 2, p: 1.5, borderRadius: 2, bgcolor: colors.bg }}>
                    <b>À retenir :</b> {WEEKDAY(best.date)} est votre meilleur jour ({money(best.revenue)}).{' '}
                    {WEEKDAY(worst.date).charAt(0).toUpperCase() + WEEKDAY(worst.date).slice(1)} est le plus calme ({money(worst.revenue)}).
                  </Typography>
                )}
              </Card>

              <Box sx={{ display: 'grid', gap: 3 }}>
                <Card sx={{ p: 2.5 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1, mb: 2 }}>
                    <Typography variant="h6" component="h2">Plats les plus vendus</Typography>
                    <Link component={RouterLink} to="/admin/sales" sx={{ fontWeight: 700, color: colors.greenDark }}>Voir tout l'historique</Link>
                  </Box>
                  {data.topDishes.length === 0 ? <Typography color="text.secondary">Aucune vente.</Typography> : (
                    <Bars rows={data.topDishes.map((d) => ({ label: d.name, value: d.quantity, display: `${d.quantity} · ${money(d.revenue)}` }))} />
                  )}
                </Card>
                <Card sx={{ p: 2.5 }}>
                  <Typography variant="h6" component="h2" sx={{ mb: 2 }}>Comment les clients paient</Typography>
                  {data.payments.length === 0 ? <Typography color="text.secondary">Aucun encaissement.</Typography> : (
                    <>
                      <Box aria-hidden sx={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', mb: 1.5, bgcolor: colors.greenSoft }}>
                        {[...data.payments].sort((a, b) => b.amount - a.amount).map((p, k) => (
                          <Box key={p.method} sx={{ width: `${paymentsTotal ? (p.amount / paymentsTotal) * 100 : 0}%`, bgcolor: PAY_COLORS[k % PAY_COLORS.length] }} />
                        ))}
                      </Box>
                      {[...data.payments].sort((a, b) => b.amount - a.amount).map((p, k) => (
                        <Box key={p.method} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.5 }}>
                          <Box aria-hidden sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: PAY_COLORS[k % PAY_COLORS.length], flexShrink: 0 }} />
                          <Typography sx={{ flexGrow: 1 }}>{PAYMENT_LABEL[p.method]}</Typography>
                          <Typography sx={{ fontWeight: 700 }}>{money(p.amount)}</Typography>
                          <Typography variant="body2" color="text.secondary" sx={{ width: 44, textAlign: 'right' }}>{paymentsTotal ? Math.round((p.amount / paymentsTotal) * 100) : 0} %</Typography>
                        </Box>
                      ))}
                    </>
                  )}
                  {(data.discounts > 0 || data.tips > 0 || data.tax > 0) && (
                    <Box sx={{ mt: 1.5, pt: 1.5, borderTop: `1px solid ${colors.line}` }}>
                      {data.discounts > 0 && (
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.25 }}>
                          <Typography variant="body2" color="text.secondary">Remises accordées</Typography>
                          <Typography variant="body2" color="text.secondary">{money(data.discounts)}</Typography>
                        </Box>
                      )}
                      {data.tax > 0 && (
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.25 }}>
                          <Typography variant="body2" color="text.secondary">TVA incluse dans les ventes</Typography>
                          <Typography variant="body2" color="text.secondary">{money(data.tax)}</Typography>
                        </Box>
                      )}
                      {data.tips > 0 && (
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.25 }}>
                          <Typography variant="body2" color="text.secondary">Pourboires (hors ventes)</Typography>
                          <Typography variant="body2" color="text.secondary">{money(data.tips)}</Typography>
                        </Box>
                      )}
                    </Box>
                  )}
                </Card>
                <Card sx={{ p: 2.5 }}>
                  <Typography variant="h6" component="h2" sx={{ mb: 2 }}>Dépenses par catégorie</Typography>
                  {data.expensesByCategory.length === 0 ? <Typography color="text.secondary">Aucune dépense.</Typography> : (
                    data.expensesByCategory.map((c) => (
                      <Box key={c.category} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.5 }}>
                        <Chip size="small" label={c.category} sx={{ bgcolor: colors.cassisSoft, color: colors.cassis }} />
                        <Typography sx={{ fontWeight: 700 }}>{money(c.amount)}</Typography>
                      </Box>
                    ))
                  )}
                </Card>
              </Box>
            </Box>
          )}
        </>
      )}
    </>
  );
}
