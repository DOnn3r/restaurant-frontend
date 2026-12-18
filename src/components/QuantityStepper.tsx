import { Box, IconButton, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import { colors } from '../theme';

interface Props {
  value: number;
  onChange: (next: number) => void;
  label: string;
  min?: number;
  max?: number;
  disabled?: boolean;
}

/** − / quantité / + avec des cibles de 44 px (tactile). */
export default function QuantityStepper({ value, onChange, label, min = 1, max = 99, disabled }: Props) {
  return (
    <Box role="group" aria-label={`Quantité : ${label}`}
         sx={{ display: 'inline-flex', alignItems: 'center', border: '1px solid #8A918B', borderRadius: 2, bgcolor: '#fff', flexShrink: 0 }}>
      <IconButton onClick={() => onChange(value - 1)} disabled={disabled || value <= min} aria-label={`Retirer un ${label}`}
                  sx={{ width: 44, height: 44, borderRadius: 2 }}><RemoveIcon /></IconButton>
      <Typography component="span" aria-live="polite" sx={{ minWidth: 30, textAlign: 'center', fontWeight: 800, color: colors.black }}>{value}</Typography>
      <IconButton onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label={`Ajouter un ${label}`}
                  sx={{ width: 44, height: 44, borderRadius: 2 }}><AddIcon /></IconButton>
    </Box>
  );
}
