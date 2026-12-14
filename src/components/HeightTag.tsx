import { formatHeight } from '../data/attributes';
import { useCardAttributes } from '../utils/cardAttributes';

/** "6'9" · 250 lb" for a card, once the attribute data has loaded. */
export function HeightTag({ cardId, withWeight = true, className = '' }: { cardId: string; withWeight?: boolean; className?: string }) {
  const attributesFor = useCardAttributes();
  const a = attributesFor(cardId);
  const h = formatHeight(a?.heightIn);
  if (!h) return null;
  return (
    <span className={className} data-testid="card-height">
      {h}
      {withWeight && a?.weightLb ? ` · ${a.weightLb} lb` : ''}
    </span>
  );
}
