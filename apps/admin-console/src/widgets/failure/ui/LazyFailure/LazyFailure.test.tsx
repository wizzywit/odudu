import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LazyRootFailure } from '#/widgets/failure/ui/LazyFailure';
import { axeInBothThemes } from '#/testing/axeInBothThemes';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('draws the failure screen once its chunk arrives', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubEnv('DEV', false);
  render(<LazyRootFailure error={new Error('x')} route="/$tenant" />);
  expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeVisible();
});

it('passes axe in both themes', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(
    await axeInBothThemes(
      () => <LazyRootFailure error={new Error('x')} route="/" />,
      () => screen.findByRole('heading', { name: 'Something went wrong' }),
    ),
  ).toEqual({ light: [], dark: [] });
});
