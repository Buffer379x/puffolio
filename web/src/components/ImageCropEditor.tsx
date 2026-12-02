import { useState, useRef, useEffect, type CSSProperties } from 'react';
import type { Media, Crop } from '../app/types';
import { api } from '../app/api';
import { useAction } from '../app/state';
import { cropAt, cropPosition } from './cropGeometry';
import { Button } from '../ui/controls';
import { Notice } from '../ui/display';
import { Dialog } from '../ui/overlays';
/**
 * "Bildausschnitt": a square of the photo. Drag the photo or use the three sliders (they
 * also work with the arrow keys); the server cuts the frame. A cancelled or closed dialog
 * never applies a crop that was still on its way.
 */
export function ImageCropEditor({
  media,
  onCancel,
  onAccept,
}: {
  media: Media;
  onCancel: () => void;
  onAccept: (m: Media) => void;
}) {
  const [position, setPosition] = useState(() =>
    media.crop ? cropPosition(media.width, media.height, media.crop) : { zoom: 1, x: 50, y: 50 },
  );
  const [drag, setDrag] = useState<{ x: number; y: number; startX: number; startY: number }>();
  const [maxZoom] = useState(() =>
    Math.max(5, media.crop ? cropPosition(media.width, media.height, media.crop).zoom : 5),
  );
  const area = useRef<HTMLDivElement>(null);
  const active = useRef(true);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      pending.current?.abort();
    };
  }, []);
  const cancel = () => {
    active.current = false;
    pending.current?.abort();
    onCancel();
  };
  const a = useAction();
  const crop: Crop = cropAt(media.width, media.height, position.zoom, position.x, position.y);
  const style = {
    '--crop-width': `${100 / crop.width}%`,
    '--crop-height': `${100 / crop.height}%`,
    '--crop-left': `${(-crop.x / crop.width) * 100}%`,
    '--crop-top': `${(-crop.y / crop.height) * 100}%`,
  } as CSSProperties;
  return (
    <Dialog
      title="Bildausschnitt"
      size="md"
      className="crop-dialog"
      onClose={cancel}
      footer={
        <>
          <Button onClick={cancel}>Abbrechen</Button>
          <Button
            variant="primary"
            loading={a.busy}
            onClick={() => {
              if (a.busy) return;
              void a.run(async () => {
                const controller = new AbortController();
                pending.current = controller;
                const saved = await api<Media>(
                  '/media/' + media.id + '/crop',
                  'POST',
                  crop,
                  controller.signal,
                );
                if (active.current && !controller.signal.aborted) onAccept(saved);
              });
            }}
          >
            Ausschnitt übernehmen
          </Button>
        </>
      }
    >
      {a.error ? (
        <Notice tone="danger" title="Ausschnitt nicht übernommen">
          {a.error instanceof Error ? a.error.message : 'Anfrage fehlgeschlagen.'} Erneut
          versuchen.
        </Notice>
      ) : null}
      <div
        className={'crop ' + (drag ? 'crop--dragging' : '')}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag({ x: position.x, y: position.y, startX: e.clientX, startY: e.clientY });
        }}
        onPointerMove={(e) => {
          if (!drag || !area.current) return;
          const r = area.current.getBoundingClientRect();
          const dx =
            (((e.clientX - drag.startX) / r.width) * 100 * crop.width) /
            Math.max(0.001, 1 - crop.width);
          const dy =
            (((e.clientY - drag.startY) / r.height) * 100 * crop.height) /
            Math.max(0.001, 1 - crop.height);
          setPosition({
            ...position,
            x: Math.max(0, Math.min(100, drag.x - dx)),
            y: Math.max(0, Math.min(100, drag.y - dy)),
          });
        }}
        onPointerUp={() => setDrag(undefined)}
        onPointerCancel={() => setDrag(undefined)}
      >
        <div className="crop__area" ref={area} style={style}>
          <img draggable={false} src={media.masterUrl} alt="Bildausschnitt verschieben" />
          <span className="crop__frame" aria-hidden="true" />
        </div>
      </div>
      <div className="crop__controls">
        {(
          [
            ['zoom', 'Zoom', 1, maxZoom, 0.01],
            ['x', 'Horizontal', 0, 100, 0.1],
            ['y', 'Vertikal', 0, 100, 0.1],
          ] as const
        ).map(([key, label, min, max, step]) => (
          <label key={key} className="crop__control">
            <span className="field__label">{label}</span>
            <input
              aria-label={label}
              type="range"
              min={min}
              max={max}
              step={step}
              value={position[key]}
              onChange={(e) => setPosition({ ...position, [key]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <p className="field__hint">
        Bild ziehen, um den Ausschnitt zu verschieben. Mit den Reglern geht es auch per
        Pfeiltasten.
      </p>
    </Dialog>
  );
}
