import React from 'react';
import { Sofa } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`social.salaEstar`) — o mesmo catálogo da leitura e da impressão. */
const SalaEstarCard: React.FC = () => <CatalogCardForm card={CATALOG['social.salaEstar']} icon={<Sofa size={18} />} />;

export default React.memo(SalaEstarCard);
