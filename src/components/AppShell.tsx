import { ReactNode, useState } from 'react';
import { Outlet } from 'react-router-dom';
import {
  AppBar, Box, Drawer,
  Toolbar, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import SpaceDashboardIcon from '@mui/icons-material/SpaceDashboard';
import TableRestaurantIcon from '@mui/icons-material/TableRestaurant';
import SoupKitchenIcon from '@mui/icons-material/SoupKitchen';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import PaymentsIcon from '@mui/icons-material/Payments';
import TableBarIcon from '@mui/icons-material/TableBar';
import GroupsIcon from '@mui/icons-material/Groups';
import SpaceDashboardOutlinedIcon from '@mui/icons-material/SpaceDashboardOutlined';
import TableRestaurantOutlinedIcon from '@mui/icons-material/TableRestaurantOutlined';
import SoupKitchenOutlinedIcon from '@mui/icons-material/SoupKitchenOutlined';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import TableBarOutlinedIcon from '@mui/icons-material/TableBarOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import { useAuth } from '../auth';
import { appNameFor } from '../config';
import { colors } from '../theme';
import { Role } from '../types';
import BarChartIcon from '@mui/icons-material/BarChart';
import PointOfSaleIcon from '@mui/icons-material/PointOfSale';
import SideNav, { RAIL_WIDTH, SIDE_WIDTH, SideItem } from './SideNav';
import MobileNav, { NAV_SPACE } from './MobileNav';
import { useOrderNotifications } from '../notifications';

interface NavItem { to: string; label: string; short?: string; icon: ReactNode; mobileIcon: ReactNode; roles: Role[] }

const NAV: NavItem[] = [
  { to: '/dashboard', label: 'Tableau de bord', short: 'Accueil', icon: <SpaceDashboardIcon />, mobileIcon: <SpaceDashboardOutlinedIcon />, roles: ['ADMIN'] },
  { to: '/tables', label: 'Service en salle', short: 'Salle', icon: <TableRestaurantIcon />, mobileIcon: <TableRestaurantOutlinedIcon />, roles: ['SERVEUR', 'SERVEUR_CUISINIER', 'ADMIN'] },
  { to: '/kitchen', label: 'Cuisine', icon: <SoupKitchenIcon />, mobileIcon: <SoupKitchenOutlinedIcon />, roles: ['CUISINIER', 'SERVEUR_CUISINIER', 'ADMIN'] },
  { to: '/admin/menu', label: 'Carte', icon: <MenuBookIcon />, mobileIcon: <MenuBookOutlinedIcon />, roles: ['ADMIN'] },
  { to: '/admin/sales', label: 'Ventes', icon: <BarChartIcon />, mobileIcon: <BarChartIcon />, roles: ['ADMIN'] },
  { to: '/admin/cash', label: 'Caisse', icon: <PointOfSaleIcon />, mobileIcon: <PointOfSaleIcon />, roles: ['ADMIN'] },
  { to: '/admin/history', label: 'Historique', icon: <ReceiptLongIcon />, mobileIcon: <ReceiptLongOutlinedIcon />, roles: ['ADMIN'] },
  { to: '/admin/expenses', label: 'Dépenses', icon: <PaymentsIcon />, mobileIcon: <PaymentsOutlinedIcon />, roles: ['ADMIN'] },
  { to: '/admin/tables', label: 'Gérer les tables', icon: <TableBarIcon />, mobileIcon: <TableBarOutlinedIcon />, roles: ['ADMIN'] },
  { to: '/admin/staff', label: 'Équipe', icon: <GroupsIcon />, mobileIcon: <GroupsOutlinedIcon />, roles: ['ADMIN'] },
];

/** Barre mobile : onglets de gauche / de droite (le reste va dans la feuille « Profil »). */
const MOBILE_TABS: Record<Role, { left: string[]; right: string[] }> = {
  ADMIN: { left: ['/dashboard', '/kitchen'], right: ['/admin/menu'] },
  SERVEUR: { left: ['/tables'], right: [] },
  CUISINIER: { left: ['/kitchen'], right: [] },
  SERVEUR_CUISINIER: { left: ['/tables'], right: ['/kitchen'] },
};
/** Rôles qui voient le bouton « + » (nouvelle commande → choisir une table). */
const CAN_ORDER: Role[] = ['SERVEUR', 'SERVEUR_CUISINIER', 'ADMIN'];


export default function AppShell() {
  const { user, logout } = useAuth();
  useOrderNotifications(user);
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));
  const appName = appNameFor(user?.role);
  const items = NAV.filter((n) => user && n.roles.includes(user.role));
  const tabPaths = user ? [...MOBILE_TABS[user.role].left, ...MOBILE_TABS[user.role].right] : [];
  const tabsFor = (paths: string[]) =>
    paths.flatMap((p) => items.filter((n) => n.to === p)).map((n) => ({ to: n.to, label: n.short ?? n.label, icon: n.mobileIcon }));

  const pick = (...paths: string[]): SideItem[] =>
    paths.flatMap((p) => items.filter((n) => n.to === p)).map((n) => ({ to: n.to, label: n.label, icon: n.icon, roles: n.roles }));
  const groups = [
    { items: pick('/dashboard') },
    { title: 'Service', items: pick('/tables', '/kitchen') },
    { title: 'Argent', items: pick('/admin/sales', '/admin/cash', '/admin/history', '/admin/expenses') },
    { title: 'Gestion', items: pick('/admin/menu', '/admin/tables', '/admin/staff') },
  ].filter((g) => g.items.length > 0);
  const wide = useMediaQuery(theme.breakpoints.up('lg'));
  const [railPref, setRailPref] = useState<boolean | null>(() => {
    try { const v = localStorage.getItem('sidebar'); return v === 'rail' ? true : v === 'full' ? false : null; } catch { return null; }
  });
  const rail = railPref ?? !wide;
  const toggleRail = () => {
    setRailPref(!rail);
    try { localStorage.setItem('sidebar', rail ? 'full' : 'rail'); } catch { /* sans stockage : réglage non retenu */ }
  };
  const width = rail ? RAIL_WIDTH : SIDE_WIDTH;
  const panel = user ? <SideNav groups={groups} user={user} rail={rail} onToggle={toggleRail} onLogout={logout} /> : null;

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <Box component="a" href="#contenu"
           sx={{ position: 'absolute', left: -999, top: 8, zIndex: 2000, bgcolor: '#fff', p: 1.5, borderRadius: 1,
                 '&:focus': { left: 8 } }}>
        Aller au contenu
      </Box>

      {desktop ? (
        <Drawer variant="permanent" sx={{ width, flexShrink: 0, '& .MuiDrawer-paper': { width, border: 0, overflow: 'hidden', transition: 'width .15s' } }}>
          {panel}
        </Drawer>
      ) : (
        <>
          <AppBar position="fixed" sx={{ bgcolor: colors.black }} elevation={0}>
            <Toolbar>
              <Typography sx={{ fontFamily: "'Fraunces Variable', serif", fontWeight: 600, fontSize: '1.3rem' }}>
                {appName}
              </Typography>
            </Toolbar>
          </AppBar>
          {user && (
            <MobileNav
              left={tabsFor(MOBILE_TABS[user.role].left)}
              right={tabsFor(MOBILE_TABS[user.role].right)}
              action={CAN_ORDER.includes(user.role) ? { to: '/tables', label: 'Nouvelle commande' } : undefined}
              more={items.filter((n) => !tabPaths.includes(n.to)).map((n) => ({ to: n.to, label: n.label, icon: n.mobileIcon }))}
              user={user}
              onLogout={logout}
            />
          )}
        </>
      )}

      <Box component="main" id="contenu" sx={{ flexGrow: 1, minWidth: 0, p: { xs: 2, md: 4 }, pb: { xs: NAV_SPACE, md: 4 } }}>
        {!desktop && <Toolbar />}
        <Outlet />
      </Box>
    </Box>
  );
}