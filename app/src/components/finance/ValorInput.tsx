import React, { useEffect, useRef, useState } from 'react';
import { formatValorDigitado, parseValorDigitado } from '../../utils/valorDigitado.ts';
import { useSelectAllOnFocus } from '../../hooks/useSelectAllOnFocus.ts';

// Item 298 (R5-2) — o campo de valor das linhas de Receitas e Despesas (cadastro rápido e edição na linha): a pessoa
// digita do jeito brasileiro ("1.234,56", "49,90", "1,5") e vê o que digitou; o número só é lido do texto (e o texto
// formatado) ao sair do campo. Colar continua funcionando. O valor nunca é refeito a cada tecla.
// Item 304: é o campo de dinheiro de todo o sistema. Ao entrar (clique ou Tab), o valor fica todo selecionado e o que
// se digita substitui; com valor 0, o campo fica vazio enquanto se edita. Sair sem digitar mantém o valor que estava.

interface ValorInputProps {
  value: number | undefined;
  onChange: (valor: number | undefined) => void;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  title?: string;
  /** Item 304: campo obrigatório no formulário (o navegador pede antes de enviar) */
  required?: boolean;
}

const ValorInput: React.FC<ValorInputProps> = ({ value, onChange, className, placeholder = '0,00', disabled, title, required }) => {
  const [texto, setTexto] = useState<string>(() => formatValorDigitado(value));
  const [editando, setEditando] = useState(false);
  const digitouRef = useRef(false);
  const selecao = useSelectAllOnFocus();

  // o valor mudou por fora (linha limpa, lançamento trocado): o texto acompanha — menos enquanto a pessoa digita
  useEffect(() => {
    if (!editando) setTexto(formatValorDigitado(value));
  }, [value, editando]);

  return (
    <input
      type="text"
      inputMode="decimal"
      value={texto}
      disabled={disabled}
      title={title}
      required={required}
      onFocus={(e) => {
        setEditando(true);
        digitouRef.current = false;
        if (value === 0) setTexto('');
        selecao.onFocus(e);
      }}
      onMouseUp={selecao.onMouseUp}
      onKeyDown={selecao.onKeyDown}
      onChange={(e) => {
        const t = e.target.value;
        digitouRef.current = true;
        setTexto(t);
        onChange(parseValorDigitado(t));
      }}
      onBlur={() => {
        selecao.onBlur();
        setEditando(false);
        if (!digitouRef.current) {
          setTexto(formatValorDigitado(value));
          return;
        }
        const n = parseValorDigitado(texto);
        setTexto(formatValorDigitado(n));
        onChange(n);
      }}
      placeholder={placeholder}
      className={className}
    />
  );
};

export default ValorInput;
