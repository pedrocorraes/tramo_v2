import React from 'react';
import { Car } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`servico.garagem`) — o mesmo catálogo da leitura e da impressão. */
const GaragemCard: React.FC = () => <CatalogCardForm card={CATALOG['servico.garagem']} icon={<Car size={18} />} />;

export default React.memo(GaragemCard);
