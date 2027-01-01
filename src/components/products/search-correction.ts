// Only compare the bounded set of visible suggestions, never scan the catalog.
export function correction(query: string, labels: string[]) {
  const term = query.trim().toLowerCase();
  if (term.length < 4 || term.length > 80) return;
  let best = term.length >= 7 ? 2 : 1;
  let match: string | undefined;
  for (const label of labels) {
    for (const word of [label, ...label.split(/[^\p{L}\p{N}]+/u)]) {
      const text = word.toLowerCase();
      if (text === term) return;
      if (
        !text ||
        text[0] !== term[0] ||
        Math.abs(text.length - term.length) > best
      )
        continue;
      let row = Array.from({ length: term.length + 1 }, (_, i) => i);
      for (let i = 0; i < text.length; i++) {
        const next = [i + 1];
        for (let j = 0; j < term.length; j++) {
          next.push(
            Math.min(
              next[j] + 1,
              row[j + 1] + 1,
              row[j] + Number(text[i] !== term[j]),
            ),
          );
        }
        row = next;
      }
      const distance = row[term.length];
      if (distance <= best) {
        best = distance - 1;
        match = word;
      }
    }
  }
  return match;
}
