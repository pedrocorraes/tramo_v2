import React from 'react';
import { BedDouble } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`privativo.suitePrincipal`) — o mesmo catálogo da leitura e da impressão. */
const SuiteMasterCard: React.FC = () => <CatalogCardForm card={CATALOG['privativo.suitePrincipal']} icon={<BedDouble size={18} />} />;

export default React.memo(SuiteMasterCard);
