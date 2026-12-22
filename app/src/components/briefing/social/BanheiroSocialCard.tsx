import React from 'react';
import { Bath } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`social.banheiroSocial`) — o mesmo catálogo da leitura e da impressão. */
const BanheiroSocialCard: React.FC = () => <CatalogCardForm card={CATALOG['social.banheiroSocial']} icon={<Bath size={18} />} />;

export default React.memo(BanheiroSocialCard);
