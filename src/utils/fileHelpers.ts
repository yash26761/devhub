export const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

export async function readJsonFileWithLimit(
  file: Pick<File, 'size' | 'text'>,
  maxBytes = MAX_BACKUP_FILE_BYTES,
): Promise<string> {
  if (file.size > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(
      `Backup file exceeds the ${limitMb} MB safety limit.`,
    );
  }
  return file.text();
}

export function downloadJsonFile(filename: string, jsonContent: string): void {
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
