import { useEffect, useRef } from 'react';
import { CheckCircle2, Lock, ServerOff, ShieldCheck, X } from 'lucide-react';

interface PrivacyDialogProps {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
}

export function PrivacyDialog({ dialogRef }: PrivacyDialogProps) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    // Fallback light-dismiss for browsers without native <dialog closedby="any">
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const onDown = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && outside(e)) dialog.close();
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      return () => {
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }
  }, [dialogRef]);

  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  return (
    <dialog
      ref={dialogRef}
      id="privacy-dialog"
      aria-labelledby="privacy-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
      }}
    >
      <div className="dialog-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <ShieldCheck size={22} color="var(--success)" aria-hidden="true" />
          <h1 id="privacy-dialog-title">100% Local Privacy Guarantee</h1>
        </div>
        <form method="dialog">
          <button
            ref={closeBtnRef}
            type="submit"
            className="icon-btn"
            aria-label="Close privacy information"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </form>
      </div>
      <div className="dialog-body">
        <p style={{ margin: 0 }}>
          Unlike cloud PDF services, <strong>LocalPDF processes every file directly inside your browser</strong> using WebAssembly, HTML5 Canvas, and JavaScript. Your documents never leave your device.
        </p>

        <div className="privacy-point">
          <span className="privacy-point-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
            <ServerOff size={18} aria-hidden="true" />
          </span>
          <div>
            <h3>Zero Uploads &amp; Zero Backend</h3>
            <p>Hosted as a static site (perfect for GitHub Pages). There is no server, database, analytics tracker, or cloud storage bucket.</p>
          </div>
        </div>

        <div className="privacy-point">
          <span className="privacy-point-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
            <Lock size={18} aria-hidden="true" />
          </span>
          <div>
            <h3>Verify It Yourself</h3>
            <p>Open DevTools &rarr; Network tab while merging, redacting, or encrypting a PDF. Zero file bytes are transmitted over the network.</p>
          </div>
        </div>

        <div className="privacy-point">
          <span className="privacy-point-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
            <CheckCircle2 size={18} aria-hidden="true" />
          </span>
          <div>
            <h3>Self-Hosted OCR &amp; Strict CSP</h3>
            <p>Even the <strong>OCR PDF</strong> worker, WebAssembly core, and English language model are self-hosted with this site — zero CDNs. A strict Content Security Policy instructs your browser to block all outbound requests to third-party internet domains.</p>
          </div>
        </div>
      </div>
      <div className="dialog-footer">
        <form method="dialog">
          <button type="submit" className="btn-primary" autoFocus>
            Got it
          </button>
        </form>
      </div>
    </dialog>
  );
}
