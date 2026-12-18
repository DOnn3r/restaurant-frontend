import { Fragment, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Badge, Box, Button, ButtonBase, Card, Chip, IconButton, InputAdornment, Tab, Tabs, TextField, Typography,
  useMediaQuery, useTheme,
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SearchIcon from '@mui/icons-material/Search';
import SendIcon from '@mui/icons-material/Send';
import ReceiptIcon from '@mui/icons-material/Receipt';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { errMsg, get, http } from '../api';
import { useAuth } from '../auth';
import { money } from '../config';
import { goesToKitchen } from '../kitchenRule';
import BillDialog from '../components/BillDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import { ErrorBanner, Loading } from '../components/Loading';
import PageHeader from '../components/PageHeader';
import QuantityStepper from '../components/QuantityStepper';
import StatusChip from '../components/StatusChip';
import { useFetch } from '../hooks';
import { useToast } from '../toast';
import { colors } from '../theme';
import { CartLine, Dish, Order, OrderItem, TableView } from '../types';
import { NAV_SPACE } from '../components/MobileNav';

/** Où part le plat : cuisine, ou service direct (nems, sambos…). */
function DestinationChip({ kitchen }: { kitchen: boolean }) {
  return kitchen
    ? <Chip size="small" label="Cuisine" sx={{ height: 22, bgcolor: colors.greenSoft, color: colors.greenDark }} />
    : <Chip size="small" label="Sans cuisine" sx={{ height: 22, bgcolor: '#fff', border: `1px solid ${colors.line}`, color: colors.muted }} />;
}

/** Précision d'une ligne déjà envoyée : texte, puis champ au toucher du crayon. */
function NoteEditor({ item, disabled, onSave }: { item: OrderItem; disabled: boolean; onSave: (note: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(item.note ?? '');
  const save = () => { setEditing(false); if (value.trim() !== (item.note ?? '')) onSave(value.trim()); };
  if (editing) {
    return (
      <TextField autoFocus size="small" fullWidth value={value} onChange={(e) => setValue(e.target.value)}
                 onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save(); }}
                 label="Précision pour la cuisine" inputProps={{ maxLength: 300 }} sx={{ mt: 1 }} />
    );
  }
  if (!item.note && disabled) return null;
  return (
    <ButtonBase disabled={disabled} onClick={() => { setValue(item.note ?? ''); setEditing(true); }}
                aria-label={item.note ? `Modifier la précision de ${item.dishName}` : `Ajouter une précision à ${item.dishName}`}
                sx={{ mt: 0.5, minHeight: 36, borderRadius: 1, px: 0.5, justifyContent: 'flex-start', gap: 0.75, textAlign: 'left',
                      color: item.note ? colors.cassisDeep : colors.muted }}>
      <EditOutlinedIcon sx={{ fontSize: 18 }} aria-hidden />
      <Typography variant="body2" sx={{ fontWeight: 700 }}>{item.note ?? 'Ajouter une précision'}</Typography>
    </ButtonBase>
  );
}

export default function TableOrder() {
  const tableId = Number(useParams().id);
  const navigate = useNavigate();
  const notify = useToast();
  const { user } = useAuth();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('md'));
  const admin = user?.role === 'ADMIN';

  const tableQ = useFetch(() => get<TableView>(`/tables/${tableId}`), [tableId]);
  const dishesQ = useFetch(() => get<Dish[]>('/dishes'), []);
  const orderQ = useFetch<Order | null>(
    () => http.get<Order>(`/tables/${tableId}/order`).then((r) => (r.status === 204 ? null : r.data)),
    [tableId], 4000,
  );

  const [cart, setCart] = useState<CartLine[]>([]);
  const [tab, setTab] = useState(0);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Tous');
  const [sending, setSending] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState<Set<number>>(new Set());

  const order = orderQ.data;
  const dishes = useMemo(() => (dishesQ.data ?? []).filter((d) => d.available), [dishesQ.data]);
  const categories = useMemo(() => ['Tous', ...Array.from(new Set(dishes.map((d) => d.category)))], [dishes]);
  const visible = dishes.filter((d) =>
    (category === 'Tous' || d.category === category) &&
    d.name.toLowerCase().includes(search.trim().toLowerCase()));
  // La liste arrive déjà du plus vendu au moins vendu ; on regroupe par catégorie dans l'ordre d'apparition.
  const groups = useMemo(() => {
    const m = new Map<string, Dish[]>();
    visible.forEach((d) => m.set(d.category, [...(m.get(d.category) ?? []), d]));
    return [...m];
  }, [visible]);

  const cartCount = cart.reduce((n, l) => n + l.quantity, 0);
  const cartTotal = cart.reduce((s, l) => s + l.quantity * l.dish.price, 0);
  const hasKitchen = cart.some((l) => goesToKitchen(l.dish));
  const sendLabel = hasKitchen ? 'Envoyer en cuisine' : 'Valider la commande';
  const inCart = (id: number) => cart.find((l) => l.dish.id === id)?.quantity ?? 0;

  const add = (dish: Dish) =>
    setCart((c) => c.some((l) => l.dish.id === dish.id)
      ? c.map((l) => (l.dish.id === dish.id ? { ...l, quantity: Math.min(99, l.quantity + 1) } : l))
      : [...c, { dish, quantity: 1, note: '' }]);
  const change = (id: number, delta: number) =>
    setCart((c) => c.map((l) => (l.dish.id === id ? { ...l, quantity: l.quantity + delta } : l)).filter((l) => l.quantity > 0));
  const dropFromCart = (id: number) => setCart((c) => c.filter((l) => l.dish.id !== id));
  const setNote = (id: number, note: string) =>
    setCart((c) => c.map((l) => (l.dish.id === id ? { ...l, note } : l)));

  const send = async () => {
    setSending(true);
    try {
      await http.post(`/tables/${tableId}/order`, {
        items: cart.map((l) => ({ dishId: l.dish.id, quantity: l.quantity, note: l.note.trim() || null })),
      });
      setCart([]);
      notify(hasKitchen ? 'Commande envoyée en cuisine' : 'Commande enregistrée');
      await orderQ.reload();
      setTab(1);
    } catch (e) {
      notify(errMsg(e), 'error');
    } finally {
      setSending(false);
    }
  };

  /** Plat modifiable : en attente côté cuisine, ou sans cuisine tant qu'il n'est pas servi (admin : tant qu'il n'est pas servi). */
  const canEdit = (i: OrderItem) => i.status !== 'SERVED' && (admin || (i.toKitchen ? i.status === 'PENDING' : true));

  const withBusy = async (id: number, action: () => Promise<void>) => {
    setBusy((s) => new Set(s).add(id));
    try {
      await action();
    } catch (e) {
      notify(errMsg(e), 'error');
    } finally {
      await orderQ.reload();
      setBusy((s) => { const n = new Set(s); n.delete(id); return n; });
    }
  };

  const updateItem = (i: OrderItem, body: { quantity?: number; note?: string }) =>
    withBusy(i.id, async () => { if (order) await http.patch(`/orders/${order.id}/items/${i.id}`, body); });

  const markServed = (i: OrderItem) =>
    withBusy(i.id, async () => { await http.patch(`/kitchen/items/${i.id}/status`, { status: 'SERVED' }); });

  const removeItem = async (itemId: number) => {
    if (!order) return;
    setBusy((s) => new Set(s).add(itemId));
    try {
      const { data } = await http.delete<Order>(`/orders/${order.id}/items/${itemId}`);
      if (data.status === 'CANCELLED') {
        notify('Plus aucun plat : la commande est annulée');
        navigate('/tables');
        return;
      }
      await orderQ.reload();
    } catch (e) {
      notify(errMsg(e), 'error');
    } finally {
      setBusy((s) => { const n = new Set(s); n.delete(itemId); return n; });
    }
  };

  const cancelOrder = async () => {
    if (!order) return;
    try {
      await http.post(`/orders/${order.id}/cancel`);
      notify('Commande annulée');
      navigate('/tables');
    } catch (e) {
      notify(errMsg(e), 'error');
      setCancelOpen(false);
    }
  };

  // ---------- Carte
  const menuPanel = (
    <Box>
      <TextField
        value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un plat" fullWidth
        inputProps={{ 'aria-label': 'Rechercher un plat' }}
        InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }}
        sx={{ mb: 1.5 }}
      />
      <Box sx={{ display: 'flex', gap: 1, overflowX: 'auto', pb: 1, mb: 1.5 }} role="group" aria-label="Catégories">
        {categories.map((c) => (
          <Chip key={c} label={c} onClick={() => setCategory(c)} clickable aria-pressed={category === c}
                sx={{ minHeight: 44, px: 1, fontSize: '0.9rem', ...(category === c ? { bgcolor: colors.green, color: '#fff', '&:hover': { bgcolor: colors.greenDark } } : { bgcolor: '#fff', border: `1px solid ${colors.line}` }) }} />
        ))}
      </Box>
      {dishesQ.loading && !dishesQ.data ? <Loading /> : dishes.length === 0 ? (
        <EmptyState
          title="La carte est vide"
          text="Aucun plat n'a encore été ajouté au menu."
          action={admin ? <Button variant="contained" component={RouterLink} to="/admin/menu">Ajouter des plats</Button> : undefined}
        />
      ) : visible.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>Aucun plat ne correspond.</Typography>
      ) : (
        groups.map(([cat, list]) => (
          <Fragment key={cat}>
            {category === 'Tous' && (
              <Typography variant="overline" component="h3" sx={{ display: 'block', fontWeight: 800, color: colors.muted, mt: 1.5, mb: 0.5 }}>{cat}</Typography>
            )}
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 170px), 1fr))', mb: 1.5 }}>
              {list.map((d) => (
                <ButtonBase key={d.id} onClick={() => add(d)} aria-label={`Ajouter ${d.name}, ${money(d.price)}`}
                            sx={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'space-between', gap: 0.5,
                                  textAlign: 'left', p: 1.5, minHeight: 92, bgcolor: '#fff', border: `1px solid ${colors.line}`, borderRadius: 3,
                                  '&:hover': { borderColor: colors.green }, '&:active': { bgcolor: colors.greenSoft } }}>
                  <Typography sx={{ fontWeight: 800, lineHeight: 1.25 }}>{d.name}</Typography>
                  <Box>
                    <Typography sx={{ fontWeight: 700, color: colors.greenDark, fontSize: '0.9rem' }}>{money(d.price)}</Typography>
                    <Typography variant="caption" sx={{ color: colors.muted, fontWeight: 700 }}>{goesToKitchen(d) ? 'Cuisine' : 'Servi directement'}</Typography>
                  </Box>
                  {inCart(d.id) > 0 && (
                    <Box aria-hidden sx={{ position: 'absolute', top: -8, right: -8, minWidth: 26, height: 26, px: 0.75, borderRadius: 13, bgcolor: colors.cassis, color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '0.8rem' }}>
                      {inCart(d.id)}
                    </Box>
                  )}
                </ButtonBase>
              ))}
            </Box>
          </Fragment>
        ))
      )}
    </Box>
  );

  // ---------- Commande : « À envoyer » puis « Déjà commandé »
  const toSend = (
    <Box sx={{ bgcolor: colors.cassisSoft, border: `1px solid #E3C9DC`, borderRadius: 3, p: 1.5, display: 'grid', gap: 1.25 }} component="section" aria-label="À envoyer">
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Typography variant="h6" component="h2" sx={{ color: colors.cassisDeep }}>À envoyer</Typography>
        <Typography variant="body2" sx={{ fontWeight: 800, color: colors.cassisDeep }}>{cartCount} plat{cartCount > 1 ? 's' : ''} · {money(cartTotal)}</Typography>
      </Box>
      {cart.length === 0 ? (
        <Typography variant="body2" sx={{ color: colors.cassisDeep }}>Touchez un plat de la carte pour l'ajouter.</Typography>
      ) : (
        <>
          {cart.map((l) => (
            <Box key={l.dish.id} sx={{ bgcolor: '#fff', borderRadius: 2, p: 1.25, display: 'grid', gap: 1 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'baseline' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 800 }}>{l.dish.name}</Typography>
                  <DestinationChip kitchen={goesToKitchen(l.dish)} />
                </Box>
                <Typography sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{money(l.dish.price * l.quantity)}</Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <QuantityStepper value={l.quantity} onChange={(q) => change(l.dish.id, q - l.quantity)} label={l.dish.name} />
                <TextField value={l.note} onChange={(e) => setNote(l.dish.id, e.target.value)} size="small" fullWidth
                           placeholder="Précision (sans oignon…)" inputProps={{ maxLength: 300, 'aria-label': `Précision pour ${l.dish.name}` }} />
                <IconButton onClick={() => dropFromCart(l.dish.id)} aria-label={`Retirer ${l.dish.name} de la commande`}
                            sx={{ border: `1px solid ${colors.line}`, borderRadius: 2, flexShrink: 0 }}><DeleteOutlineIcon /></IconButton>
              </Box>
            </Box>
          ))}
          {wide && (
            <Button variant="contained" size="large" fullWidth startIcon={<SendIcon />} onClick={send} disabled={sending}>
              {sendLabel} ({cartCount})
            </Button>
          )}
        </>
      )}
    </Box>
  );

  const ordered = (
    <Box component="section" aria-label="Déjà commandé" sx={{ display: 'grid' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 0.5 }}>
        <Typography variant="h6" component="h2">Déjà commandé</Typography>
        {order && <Typography variant="body2" sx={{ fontWeight: 800, color: colors.muted }}>{money(order.total)}</Typography>}
      </Box>
      {orderQ.loading && !order ? <Loading /> : !order ? (
        <Typography color="text.secondary">Rien pour le moment : la table est libre.</Typography>
      ) : order.items.map((i) => {
        const editable = canEdit(i);
        const working = busy.has(i.id);
        const locked = i.status !== 'SERVED' && !editable;
        return (
          <Box key={i.id} sx={{ py: 1.25, borderBottom: `1px solid ${colors.line}` }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 800 }}>{editable ? i.dishName : `${i.quantity} × ${i.dishName}`}</Typography>
                <Box sx={{ mt: 0.5, display: 'flex', gap: 0.75, flexWrap: 'wrap', alignItems: 'center' }}>
                  {i.toKitchen ? <StatusChip status={i.status} /> : <DestinationChip kitchen={false} />}
                  {locked && (
                    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, color: colors.muted }}>
                      <LockOutlinedIcon sx={{ fontSize: 16 }} aria-hidden />
                      <Typography variant="caption" sx={{ fontWeight: 700 }}>{i.status === 'READY' ? 'Déjà envoyé par la cuisine' : "La cuisine l'a lancé"}</Typography>
                    </Box>
                  )}
                </Box>
              </Box>
              {editable ? (
                <QuantityStepper value={i.quantity} label={i.dishName} disabled={working}
                                 onChange={(q) => void updateItem(i, { quantity: q })} />
              ) : (
                <Typography sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{money(i.lineTotal)}</Typography>
              )}
            </Box>
            {(editable || i.note) && <NoteEditor key={`${i.id}-${i.note ?? ''}`} item={i} disabled={!editable || working} onSave={(note) => void updateItem(i, { note })} />}
            {i.status !== 'SERVED' && (
              <Box sx={{ mt: 1, display: 'flex', gap: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
                {editable && (
                  <Typography sx={{ fontWeight: 700, mr: 'auto' }}>{money(i.lineTotal)}</Typography>
                )}
                {editable && (
                  <IconButton onClick={() => void removeItem(i.id)} disabled={working} aria-label={`Retirer ${i.dishName} de la commande`}
                              sx={{ border: `1px solid ${colors.line}`, borderRadius: 2 }}><DeleteOutlineIcon /></IconButton>
                )}
                <Button variant={i.status === 'READY' ? 'contained' : 'outlined'} color="secondary" disabled={working}
                        onClick={() => void markServed(i)} aria-label={`${i.dishName} servi`}>
                  Servi
                </Button>
              </Box>
            )}
          </Box>
        );
      })}
    </Box>
  );

  const orderPanel = (
    <Card sx={{ overflow: 'hidden' }}>
      <Box sx={{ p: 2, display: 'grid', gap: 2 }}>
        {toSend}
        {ordered}
      </Box>
      <Box sx={{ p: 2, borderTop: `1px solid ${colors.line}`, bgcolor: colors.bg, display: 'grid', gap: 1.5 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Typography sx={{ fontWeight: 800 }}>Total de la table</Typography>
          <Typography variant="h5" component="p">{money((order?.total ?? 0) + cartTotal)}</Typography>
        </Box>
        {order && (
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button variant="outlined" startIcon={<ReceiptIcon />} onClick={() => setBillOpen(true)} sx={{ flexGrow: 1 }}>Voir l'addition</Button>
            <Button color="error" onClick={() => setCancelOpen(true)}>Annuler la commande</Button>
          </Box>
        )}
      </Box>
    </Card>
  );

  const table = tableQ.data;
  return (
    <>
      <Button component={RouterLink} to="/tables" startIcon={<ArrowBackIcon />} sx={{ mb: 1 }}>Toutes les tables</Button>
      <PageHeader
        title={table?.label ?? 'Table'}
        subtitle={table ? `${table.seats} couvert${table.seats > 1 ? 's' : ''}${order ? ` · Serveur : ${order.serverName}` : ''}` : undefined}
      />
      <ErrorBanner message={tableQ.error ?? dishesQ.error} />

      {wide ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(360px, 1fr)', gap: 3, alignItems: 'start' }}>
          {menuPanel}
          <Box sx={{ position: 'sticky', top: 16 }}>{orderPanel}</Box>
        </Box>
      ) : (
        <>
          <Tabs value={tab} onChange={(_, v: number) => setTab(v)} variant="fullWidth" sx={{ mb: 2, borderBottom: `1px solid ${colors.line}` }}>
            <Tab label="Carte" sx={{ minHeight: 48 }} />
            <Tab label={<Badge badgeContent={cartCount} color="secondary" sx={{ '& .MuiBadge-badge': { right: -14 } }}>Commande</Badge>} sx={{ minHeight: 48 }} />
          </Tabs>
          {tab === 0 ? menuPanel : orderPanel}
          {cartCount > 0 && <Box sx={{ height: 80 }} aria-hidden />}
          {cartCount > 0 && (
            <Box sx={{ position: 'fixed', left: 16, right: 16, bottom: `calc(${NAV_SPACE} + 4px)`, zIndex: 10 }}>
              {tab === 0 ? (
                <Button variant="contained" size="large" fullWidth onClick={() => setTab(1)} sx={{ boxShadow: 4 }}>
                  Voir la commande · {cartCount} plat{cartCount > 1 ? 's' : ''} · {money(cartTotal)}
                </Button>
              ) : (
                <Button variant="contained" size="large" fullWidth startIcon={<SendIcon />} onClick={send} disabled={sending} sx={{ boxShadow: 4 }}>
                  {sendLabel} ({cartCount}) · {money(cartTotal)}
                </Button>
              )}
            </Box>
          )}
        </>
      )}

      <BillDialog
        orderId={order?.id ?? null} open={billOpen} onClose={() => setBillOpen(false)}
        onPaid={() => { setBillOpen(false); navigate('/tables'); }}
      />
      <ConfirmDialog
        open={cancelOpen} danger title="Annuler cette commande ?"
        message="Tous les plats seront retirés de la cuisine. Cette action est définitive."
        confirmLabel="Annuler la commande" onConfirm={cancelOrder} onClose={() => setCancelOpen(false)}
      />
    </>
  );
}
