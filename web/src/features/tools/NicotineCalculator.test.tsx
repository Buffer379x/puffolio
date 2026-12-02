import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, it, expect } from 'vitest';
import { NicotineCalculator } from './NicotineCalculator';
afterEach(cleanup);
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
it('calculates while typing and never keeps a result of older input', () => {
  render(<NicotineCalculator />);
  expect(screen.getByText('Noch kein Ergebnis')).toBeInTheDocument();
  fill('Flaschenmenge', '120');
  fill('Aroma', '10');
  fill('Nikotinshots', '20');
  fill('Stärke der Shots', '20');
  const status = screen.getByRole('status');
  expect(status).toHaveTextContent('Base hinzufügen90ml');
  expect(status).toHaveTextContent('Nikotinstärke3,333mg/ml');
  fill('Stärke der Shots', '18');
  expect(status).toHaveTextContent('Nikotinstärke3mg/ml');
  expect(status).not.toHaveTextContent('3,333');
});
it('names the fields that overflow the bottle and shows no result', () => {
  render(<NicotineCalculator />);
  fill('Flaschenmenge', '100');
  fill('Nikotinshots', '110');
  fill('Stärke der Shots', '20');
  expect(screen.getByLabelText('Nikotinshots')).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByLabelText('Nikotinshots')).toHaveAccessibleDescription(
    'Aroma und Nikotinshots überschreiten die Flaschenmenge.',
  );
  expect(screen.queryByText('Base hinzufügen')).not.toBeInTheDocument();
  fill('Nikotinshots', '100');
  expect(screen.getByRole('status')).toHaveTextContent('Base hinzufügen0ml');
});
it('asks for the shot strength instead of marking an untouched field', () => {
  render(<NicotineCalculator />);
  fill('Flaschenmenge', '60');
  fill('Nikotinshots', '10');
  expect(screen.getByText('Stärke der Shots eingeben.')).toBeInTheDocument();
});
