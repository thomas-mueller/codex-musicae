export interface DynamicNames {
  readonly file: string;
  readonly pattern: RegExp;
  readonly namespaces: readonly string[];
}

export function findTranslationProblems(input: { sources: Readonly<Record<string, string>>; languages: Readonly<Record<string, object>>; root: string; dynamic?: readonly DynamicNames[] }): string[];
