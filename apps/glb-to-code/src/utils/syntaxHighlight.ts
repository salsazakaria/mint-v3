export interface HighlightToken {
  text: string;
  className: string;
}

const TS_KEYWORDS = new Set([
  'import',
  'from',
  'export',
  'function',
  'const',
  'let',
  'return',
  'type',
  'as',
  'unknown',
  'if',
  'new',
  'instanceof',
  'true',
  'false',
  'null',
  'undefined',
]);

/**
 * Lightweight zero-dependency syntax tokenizer styled strictly in Mint's
 * monochrome ink-to-white tonal hierarchy (no off-brand rainbow colors).
 */
export function highlightLine(
  line: string,
  language: 'tsx' | 'ts' | 'json'
): HighlightToken[] {
  if (!line) return [{ text: ' ', className: 'text-muted' }];

  if (language === 'json') {
    return tokenizeJsonLine(line);
  }
  return tokenizeTsLine(line);
}

function tokenizeJsonLine(line: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const regex =
    /("(?:\\.|[^"\\])*")(\s*:)?|(\b(?:true|false|null)\b)|(-?\d+(?:\.\d+)?)|([{}\[\],:])/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        text: line.slice(lastIndex, match.index),
        className: 'text-dim',
      });
    }

    if (match[1] !== undefined) {
      if (match[2] !== undefined) {
        // Property key
        tokens.push({ text: match[1], className: 'text-white' });
        tokens.push({ text: match[2], className: 'text-dim' });
      } else {
        // String value
        tokens.push({ text: match[1], className: 'text-light' });
      }
    } else if (match[3] !== undefined) {
      tokens.push({ text: match[3], className: 'text-muted italic' });
    } else if (match[4] !== undefined) {
      tokens.push({ text: match[4], className: 'text-light' });
    } else if (match[5] !== undefined) {
      tokens.push({ text: match[5], className: 'text-dim' });
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), className: 'text-muted' });
  }

  return tokens;
}

function tokenizeTsLine(line: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  // Match comments, JSX comments, strings, JSX tags, numbers, identifiers
  const regex =
    /(\/\/.*$|\/\*.*?\*\/|\{\/\*.*?\*\/\})|('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|(<\/?[A-Za-z][A-Za-z0-9]*|\/>|>)|(\b-?\d+(?:\.\d+)?\b)|(\b[A-Za-z_$][A-Za-z0-9_$]*\b)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        text: line.slice(lastIndex, match.index),
        className: 'text-dim',
      });
    }

    if (match[1] !== undefined) {
      // Comment
      tokens.push({ text: match[1], className: 'text-dim italic' });
    } else if (match[2] !== undefined) {
      // String literal
      tokens.push({ text: match[2], className: 'text-light' });
    } else if (match[3] !== undefined) {
      // JSX tag / closing angle
      tokens.push({ text: match[3], className: 'text-white' });
    } else if (match[4] !== undefined) {
      // Number
      tokens.push({ text: match[4], className: 'text-light' });
    } else if (match[5] !== undefined) {
      const word = match[5];
      if (TS_KEYWORDS.has(word)) {
        tokens.push({ text: word, className: 'text-muted' });
      } else if (/^[A-Z]/.test(word)) {
        // Type / Component / THREE
        tokens.push({ text: word, className: 'text-white' });
      } else {
        tokens.push({ text: word, className: 'text-light' });
      }
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), className: 'text-dim' });
  }

  return tokens;
}
