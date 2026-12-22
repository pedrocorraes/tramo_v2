import React from 'react';
import { Archive } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`privativo.rouparia`) — o mesmo catálogo da leitura e da impressão. */
const RoupeiroCard: React.FC = () => <CatalogCardForm card={CATALOG['privativo.rouparia']} icon={<Archive size={18} />} />;

export default React.memo(RoupeiroCard);
