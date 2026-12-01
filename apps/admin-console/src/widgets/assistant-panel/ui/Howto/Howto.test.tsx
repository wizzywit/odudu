import { render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { axeInBothThemes } from '#/testing/axeInBothThemes';
import { PANEL_WORDING } from '#/widgets/assistant-panel/services/wording';
import type { HowtoCard } from '#/widgets/assistant-panel/types/howto';
import { Howto } from '#/widgets/assistant-panel/ui/Howto';

const CARD: HowtoCard = {
  id: 'sessions.end-all',
  heading: 'Sessions',
  steps: [
    [
      { text: 'Open ', control: false },
      { text: 'Sessions', control: true },
      { text: ' in the menu.', control: false },
    ],
    [
      { text: 'Choose ', control: false },
      { text: 'End every session', control: true },
      { text: '.', control: false },
    ],
    [{ text: 'Confirm.', control: false }],
  ],
  note: 'You need the manage-sessions capability.',
  reason: 'The route cannot spare the approver’s own session.',
  prepared: null,
  href: '/console/demo/sessions',
  openLabel: 'Open Sessions',
};

function draw(cards: HowtoCard[]) {
  return render(<Howto cards={cards} words={PANEL_WORDING} />);
}

it('draws the steps as a numbered list, each control named as the console shows it', () => {
  draw([CARD]);
  const list = screen.getByRole('list', { name: 'Sessions' });
  expect(list.tagName).toBe('OL');
  const items = within(list).getAllByRole('listitem');
  expect(items).toHaveLength(3);
  expect(items[0]).toHaveTextContent('Open Sessions in the menu.');
  expect(within(items[1] ?? document.body).getByText('End every session').tagName).toBe('STRONG');
});

it('names what is needed and why the assistant does not do it', () => {
  draw([CARD]);
  expect(screen.getByText('You need the manage-sessions capability.')).toBeInTheDocument();
  expect(screen.getByText('Why the assistant does not do this:')).toBeInTheDocument();
  expect(screen.getByText(CARD.reason, { exact: false })).toBeInTheDocument();
});

it('opens the page the steps start from with a real link', () => {
  draw([CARD]);
  expect(screen.getByRole('link', { name: 'Open Sessions' })).toHaveAttribute(
    'href',
    '/console/demo/sessions',
  );
});

it('draws no button where there is no page, and says what was prepared where something was', () => {
  draw([{ ...CARD, href: null, prepared: 'Fill in: Host, Port.' }]);
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.getByText('Fill in: Host, Port.')).toBeInTheDocument();
});

it('draws a card for each record, each a group named by its heading', () => {
  draw([CARD, { ...CARD, id: 'subjects.delete', heading: 'Subjects' }]);
  expect(screen.getByRole('group', { name: 'Sessions' })).toBeInTheDocument();
  expect(screen.getByRole('group', { name: 'Subjects' })).toBeInTheDocument();
});

it('has no accessibility violations in either theme', async () => {
  expect(
    await axeInBothThemes(() => (
      <Howto cards={[CARD, { ...CARD, id: 'b', href: null }]} words={PANEL_WORDING} />
    )),
  ).toEqual({ light: [], dark: [] });
});

it('draws a card without steps or a button for a person who lacks the capability', () => {
  draw([{ ...CARD, heading: 'Not available to you', steps: [], href: null, openLabel: '' }]);
  expect(screen.queryByRole('list')).toBeNull();
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.getByText('Not available to you')).toBeInTheDocument();
});
