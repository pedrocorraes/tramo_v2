import TramoLogo from "./TramoLogo.tsx";

// Item 272.1: tela neutra entre o "Entrar" e a marca do escritório estar pronta — fundo cinza-claro e a logo do
// Tramo pequena e discreta, sem cor do tema, sem menu, sem cabeçalho. É fixa e cobre a tela inteira, para também
// servir por cima da tela de login enquanto o login acontece. Não aparece no F5 com a marca já em cache.
const BrandSplash = () => (
  <div
    className="fixed inset-0 z-[9999] bg-gray-100 flex items-center justify-center"
    role="status"
    aria-live="polite"
    aria-label="Carregando"
  >
    <TramoLogo className="h-7 w-auto opacity-60" />
  </div>
);

export default BrandSplash;
