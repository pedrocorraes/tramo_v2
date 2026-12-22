import React from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`social.salaJantar`) — o mesmo catálogo da leitura e da impressão. */
const SalaJantarCard: React.FC = () => <CatalogCardForm card={CATALOG['social.salaJantar']} icon={<UtensilsCrossed size={18} />} />;

export default React.memo(SalaJantarCard);
