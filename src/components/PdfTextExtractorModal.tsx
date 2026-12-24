import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { FixedCvFormData } from '../utils/pdfStructureParser';
import {
  PdfExtractorInitialSource,
  PdfTextExtractorPanel,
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
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="no-print fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 p-2 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Document Vault Forms Hub"
    >
      <PdfTextExtractorPanel
        variant="modal"
        initialSource={initialSource}
        onClose={onClose}
        userKey={userKey}
        onSaveCvToEmployee={onSaveCvToEmployee}
        onNavigateToOurEmployee={onNavigateToOurEmployee}
      />
    </div>,
    document.body,
  );
}
