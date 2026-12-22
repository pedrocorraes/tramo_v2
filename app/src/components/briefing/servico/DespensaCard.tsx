import React from 'react';
import { Package } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`servico.despensa`) — o mesmo catálogo da leitura e da impressão. */
const DespensaCard: React.FC = () => <CatalogCardForm card={CATALOG['servico.despensa']} icon={<Package size={18} />} />;

export default React.memo(DespensaCard);
