/** Tamanho em MB ou GB, em português ("3 MB", "1,5 GB"). Abaixo de 1 MB, "menos de 1 MB"; a partir de 1.000 MB, em GB. */
export const formatBytes = (bytes: number): string => {
  if (bytes <= 0) return '0 MB';
  const mb = bytes / 1024 ** 2;
  if (mb < 1) return 'menos de 1 MB';
  if (mb < 1000) return `${Math.round(mb).toLocaleString('pt-BR')} MB`;
  return `${(mb / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`;
};
