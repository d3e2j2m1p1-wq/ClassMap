/**
 * Converts a local .srt subtitle string to browser-native WebVTT format.
 * If already WebVTT, returns it normalized cleanly.
 */
export function normalizeToWebVtt(raw: string): string {
  const clean = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
  if (clean.startsWith("WEBVTT")) {
    return clean;
  }
  const converted = clean.replace(
    /(\d{2}:\d{2}:\d{2}),(\d{3})/g,
    "$1.$2"
  );
  return `WEBVTT\n\n${converted}`;
}
