import React from 'react';
import { ChefHat } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`servico.cozinha`) — o mesmo catálogo da leitura e da impressão. */
const CozinhaCard: React.FC = () => <CatalogCardForm card={CATALOG['servico.cozinha']} icon={<ChefHat size={18} />} />;

export default React.memo(CozinhaCard);
