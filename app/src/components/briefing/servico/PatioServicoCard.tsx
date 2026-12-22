import React from 'react';
import { Sun } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`servico.patioServico`) — o mesmo catálogo da leitura e da impressão. */
const PatioServicoCard: React.FC = () => <CatalogCardForm card={CATALOG['servico.patioServico']} icon={<Sun size={18} />} />;

export default React.memo(PatioServicoCard);
