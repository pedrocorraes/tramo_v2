import React from 'react';
import { Sofa } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`privativo.estarIntimo`) — o mesmo catálogo da leitura e da impressão. */
const EstarIntimoCard: React.FC = () => <CatalogCardForm card={CATALOG['privativo.estarIntimo']} icon={<Sofa size={18} />} />;

export default React.memo(EstarIntimoCard);
