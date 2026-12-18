import { useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, ButtonBase, Button, Chip, Typography } from '@mui/material';
import RoomServiceIcon from '@mui/icons-material/RoomService';
import { get } from '../api';
import { useAuth } from '../auth';
import { durationLabel, minutesSince, money } from '../config';
import EmptyState from '../components/EmptyState';
import { ErrorBanner, Loading } from '../components/Loading';
import PageHeader from '../components/PageHeader';
import { useFetch, useNow } from '../hooks';
import { colors } from '../theme';
import { TableView } from '../types';

type Filter = 'all' | 'mine' | 'ready' | 'free';

export default function Tables() {
  const { user } = useAuth();
  const { data, error, loading } = useFetch(() => get<TableView[]>('/tables'), [], 5000);
  const now = useNow();
  const [filter, setFilter] = useState<Filter>('all');
  const occupied = data?.filter((t) => t.occupied).length ?? 0;
  const mine = (t: TableView) => t.occupied && t.serverId === user?.id;
  const readyTables = data?.filter((t) => t.readyCount > 0) ?? [];
  const readyDishes = readyTables.reduce((n, t) => n + t.readyCount, 0);
  const counts: Record<Filter, number> = {
    all: data?.length ?? 0, mine: data?.filter(mine).length ?? 0, ready: readyTables.length, free: data?.filter((t) => !t.occupied).length ?? 0,
  };
  const visible = (data ?? []).filter((t) => filter === 'all' || (filter === 'mine' && mine(t)) || (filter === 'ready' && t.readyCount > 0) || (filter === 'free' && !t.occupied));
  const FILTERS: { id: Filter; label: string }[] = [
    { id: 'all', label: 'Toutes' }, { id: 'mine', label: 'Mes tables' }, { id: 'ready', label: 'À servir' }, { id: 'free', label: 'Libres' },
  ];

  return (
    <>
      <PageHeader
        title="Service en salle"
        subtitle={data && data.length > 0 ? `${occupied} table${occupied > 1 ? 's' : ''} occupée${occupied > 1 ? 's' : ''} sur ${data.length}` : undefined}
      />
      <ErrorBanner message={error} />
      {readyDishes > 0 && (
        <ButtonBase onClick={() => setFilter('ready')} aria-label={`${readyDishes} plat${readyDishes > 1 ? 's' : ''} prêt${readyDishes > 1 ? 's' : ''} à servir : voir les tables`}
                    sx={{ width: '100%', mb: 2, p: 2, minHeight: 56, borderRadius: 3, bgcolor: colors.cassis, color: '#fff', justifyContent: 'space-between', textAlign: 'left' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, fontWeight: 800, fontSize: '1.1rem' }}>
            <RoomServiceIcon /> {readyDishes} plat{readyDishes > 1 ? 's' : ''} prêt{readyDishes > 1 ? 's' : ''} à servir
          </Box>
          <Box component="span" sx={{ fontWeight: 800 }}>Voir</Box>
        </ButtonBase>
      )}
      {data && data.length > 0 && (
        <Box role="group" aria-label="Filtrer les tables" sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 1, mb: 1.5 }}>
          {FILTERS.map((f) => (
            <Chip key={f.id} clickable onClick={() => setFilter(f.id)} aria-pressed={filter === f.id} label={`${f.label} · ${counts[f.id]}`}
                  sx={{ minHeight: 44, px: 1, fontWeight: 800, fontSize: '0.95rem', ...(filter === f.id ? { bgcolor: colors.green, color: '#fff', '&:hover': { bgcolor: colors.greenDark } } : { bgcolor: '#fff', border: `1px solid ${colors.line}` }) }} />
          ))}
        </Box>
      )}
      {loading && !data ? <Loading /> : data && data.length === 0 ? (
        <EmptyState
          title="Aucune table pour l'instant"
          text={user?.role === 'ADMIN'
            ? 'Créez les tables de votre salle pour pouvoir prendre des commandes.'
            : "L'administrateur doit d'abord créer les tables de la salle."}
          action={user?.role === 'ADMIN' ? <Button variant="contained" component={RouterLink} to="/admin/tables">Créer les tables</Button> : undefined}
        />
      ) : (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
          {visible.length === 0 && <Typography color="text.secondary" sx={{ gridColumn: '1 / -1', py: 3 }}>Aucune table dans cette liste.</Typography>}
          {visible.map((t) => (
            <ButtonBase
              key={t.id} component={RouterLink} to={`/tables/${t.id}`}
              aria-label={`${t.label}, ${t.occupied ? `occupée, ${money(t.total)}` : 'libre'}${t.readyCount ? `, ${t.readyCount} plat(s) prêt(s)` : ''}`}
              sx={{
                display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'space-between',
                textAlign: 'left', minHeight: 140, p: 2, borderRadius: 3, gap: 1,
                bgcolor: t.occupied ? colors.black : '#fff', color: t.occupied ? '#fff' : 'text.primary',
                border: t.readyCount > 0 ? `3px solid ${colors.cassis}` : `1px solid ${t.occupied ? colors.black : colors.line}`,
                borderStyle: t.occupied || t.readyCount > 0 ? 'solid' : 'dashed',
                '&:hover': { borderColor: colors.green },
              }}
            >
              <Box sx={{ width: '100%' }}>
                <Typography sx={{ fontFamily: "'Fraunces Variable', serif", fontWeight: 600, fontSize: '1.35rem' }}>{t.label}</Typography>
                <Typography variant="body2" sx={{ color: t.occupied ? 'rgba(255,255,255,.72)' : 'text.secondary' }}>
                  {t.seats} couvert{t.seats > 1 ? 's' : ''}
                </Typography>
                {t.occupied && t.openedAt && (
                  <Typography variant="body2" sx={{ color: 'rgba(255,255,255,.72)' }}>Ouverte depuis {durationLabel(minutesSince(t.openedAt, now))}</Typography>
                )}
              </Box>
              <Box sx={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                {t.occupied ? (
                  <Typography sx={{ fontWeight: 800 }}>{money(t.total)}</Typography>
                ) : (
                  <Chip size="small" label="Libre" sx={{ bgcolor: colors.greenSoft, color: colors.greenDark }} />
                )}
                {t.readyCount > 0 && <Chip size="small" icon={<RoomServiceIcon />} label={`${t.readyCount} prêt${t.readyCount > 1 ? 's' : ''} à servir`} sx={{ bgcolor: colors.cassis, color: '#fff', '& .MuiChip-icon': { color: '#fff' } }} />}
              </Box>
            </ButtonBase>
          ))}
        </Box>
      )}
    </>
  );
}
