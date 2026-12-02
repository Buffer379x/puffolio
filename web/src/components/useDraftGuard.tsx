import { useState } from 'react';
import { useDirty } from '../app/state';
import { Confirm } from '../ui/overlays';
/**
 * The one draft guard: closing with unsaved input asks "Änderungen verwerfen?", and app
 * navigation or unload ask through the same semantic dirty state.
 */
export function useDraftGuard(dirty: boolean, onClose: () => void) {
  const [confirm, setConfirm] = useState(false);
  useDirty(dirty);
  return {
    close: () => (dirty ? setConfirm(true) : onClose()),
    confirmation: confirm ? (
      <Confirm
        title="Änderungen verwerfen?"
        action="Verwerfen"
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          onClose();
        }}
      >
        <p>Deine Eingaben in diesem Formular gehen verloren.</p>
      </Confirm>
    ) : null,
  };
}
