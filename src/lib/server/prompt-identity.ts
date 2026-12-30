import type { PromptConfig } from '../products/prompts';
import { version } from './catalog-content';

// Assign the same key on read and during inventory. The next editor save persists it.
export function identifyPrompts(config: PromptConfig) {
  const seen = new Map<string, number>();
  return {
    ...config,
    items: config.items.map(item => {
      const key = version([item.kind, item.target]);
      const occurrence = seen.get(key) ?? 0;
      seen.set(key, occurrence + 1);
      return { ...item, id: item.id ?? version([key, occurrence]) };
    }),
  };
}
