export interface SelectionRange {
  start: number;
  end: number;
}

// Compare characters ignoring case, since formatters often change it
function toChars(str: string) {
  return str.split('').map(char => char.toLowerCase());
}

function getFormattedOffset(
  originChars: string[],
  offset: number,
  targetChars: string[],
) {
  const position = Math.min(Math.max(offset, 0), originChars.length);
  const beforeChars = originChars.slice(0, position);
  const afterChars = originChars.slice(position);
  const afterStart = targetChars.length - afterChars.length;

  if (beforeChars.every((char, index) => char === targetChars[index])) {
    return position;
  }
  if (
    afterStart >= 0 &&
    afterChars.every((char, index) => char === targetChars[afterStart + index])
  ) {
    return afterStart;
  }

  // Both sides changed, e.g. `ABc-DE` formatted as `AB-CD-E`: find the
  // characters before the caret in order, skipping the ones that were removed.
  // A character that is missing is also missing further on, so it is skipped
  // without searching again.
  const missingChars = new Set<string>();
  let targetIndex = 0;
  beforeChars.forEach(char => {
    if (missingChars.has(char)) {
      return;
    }
    const index = targetChars.indexOf(char, targetIndex);
    if (index === -1) {
      missingChars.add(char);
    } else {
      targetIndex = index + 1;
    }
  });
  return targetIndex;
}

/**
 * Adjust a selection of `originStr` after it is formatted as `targetStr`.
 * Each edge stays after the same text before it, or before the same text after
 * it. Otherwise it goes after the characters before it that are still in the
 * text, or to the start. Characters are compared ignoring case.
 */
export default function getFormattedSelection(
  originStr: string,
  selection: SelectionRange,
  targetStr: string,
): SelectionRange {
  const originChars = toChars(originStr);
  const targetChars = toChars(targetStr);
  const start = getFormattedOffset(originChars, selection.start, targetChars);
  const end = getFormattedOffset(originChars, selection.end, targetChars);
  return { start, end: Math.max(start, end) };
}
