import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { CURRENCY_SWITCHABLE, CurrencyChoice, setCurrency } from '../config';
import { useCurrency } from '../hooks';

/** Choix de la devise d'affichage et de saisie : Ariary (Ar) ou Franc malgache (Fmg, 1 Ar = 5 Fmg). */
export default function CurrencySwitch({ dark = false, fullWidth = false }: { dark?: boolean; fullWidth?: boolean }) {
  const currency = useCurrency();
  if (!CURRENCY_SWITCHABLE) return null;
  const light = dark ? { color: 'rgba(255,255,255,.85)', borderColor: 'rgba(255,255,255,.3)' } : {};
  return (
    <ToggleButtonGroup
      exclusive size="small" fullWidth={fullWidth} value={currency} aria-label="Devise des montants"
      onChange={(_, v: CurrencyChoice | null) => v && setCurrency(v)}
    >
      {(['MGA', 'FMG'] as const).map((c) => (
        <ToggleButton
          key={c} value={c} aria-label={c === 'MGA' ? 'Ariary' : 'Franc malgache'}
          sx={{
            minHeight: 44, px: 2, fontWeight: 800, ...light,
            '&.Mui-selected, &.Mui-selected:hover': dark ? { bgcolor: '#35604A', color: '#fff' } : undefined,
          }}
        >
          {currency === c ? '✓ ' : ''}{c === 'MGA' ? 'Ariary' : 'Fmg'}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}