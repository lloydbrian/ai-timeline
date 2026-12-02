/**
 * D16 and ADR-002: a production build must not ship a placeholder. The privacy
 * page's contact is typed at deploy time (runbook R5), so the source page holds
 * "[CONTACT]" until the production build fills it in; log retention is fixed at
 * 90 days (D18). This finds "[CONTACT]", and any other bracketed upper-case token
 * of the same kind, such as "[DATE]", in built files.
 */
export interface Placeholder {
  token: string;
  line: number;
}

const PATTERNS: RegExp[] = [
  /\[[A-Z][A-Z0-9_]{2,}\]/g, // [CONTACT], [RETENTION], [DATE], [PRIVACY_CONTACT]
  /\bREPLACE_ME\b/g,
  /\{\{\s*[A-Za-z_][A-Za-z0-9_.]*\s*\}\}/g, // {{ contact }} left by a template
];

export function findPlaceholders(text: string): Placeholder[] {
  const found: Placeholder[] = [];
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    for (const pattern of PATTERNS) {
      for (const m of line.matchAll(pattern)) found.push({ token: m[0], line: i + 1 });
    }
  });
  return found;
}

/** The file types a built site holds text in. */
export const SCANNED_EXTENSIONS = ['.html', '.json', '.txt', '.xml', '.js', '.css', '.webmanifest'];
