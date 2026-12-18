import { Chip } from '@mui/material';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import LocalFireDepartmentIcon from '@mui/icons-material/LocalFireDepartment';
import RoomServiceIcon from '@mui/icons-material/RoomService';
import CheckIcon from '@mui/icons-material/Check';
import { colors } from '../theme';
import { ItemStatus } from '../types';

const MAP: Record<ItemStatus, { label: string; icon: JSX.Element; sx: object }> = {
  PENDING: { label: 'En attente', icon: <HourglassEmptyIcon />, sx: { bgcolor: '#fff', border: `1px solid ${colors.line}`, color: colors.muted } },
  PREPARING: { label: 'En préparation', icon: <LocalFireDepartmentIcon />, sx: { bgcolor: colors.greenSoft, color: colors.greenDark } },
  READY: { label: 'Prête à servir', icon: <RoomServiceIcon />, sx: { bgcolor: colors.cassis, color: '#fff' } },
  SERVED: { label: 'Servi', icon: <CheckIcon />, sx: { bgcolor: '#ECEEEC', color: colors.muted } },
};

/** `kitchen={false}` : plat servi directement, il n'attend pas la cuisine (« Sans cuisine · à servir »). */
export default function StatusChip({ status, kitchen = true }: { status: ItemStatus; kitchen?: boolean }) {
  const base = MAP[status];
  const noKitchen = !kitchen && status === 'PENDING';
  return (
    <Chip
      size="small" icon={base.icon} label={noKitchen ? 'Sans cuisine · à servir' : base.label}
      sx={noKitchen ? { bgcolor: '#fff', border: `1px solid ${colors.muted}`, color: colors.muted, '& .MuiChip-icon': { color: 'inherit' } }
                    : { ...base.sx, '& .MuiChip-icon': { color: 'inherit' } }}
    />
  );
}
