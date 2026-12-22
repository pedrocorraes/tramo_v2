import React from 'react';
import { TrendingUp } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`social.escada`) — o mesmo catálogo da leitura e da impressão. */
const EscadaCard: React.FC = () => <CatalogCardForm card={CATALOG['social.escada']} icon={<TrendingUp size={18} />} />;

export default React.memo(EscadaCard);
