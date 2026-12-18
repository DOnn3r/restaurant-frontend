import { useState } from 'react';
import { Button } from '@mui/material';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import { enablePush, pushSupported } from '../push';
import { useToast } from '../toast';

const KEY = 'push';
const isOn = () => pushSupported && typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem(KEY) === 'on';

/** Active les notifications de l'appareil (un clic est obligatoire). Caché si le navigateur ne sait pas (pas de HTTPS…). */
export default function NotificationSwitch({ light = false, fullWidth = false }: { light?: boolean; fullWidth?: boolean }) {
  const notify = useToast();
  const [on, setOn] = useState(isOn);
  const [busy, setBusy] = useState(false);
  if (!pushSupported) return null;

  const click = async () => {
    if (on) {
      notify('Les notifications restent actives. Pour les couper, utilisez les réglages du navigateur.', 'info');
      return;
    }
    setBusy(true);
    try {
      await enablePush();
      localStorage.setItem(KEY, 'on');
      setOn(true);
      notify('Notifications activées sur cet appareil');
    } catch {
      notify('Activation impossible : autorisez les notifications pour ce site dans le navigateur.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button onClick={click} disabled={busy} fullWidth={fullWidth} aria-pressed={on}
            startIcon={on ? <NotificationsActiveIcon /> : <NotificationsNoneIcon />}
            variant={light ? 'outlined' : 'outlined'}
            sx={light ? { color: '#fff', borderColor: 'rgba(255,255,255,.35)', justifyContent: 'flex-start', '&:hover': { borderColor: '#fff' } } : { justifyContent: 'flex-start' }}>
      {on ? 'Notifications activées' : 'Activer les notifications'}
    </Button>
  );
}
