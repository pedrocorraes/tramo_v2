import React from 'react';
import { Home } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`servico.dependenciaServico`) — o mesmo catálogo da leitura e da impressão. */
const DependenciaServicoCard: React.FC = () => <CatalogCardForm card={CATALOG['servico.dependenciaServico']} icon={<Home size={18} />} />;

export default React.memo(DependenciaServicoCard);
