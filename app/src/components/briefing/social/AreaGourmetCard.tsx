import React from 'react';
import { ChefHat } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`social.gourmet`) — o mesmo catálogo da leitura e da impressão. */
const AreaGourmetCard: React.FC = () => <CatalogCardForm card={CATALOG['social.gourmet']} icon={<ChefHat size={18} />} />;

export default React.memo(AreaGourmetCard);
