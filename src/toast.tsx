import { createContext, ReactNode, useCallback, useContext, useState } from 'react';
import { Alert, Button, Snackbar } from '@mui/material';

type Severity = 'success' | 'error' | 'info';
export interface ToastAction { label: string; onClick: () => void }
type Notify = (message: string, severity?: Severity, action?: ToastAction) => void;
const Ctx = createContext<Notify>(() => undefined);

export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; severity: Severity; action?: ToastAction } | null>(null);
  const notify = useCallback<Notify>((message, severity = 'success', action) => setToast({ message, severity, action }), []);

  return (
    <Ctx.Provider value={notify}>
      {children}
      <Snackbar
        open={toast !== null}
        // Un message avec « Annuler » reste assez longtemps pour avoir le temps de toucher le bouton.
        autoHideDuration={toast?.severity === 'error' || toast?.action ? 7000 : 3500}
        onClose={(_, reason) => { if (reason !== 'clickaway') setToast(null); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 'calc(104px + env(safe-area-inset-bottom)) !important', md: '24px !important' } }}
      >
        <Alert
          severity={toast?.severity ?? 'success'} variant="filled" sx={{ width: '100%', alignItems: 'center' }}
          onClose={toast?.action ? undefined : () => setToast(null)}
          action={toast?.action ? (
            <Button color="inherit" size="small" sx={{ fontWeight: 800, minHeight: 44, border: '1px solid rgba(255,255,255,.6)' }}
                    onClick={() => { toast.action?.onClick(); setToast(null); }}>
              {toast.action.label}
            </Button>
          ) : undefined}
        >
          {toast?.message}
        </Alert>
      </Snackbar>
    </Ctx.Provider>
  );
}
