import React from 'react';
import { Shirt } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`servico.lavanderia`) — o mesmo catálogo da leitura e da impressão. */
const LavanderiaCard: React.FC = () => <CatalogCardForm card={CATALOG['servico.lavanderia']} icon={<Shirt size={18} />} />;

export default React.memo(LavanderiaCard);
