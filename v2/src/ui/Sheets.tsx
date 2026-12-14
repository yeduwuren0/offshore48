import { useEffect, useState } from 'preact/hooks';
import { COPY, tx } from '../i18n/dict';
import { lang, sheet } from '../application/state';
import { SmartPlannerContent } from './SmartPlannerSheet';
import { JournalSheetContent } from './JournalSheet';
import { CostSheetContent } from './sheets/CostSheet';
import { ChecklistSheetContent } from './sheets/ChecklistSheet';
import { DriverCardSheetContent } from './sheets/DriverCardSheet';
import { PassStudioSheetContent } from './sheets/PassStudioSheet';
import { TideSheetContent } from './sheets/TideSheet';
import { TripSettingsContent } from './sheets/TripSettingsSheet';
import { PhotosSheetContent, PhotoLightbox } from './sheets/PhotosSheet';

export { PhotoLightbox };

export function Sheets({
  onJumpStop,
  onFitRoute,
  onReplayTrip,
}: {
  onJumpStop: (id: string) => void;
  onFitRoute?: () => void;
  onReplayTrip?: () => void;
}) {
  const signalActive = sheet.value;
  const [rendered, setRendered] = useState(signalActive);
  const L = lang.value;
  const [bigCard, setBigCard] = useState(false);

  useEffect(() => {
    if (signalActive) {
      setRendered(signalActive);
    } else if (rendered) {
      const t = window.setTimeout(() => {
        setRendered(null);
      }, 170);
      return () => window.clearTimeout(t);
    }
  }, [signalActive, rendered]);

  const active = signalActive || rendered;
  const closing = !signalActive && !!rendered;
  if (!active) return null;

  const close = () => {
    setBigCard(false);
    sheet.value = null;
  };

  return (
    <div class={`sheet-backdrop ${closing ? 'is-closing' : ''}`} onClick={(e) => e.target === e.currentTarget && close()}>
      <div
        id="sheet"
        class={`sheet ${closing ? 'is-closing' : ''} ${bigCard && active === 'card' ? 'dcard-big' : ''} ${active === 'pass' || active === 'postcard' || active === 'smart' || active === 'journal' ? 'sheet-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheetTitle"
      >
        <button type="button" class="sheet-close" onClick={close} aria-label={tx(L, COPY.close)}>
          ×
        </button>

        {active === 'cost' && <CostSheetContent />}
        {active === 'tide' && <TideSheetContent />}
        {active === 'settings' && <TripSettingsContent />}
        {active === 'smart' && <SmartPlannerContent onApplied={onFitRoute} />}
        {active === 'journal' && <JournalSheetContent onJumpStop={onJumpStop} onReplayTrip={() => onReplayTrip?.()} />}
        {active === 'check' && <ChecklistSheetContent onJumpStop={onJumpStop} onClose={close} />}
        {active === 'photos' && <PhotosSheetContent />}
        {active === 'card' && (
          <DriverCardSheetContent bigCard={bigCard} onToggleBig={() => setBigCard(!bigCard)} onClose={close} />
        )}
        {(active === 'pass' || active === 'postcard') && <PassStudioSheetContent />}
      </div>
    </div>
  );
}
