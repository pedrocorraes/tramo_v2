import React from 'react';
import { Layers } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`privativo.mezanino`) — o mesmo catálogo da leitura e da impressão. */
const MezaninoCard: React.FC = () => <CatalogCardForm card={CATALOG['privativo.mezanino']} icon={<Layers size={18} />} />;

export default React.memo(MezaninoCard);
