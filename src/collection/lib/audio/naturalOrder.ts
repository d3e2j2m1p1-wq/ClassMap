/**
 * Exact TypeScript port of Vetro's NaturalAudioOrder.kt:
 * Sorts chapter filenames naturally so "Part 2.mp3" precedes "Part 10.mp3".
 */
export function compareNaturalAudioOrder(a: string, b: string): number {
  let left = 0;
  let right = 0;

  const isDigit = (ch: string) => ch >= "0" && ch <= "9";
  const runEnd = (str: string, start: number, digits: boolean) => {
    let end = start;
    while (end < str.length && isDigit(str[end]) === digits) end++;
    return end;
  };

  while (left < a.length && right < b.length) {
    const aDigit = isDigit(a[left]);
    const bDigit = isDigit(b[right]);
    if (aDigit && bDigit) {
      const aEnd = runEnd(a, left, true);
      const bEnd = runEnd(b, right, true);
      const aNum = a.slice(left, aEnd).replace(/^0+/, "") || "0";
      const bNum = b.slice(right, bEnd).replace(/^0+/, "") || "0";
      if (aNum.length !== bNum.length) return aNum.length - bNum.length;
      if (aNum !== bNum) return aNum < bNum ? -1 : 1;
      left = aEnd;
      right = bEnd;
    } else {
      const ca = a[left].toLowerCase();
      const cb = b[right].toLowerCase();
      if (ca !== cb) return ca < cb ? -1 : 1;
      left++;
      right++;
    }
  }

  if (left === a.length && right === b.length) {
    return a < b ? -1 : a > b ? 1 : 0;
  }
  return (a.length - left) - (b.length - right);
}
