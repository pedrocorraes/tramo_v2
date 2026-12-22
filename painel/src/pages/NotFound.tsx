import { Link } from 'react-router-dom';
import { useTitulo } from '../lib/titulo';

export default function NotFound() {
  useTitulo('Página não encontrada');
  return (
    <div className="max-w-lg">
      <p className="rotulo">Erro 404</p>
      <h1 className="mt-3 text-[34px] leading-tight">Esta página não existe.</h1>
      <p className="mt-3 text-paper-300">O endereço pode ter sido digitado errado, ou a tela ainda não foi construída.</p>
      <Link to="/planos" className="botao-primario mt-6">
        Ir para os planos
      </Link>
    </div>
  );
}
