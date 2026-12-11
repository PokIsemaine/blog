export type BibEntry = {
  type: string;
  key: string;
  fields: Record<string, string>;
};

/**
 * Parse the subset of BibTeX used by article reference files: entries with
 * braced, quoted or bare field values. `@comment`, `@preamble` and `@string`
 * blocks are skipped; value concatenation with `#` is supported.
 */
export function parseBibtex(source: string): BibEntry[] {
  const entries: BibEntry[] = [];
  let index = 0;

  const line = (at: number) => source.slice(0, at).split("\n").length;
  const fail = (at: number, message: string): never => {
    throw new Error(`line ${line(at)}: ${message}`);
  };

  function skipTrivia() {
    while (index < source.length) {
      if (/\s/.test(source[index])) {
        index++;
        continue;
      }
      if (source[index] === "%") {
        while (index < source.length && source[index] !== "\n") index++;
        continue;
      }
      break;
    }
  }

  function skipBalanced(open: string, close: string) {
    const start = index;
    let depth = 1;
    while (index < source.length) {
      const char = source[index++];
      if (char === "\\") {
        index++;
        continue;
      }
      if (char === open) depth++;
      else if (char === close && --depth === 0) return;
    }
    fail(start, `unterminated ${open}${close} block`);
  }

  function readBraced(): string {
    const start = index;
    index++;
    let depth = 1;
    let value = "";
    while (index < source.length) {
      const char = source[index++];
      if (char === "\\") {
        value += char;
        if (index < source.length) value += source[index++];
        continue;
      }
      if (char === "{") {
        depth++;
        value += char;
        continue;
      }
      if (char === "}") {
        if (--depth === 0) return value;
        value += char;
        continue;
      }
      value += char;
    }
    return fail(start, "unterminated braced value");
  }

  function readQuoted(): string {
    const start = index;
    index++;
    let value = "";
    while (index < source.length) {
      const char = source[index++];
      if (char === "\\") {
        value += char;
        if (index < source.length) value += source[index++];
        continue;
      }
      if (char === '"') return value;
      value += char;
    }
    return fail(start, "unterminated quoted value");
  }

  function readAtom(): string {
    skipTrivia();
    if (index >= source.length) fail(index, "missing field value");
    if (source[index] === "{") return readBraced();
    if (source[index] === '"') return readQuoted();
    const start = index;
    while (
      index < source.length &&
      !/[,}\)]/.test(source[index]) &&
      !/\s/.test(source[index])
    )
      index++;
    if (start === index) fail(index, "missing field value");
    return source.slice(start, index);
  }

  function readField(): string {
    let value = readAtom();
    for (;;) {
      skipTrivia();
      if (source[index] !== "#") return value;
      index++;
      value += readAtom();
    }
  }

  while (true) {
    skipTrivia();
    if (index >= source.length) break;
    const start = index;
    if (source[index] !== "@")
      fail(
        index,
        `expected "@" to start an entry, found ${JSON.stringify(source[index])}`,
      );
    index++;
    let type = "";
    while (index < source.length && /[A-Za-z]/.test(source[index]))
      type += source[index++];
    type = type.toLowerCase();
    if (!type) fail(start, "entry type is missing");
    skipTrivia();
    const opener = source[index];
    if (opener !== "{" && opener !== "(")
      fail(index, `expected "{" or "(" after @${type}`);
    const close = opener === "{" ? "}" : ")";
    index++;

    if (type === "comment" || type === "preamble" || type === "string") {
      skipBalanced(opener, close);
      continue;
    }

    skipTrivia();
    let key = "";
    while (
      index < source.length &&
      source[index] !== "," &&
      source[index] !== close
    )
      key += source[index++];
    key = key.trim();
    if (!key) fail(start, `@${type} entry is missing a citation key`);

    const fields: Record<string, string> = {};
    while (true) {
      skipTrivia();
      if (index >= source.length)
        fail(start, `unterminated entry @${type}{${key}`);
      if (source[index] === close) {
        index++;
        break;
      }
      if (source[index] === ",") {
        index++;
        continue;
      }
      const fieldStart = index;
      let name = "";
      while (index < source.length && /[A-Za-z0-9_-]/.test(source[index]))
        name += source[index++];
      if (!name) fail(index, `expected a field name in @${type}{${key}`);
      skipTrivia();
      if (source[index] !== "=")
        fail(
          fieldStart,
          `field ${JSON.stringify(name)} in @${type}{${key}} is missing "="`,
        );
      index++;
      const value = readField();
      const normalized = name.toLowerCase();
      if (normalized in fields)
        fail(
          fieldStart,
          `field ${JSON.stringify(normalized)} is repeated in @${type}{${key}}`,
        );
      fields[normalized] = value;
    }
    entries.push({ type, key, fields });
  }

  return entries;
}
