import React from 'react';
import { Bath } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`privativo.banheiro`) — o mesmo catálogo da leitura e da impressão. */
const BanheiroMasterCard: React.FC = () => <CatalogCardForm card={CATALOG['privativo.banheiro']} icon={<Bath size={18} />} />;

export default React.memo(BanheiroMasterCard);
