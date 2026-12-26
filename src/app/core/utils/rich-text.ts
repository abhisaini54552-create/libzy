import { RichBlock, RichSegment } from '../models';

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`)/g;

/** Splits a line into plain, **bold** and `code` segments. */
export function parseInline(line: string): RichSegment[] {
  return line
    .split(INLINE)
    .filter((part) => part.length > 0)
    .map((part) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return { text: part.slice(2, -2), bold: true };
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return { text: part.slice(1, -1), code: true };
      return { text: part };
    });
}

/**
 * Turns a small Markdown subset (headings, bullet and numbered lists, paragraphs,
 * bold, inline code) into blocks rendered by Angular templates. No HTML is ever
 * produced, so replies cannot inject markup.
 */
export function parseRichText(content: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  let paragraph: string[] = [];

  const flushParagraph = (): void => {
    if (paragraph.length) {
      blocks.push({ kind: 'paragraph', segments: parseInline(paragraph.join(' ')) });
      paragraph = [];
    }
  };
  const pushItem = (kind: 'bullets' | 'numbered', text: string): void => {
    flushParagraph();
    const last = blocks.at(-1);
    if (last && last.kind === kind) last.items.push(parseInline(text));
    else blocks.push({ kind, items: [parseInline(text)] });
  };

  for (const raw of content.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      continue;
    }
    const heading = /^#{1,4}\s+(.*)$/.exec(line);
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      blocks.push({ kind: 'heading', segments: parseInline(heading[1]) });
    } else if (bullet) {
      pushItem('bullets', bullet[1]);
    } else if (numbered) {
      pushItem('numbered', numbered[1]);
    } else {
      paragraph.push(line);
    }
  }
  flushParagraph();
  return blocks;
}
