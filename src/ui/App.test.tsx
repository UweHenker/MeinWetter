// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('zeigt den Titel MeinWetter', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'MeinWetter' })).toBeInTheDocument();
  });
});
