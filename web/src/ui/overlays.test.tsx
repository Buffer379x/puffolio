import { useEffect } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, expect, it } from 'vitest';
import { Dialog, ToastProvider, useToast } from './overlays';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(cleanup);

function Page() {
  const toast = useToast();
  useEffect(() => {
    // Like the detail: a write answers later and confirms with a toast.
    const t = setTimeout(() => toast({ message: 'Gespeichert', action: { label: 'Rückgängig', run: () => {} } }), 0);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <Dialog title="Detail" onClose={() => {}}>
      <p>Inhalt</p>
    </Dialog>
  );
}

it('puts the first toast inside a dialog that opened with the page, not behind it', async () => {
  render(
    <ToastProvider>
      <Page />
    </ToastProvider>,
  );
  const dialog = screen.getByRole('dialog', { name: 'Detail', hidden: true });
  const region = screen.getByRole('region', { name: 'Meldungen', hidden: true });
  // The message region sits in the top layer from the start, so it is never remounted.
  expect(dialog).toContainElement(region);
  const button = await screen.findByRole('button', { name: /Rückgängig/, hidden: true });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  expect(button.isConnected).toBe(true);
  expect(dialog).toContainElement(button);
});
