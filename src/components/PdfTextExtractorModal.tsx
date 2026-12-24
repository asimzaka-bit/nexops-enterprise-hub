import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { FixedCvFormData } from '../utils/pdfStructureParser';
import {
  PdfExtractorInitialSource,
  PdfTextExtractorPanel,
  type PdfWindowState,
} from './PdfTextExtractorPanel';

export type { PdfExtractorInitialSource };

interface PdfTextExtractorModalProps {
  open: boolean;
  initialSource?: PdfExtractorInitialSource | null;
  onClose: () => void;
  userKey?: string;
  onSaveCvToEmployee?: (data: FixedCvFormData) => { employeeId: string; name: string } | null;
  onNavigateToOurEmployee?: () => void;
}

export function PdfTextExtractorModal({
  open,
  initialSource,
  onClose,
  userKey,
  onSaveCvToEmployee,
  onNavigateToOurEmployee,
}: PdfTextExtractorModalProps) {
  const [windowState, setWindowState] = useState<PdfWindowState>('restored');

  // Reset to centered framed window each time the modal opens
  useEffect(() => {
    if (open) {
      setWindowState('restored');
    }
  }, [open]);

  // Only allow Escape to close when NOT minimized (and restore down first if maximized)
  useEffect(() => {
    if (!open || windowState === 'minimized') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (windowState === 'maximized') {
          setWindowState('restored');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, windowState, onClose]);

  if (!open) return null;

  const isMinimized = windowState === 'minimized';
  const isMaximized = windowState === 'maximized';

  return createPortal(
    <div
      className={
        isMinimized
          ? 'contents'
          : isMaximized
            ? 'no-print fixed inset-0 z-[75] flex bg-slate-950/70'
            : 'no-print fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-2 backdrop-blur-xs sm:p-4'
      }
      role={isMinimized ? undefined : 'dialog'}
      aria-modal={isMinimized ? undefined : 'true'}
      aria-label={isMinimized ? undefined : 'Document Vault Forms Hub'}
    >
      <PdfTextExtractorPanel
        variant="modal"
        initialSource={initialSource}
        onClose={() => {
          setWindowState('restored');
          onClose();
        }}
        userKey={userKey}
        onSaveCvToEmployee={onSaveCvToEmployee}
        onNavigateToOurEmployee={onNavigateToOurEmployee}
        windowState={windowState}
        onWindowStateChange={setWindowState}
      />
    </div>,
    document.body,
  );
}
