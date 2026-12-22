export const formatCurrency = (value: number): string => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
};

export const formatNumber = (value: number): string => {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
};

export const parseCurrency = (value: string): number => {
  // Remove tudo exceto dígitos, vírgula e sinal de menos
  let cleaned = value.replace(/[^\d,-]/g, '');

  // Remove pontos que são separadores de milhar
  // Substitui a vírgula (decimal brasileiro) por ponto
  cleaned = cleaned.replace(/\./g, '').replace(',', '.');

  return parseFloat(cleaned) || 0;
};

export const formatDateBR = (dateString: string | null | undefined): string => {
  if (!dateString) return '';

  return new Date(dateString + 'T00:00:00').toLocaleDateString('pt-BR');
};

export const formatDateTimeForInput = (dateString: string | null | undefined): string => {
  if (!dateString) return '';

  const date = new Date(dateString + 'T00:00:00');
  return date.toISOString().split('T')[0];
};
