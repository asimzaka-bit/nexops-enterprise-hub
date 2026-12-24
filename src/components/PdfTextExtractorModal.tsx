import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  PdfExtractorInitialSource,
  PdfTextExtractorPanel,
} from './PdfTextExtractorPanel';

export type { PdfExtractorInitialSource };

interface PdfTextExtractorModalProps {
  open: boolean;
  initialSource?: PdfExtractorInitialSource | null;
  onClose: () => void;
}

export function PdfTextExtractorModal({
  open,
  initialSource,
  onClose,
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
      aria-label="PDF Text Extractor"
    >
      <PdfTextExtractorPanel
        variant="modal"
        initialSource={initialSource}
        onClose={onClose}
      />
    </div>,
    document.body,
  );
}
