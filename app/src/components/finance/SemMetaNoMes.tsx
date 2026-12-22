import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

// Item 298 (ajuste 5): sem meta no mês não há % nem "Orçamento" — o programado nunca faz as vezes da meta. O cartão diz
// "Sem meta neste mês" e leva a Orçamento para quem pode definir (as metas são do Sócio Titular e dos
// Sócios-administradores — a mesma regra do banco, Item 253).
const SemMetaNoMes: React.FC = () => {
  const { user } = useAuth();
  const podeDefinir = user?.role === 'owner' || user?.role === 'admin';
  return (
    <div>
      <div className="text-sm font-medium text-gray-500 whitespace-nowrap">Sem meta neste mês</div>
      {podeDefinir && (
        <Link to="/financeiro/orcamento" className="text-xs text-primary-600 hover:underline">Definir meta</Link>
      )}
    </div>
  );
};

export default SemMetaNoMes;
