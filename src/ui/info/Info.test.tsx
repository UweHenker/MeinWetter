// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Info } from './Info';

afterEach(cleanup);

describe('Info-Seite (MW-14)', () => {
  it('zeigt Version, Commit, Quellenangaben und Datenschutz', () => {
    render(<Info />);
    expect(screen.getByTestId('version')).toHaveTextContent(/\S/);
    expect(screen.getByTestId('commit')).toHaveTextContent(/\S/);
    expect(screen.getByTestId('quellen')).toHaveTextContent('CC BY 4.0');
    expect(screen.getByTestId('quellen')).toHaveTextContent('Deutscher Wetterdienst');
    expect(screen.getByTestId('datenschutz')).toHaveTextContent('bleiben auf diesem Gerät');
  });
});
