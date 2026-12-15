const pad = (n: number) => String(n).padStart(2, "0");

export function characterExportFileName(date: Date): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `characters-${day}.json`;
}
