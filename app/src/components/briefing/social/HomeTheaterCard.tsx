import React from 'react';
import { Monitor } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`social.homeTheater`) — o mesmo catálogo da leitura e da impressão. */
const HomeTheaterCard: React.FC = () => <CatalogCardForm card={CATALOG['social.homeTheater']} icon={<Monitor size={18} />} />;

export default React.memo(HomeTheaterCard);
