// Item 298 (R5-2) — o valor digitado em reais, do jeito brasileiro. Antes o campo convertia a cada tecla
// (String(número) + parseFloat), e "1,5" virava 15, "1.234,56" virava 1.23.
//
// Lê: "1.234,56" → 1234.56 · "1234,56" → 1234.56 · "1,5" → 1.5 · "1234.56" → 1234.56 · "1.234" → 1234 ·
//     "R$ 49,90" → 49.9 · "" → undefined · "abc" → undefined
// Mostra: 1234.56 → "1.234,56" (ao sair do campo; o número só é calculado ao salvar)

export const parseValorDigitado = (texto: string): number | undefined => {
  let s = (texto || '').replace(/[^\d,.]/g, '');
  if (!s || !/\d/.test(s)) return undefined;
  if (s.includes(',')) {
    // a vírgula é o decimal; os pontos são milhar
    s = s.replace(/\./g, '');
    const [inteiro, ...resto] = s.split(',');
    s = `${inteiro}.${resto.join('')}`;
  } else if (s.includes('.')) {
    const partes = s.split('.');
    const ultima = partes[partes.length - 1];
    // um ponto só e até 2 dígitos depois dele = decimal ("1234.56"); senão, milhar ("1.234", "1.234.567")
    s = partes.length === 2 && ultima.length <= 2 ? s : partes.join('');
  }
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return undefined;
  return Math.round(n * 100) / 100;
};

export const formatValorDigitado = (valor: number | undefined | null): string =>
  valor === undefined || valor === null || !Number.isFinite(valor)
    ? ''
    : valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
