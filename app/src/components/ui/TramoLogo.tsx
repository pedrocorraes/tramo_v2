interface TramoLogoProps {
  iconOnly?: boolean;
  className?: string;
}

// Logo do Tramo. Item 280 (20/10/2026): no modo escuro entra a versão para fundo escuro (texto em #E5E7EB, símbolo
// nas cores originais) — a troca é só CSS, pelo data-theme="dark" do <html> (index.css, ".tramo-logo-*"), na mesma
// caixa e altura; a clara fica escondida. A logo própria do escritório (white-label) não passa por aqui; a impressão
// do briefing e o portal são sempre claros. O ícone sozinho não tem versão escura (as cores do símbolo são as mesmas).
const TramoLogo = ({ iconOnly = false, className }: TramoLogoProps) =>
  iconOnly ? (
    <img src="/assets/brand/tramo-icon.svg" alt="Tramo" className={className} />
  ) : (
    <>
      <img src="/assets/brand/tramo-logo.svg" alt="Tramo" className={`tramo-logo-light ${className ?? ''}`} />
      <img src="/assets/brand/tramo-logo-dark-background.svg" alt="Tramo" className={`tramo-logo-dark ${className ?? ''}`} />
    </>
  );

export default TramoLogo;
