import { useId } from 'react';
import { ButtonLink } from '#/shared/ui/ButtonLink';
import type { HowtoCard } from '#/widgets/assistant-panel/types/howto';
import type { PanelWords } from '#/widgets/assistant-panel/types/words';
import styles from '#/widgets/assistant-panel/ui/Howto/Howto.module.css';

function Card({ card, words }: { card: HowtoCard; words: PanelWords }) {
  const headingId = useId();
  return (
    <div className={styles.card} role="group" aria-labelledby={headingId} data-howto={card.id}>
      <h4 id={headingId} className={styles.heading}>
        {card.heading}
      </h4>
      {card.steps.length === 0 ? null : (
        <ol className={styles.steps} aria-labelledby={headingId}>
          {card.steps.map((segments, step) => (
            <li key={`${card.id}:${String(step)}`} className={styles.step}>
              {segments.map((segment, index) =>
                segment.control ? (
                  <strong key={`${String(index)}:control`} className={styles.control}>
                    {segment.text}
                  </strong>
                ) : (
                  <span key={`${String(index)}:text`}>{segment.text}</span>
                ),
              )}
            </li>
          ))}
        </ol>
      )}
      <p className={styles.note}>{card.note}</p>
      {card.prepared === null ? null : <p className={styles.note}>{card.prepared}</p>}
      <p className={styles.reason}>
        <span className={styles.reasonLabel}>{words.howtoReasonLabel}:</span> {card.reason}
      </p>
      {card.href === null ? null : (
        <div className={styles.actions}>
          <ButtonLink href={card.href}>{card.openLabel}</ButtonLink>
        </div>
      )}
    </div>
  );
}

// The console steps for a change the assistant does not make: a numbered list
// with each control named as the console shows it, what is needed, why the
// assistant leaves it to the person, and a button to the page the steps start
// from. Drawn from the tool's result, so the words are the server's.
export function Howto({ cards, words }: { cards: readonly HowtoCard[]; words: PanelWords }) {
  return (
    <div className={styles.howto}>
      {cards.map((card) => (
        <Card key={card.id} card={card} words={words} />
      ))}
    </div>
  );
}
