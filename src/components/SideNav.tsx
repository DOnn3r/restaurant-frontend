import { ReactNode, useState } from 'react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { Box, ButtonBase, IconButton, Popover, Tooltip, Typography } from '@mui/material';
import LogoutIcon from '@mui/icons-material/Logout';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { get } from '../api';
import { appNameFor } from '../config';
import { useFetch } from '../hooks';
import { colors } from '../theme';
import { ROLE_LABEL, Role, TableView, Ticket } from '../types';
import CurrencySwitch from './CurrencySwitch';
import NotificationSwitch from './NotificationSwitch';

export const SIDE_WIDTH = 260;
export const RAIL_WIDTH = 76;

export interface SideItem { to: string; label: string; icon: ReactNode; roles: Role[] }
interface Group { title?: string; items: SideItem[] }

const MUTED = 'rgba(255,255,255,.68)';
const focusRing = { '&:focus-visible': { outline: '2px solid #fff', outlineOffset: 2 } };

/** Nombre de plats à servir (salle) et à faire (cuisine), pour les pastilles. */
function useCounts(role: Role | undefined) {
  const salle = role === 'SERVEUR' || role === 'SERVEUR_CUISINIER' || role === 'ADMIN';
  const cuisine = role === 'CUISINIER' || role === 'SERVEUR_CUISINIER' || role === 'ADMIN';
  const tables = useFetch(() => (salle ? get<TableView[]>('/tables') : Promise.resolve([] as TableView[])), [salle], 10000);
  const tickets = useFetch(() => (cuisine ? get<Ticket[]>('/kitchen/tickets') : Promise.resolve([] as Ticket[])), [cuisine], 10000);
  const ready = (tables.data ?? []).reduce((n, t) => n + t.readyCount, 0);
  const todo = (tickets.data ?? []).reduce((n, t) => n + t.items.filter((i) => i.toKitchen && i.status === 'PENDING').length, 0);
  return { '/tables': { n: ready, label: `${ready} plat${ready > 1 ? 's' : ''} à servir` },
           '/kitchen': { n: todo, label: `${todo} plat${todo > 1 ? 's' : ''} à faire` } } as Record<string, { n: number; label: string }>;
}

function Badge({ n, label, small }: { n: number; label: string; small?: boolean }) {
  if (n <= 0) return null;
  const s = small ? 18 : 22;
  return (
    <Box component="span" aria-label={label} title={label}
         sx={{ minWidth: s, height: s, px: small ? 0.5 : 0.75, borderRadius: s / 2, bgcolor: '#fff', color: colors.cassis,
               fontSize: small ? 11 : 12, fontWeight: 800, display: 'inline-grid', placeItems: 'center',
               ...(small ? { position: 'absolute', top: 2, right: 2 } : {}) }}>
      {n > 99 ? '99+' : n}
    </Box>
  );
}

interface Props {
  groups: Group[];
  user: { fullName: string; role: Role };
  rail: boolean;
  onToggle: () => void;
  onLogout: () => void;
}

export default function SideNav({ groups, user, rail, onToggle, onLogout }: Props) {
  const { pathname } = useLocation();
  const counts = useCounts(user.role);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const initials = user.fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
  const appName = appNameFor(user.role);
  const isOn = (to: string) => pathname === to || pathname.startsWith(to + '/');

  const settings = (
    <Popover
      open={Boolean(anchor)} anchorEl={anchor} onClose={() => setAnchor(null)}
      anchorOrigin={{ vertical: 'top', horizontal: rail ? 'right' : 'left' }}
      transformOrigin={{ vertical: 'bottom', horizontal: rail ? 'left' : 'left' }}
      slotProps={{ paper: { sx: { bgcolor: '#1d1d1d', color: '#fff', border: '1px solid rgba(255,255,255,.22)', borderRadius: 3, p: 2, width: 284, mb: 1, ml: rail ? 1 : 0, display: 'grid', gap: 1.5 } } }}
    >
      <Typography variant="body2" sx={{ color: 'rgba(255,255,255,.78)', fontWeight: 600 }}>Montants affichés en</Typography>
      <CurrencySwitch dark fullWidth />
      <Box sx={{ pt: 1.5, borderTop: '1px solid rgba(255,255,255,.14)', '& .MuiButton-root': { fontSize: 14, whiteSpace: 'nowrap', minHeight: 44 } }}>
        <NotificationSwitch light fullWidth />
      </Box>
    </Popover>
  );

  return (
    <Box component="nav" aria-label="Navigation principale"
         sx={{ width: rail ? RAIL_WIDTH : SIDE_WIDTH, height: '100vh', maxHeight: '100dvh', bgcolor: colors.black, color: '#fff',
               display: 'flex', flexDirection: 'column', transition: 'width .15s' }}>
      <Box sx={{ px: rail ? 0 : 2.5, pt: 2.5, pb: 1.5, flexShrink: 0, textAlign: rail ? 'center' : 'left', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexDirection: rail ? 'column' : 'row', gap: 1 }}>
        <Box>
          <Typography sx={{ fontFamily: "'Fraunces Variable', serif", fontWeight: 600, fontSize: rail ? '1.5rem' : '1.35rem', lineHeight: 1.2, whiteSpace: 'nowrap' }}>
            {rail ? 'Ô' : appName}
          </Typography>
          {!rail && <Typography variant="body2" sx={{ color: 'rgba(255,255,255,.72)' }}>Gestion de restaurant</Typography>}
        </Box>
        <Tooltip title={rail ? 'Agrandir le menu' : 'Réduire le menu'} placement="right">
          <IconButton onClick={onToggle} aria-label={rail ? 'Agrandir le menu' : 'Réduire le menu'} aria-expanded={!rail}
                      sx={{ color: MUTED, width: 40, height: 40, ...focusRing }}>
            {rail ? <ChevronRightIcon /> : <ChevronLeftIcon />}
          </IconButton>
        </Tooltip>
      </Box>

      <Box sx={{ flexGrow: 1, minHeight: 0, overflowY: 'auto', px: 1.5, pb: 1 }}>
        {groups.map((g, gi) => (
          <Box key={gi} role="group" aria-label={g.title}>
            {g.title && !rail && (
              <Typography sx={{ mx: 1.5, mt: 2, mb: 0.5, fontSize: 12, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase', color: MUTED }}>
                {g.title}
              </Typography>
            )}
            {g.title && rail && gi > 0 && <Box sx={{ height: 1, bgcolor: 'rgba(255,255,255,.14)', mx: 1.5, my: 1 }} />}
            {g.items.map((n) => {
              const on = isOn(n.to);
              const c = counts[n.to];
              const link = (
                <ButtonBase
                  component={RouterLink} to={n.to} aria-current={on ? 'page' : undefined} aria-label={rail ? n.label : undefined}
                  sx={{
                    position: 'relative', display: 'flex', width: rail ? 52 : '100%', mx: rail ? 'auto' : 0, mb: 0.25,
                    minHeight: rail ? 48 : 44, px: rail ? 0 : 1.5, gap: 1.5, justifyContent: rail ? 'center' : 'flex-start',
                    borderRadius: 1, color: on ? '#fff' : 'rgba(255,255,255,.9)', textAlign: 'left',
                    bgcolor: on ? colors.green : 'transparent', boxShadow: on ? `inset 4px 0 0 ${colors.cassis}` : 'none',
                    '&:hover': { bgcolor: on ? colors.green : 'rgba(255,255,255,.08)' }, ...focusRing,
                    '& svg': { fontSize: rail ? 24 : 22 },
                  }}
                >
                  {n.icon}
                  {!rail && <Typography component="span" sx={{ flexGrow: 1, fontWeight: 700, fontSize: 15 }}>{n.label}</Typography>}
                  {c && <Badge n={c.n} label={c.label} small={rail} />}
                </ButtonBase>
              );
              return rail ? <Tooltip key={n.to} title={n.label} placement="right">{link}</Tooltip> : <Box key={n.to}>{link}</Box>;
            })}
          </Box>
        ))}
      </Box>

      <Box sx={{ flexShrink: 0, borderTop: '1px solid rgba(255,255,255,.16)', p: rail ? 1 : 1.5, display: 'grid', gap: 1, justifyItems: rail ? 'center' : 'stretch', bgcolor: colors.black }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: rail ? 0 : 0.5 }}>
          <Box aria-hidden sx={{ width: 36, height: 36, borderRadius: '50%', bgcolor: colors.cassis, display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 13, flexShrink: 0 }}>{initials}</Box>
          {!rail && (
            <Box sx={{ minWidth: 0 }}>
              <Typography noWrap sx={{ fontWeight: 700, fontSize: 14, lineHeight: 1.3 }}>{user.fullName}</Typography>
              <Box component="span" sx={{ display: 'inline-block', bgcolor: colors.cassis, borderRadius: 999, px: 1, fontSize: 12, fontWeight: 700 }}>{ROLE_LABEL[user.role]}</Box>
            </Box>
          )}
        </Box>
        {rail ? (
          <>
            <Tooltip title="Réglages" placement="right">
              <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Réglages" aria-haspopup="dialog"
                          sx={{ color: '#fff', border: '1px solid rgba(255,255,255,.35)', borderRadius: 1, width: 52, height: 48, ...focusRing }}>
                <SettingsOutlinedIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="Se déconnecter" placement="right">
              <IconButton onClick={onLogout} aria-label="Se déconnecter"
                          sx={{ color: '#fff', border: '1px solid rgba(255,255,255,.35)', borderRadius: 1, width: 52, height: 48, ...focusRing }}>
                <LogoutIcon />
              </IconButton>
            </Tooltip>
          </>
        ) : (
          <>
            <ButtonBase onClick={(e) => setAnchor(e.currentTarget)} aria-haspopup="dialog" aria-expanded={Boolean(anchor)}
                        sx={{ display: 'flex', gap: 1.25, minHeight: 44, px: 1.5, borderRadius: 1, border: '1px solid rgba(255,255,255,.35)', fontWeight: 700, fontSize: 14, color: '#fff', justifyContent: 'flex-start', '&:hover': { borderColor: '#fff' }, ...focusRing }}>
              <SettingsOutlinedIcon sx={{ fontSize: 22 }} /><Box component="span" sx={{ flexGrow: 1, textAlign: 'left' }}>Réglages</Box><ExpandLessIcon />
            </ButtonBase>
            <ButtonBase onClick={onLogout}
                        sx={{ display: 'flex', gap: 1.25, minHeight: 44, px: 1.5, borderRadius: 1, border: '1px solid rgba(255,255,255,.35)', fontWeight: 700, fontSize: 14, color: '#fff', justifyContent: 'flex-start', '&:hover': { borderColor: '#fff' }, ...focusRing }}>
              <LogoutIcon sx={{ fontSize: 22 }} />Se déconnecter
            </ButtonBase>
          </>
        )}
      </Box>
      {settings}
    </Box>
  );
}