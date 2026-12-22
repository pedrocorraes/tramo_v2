import React from 'react';
import { Waves } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`social.areaLazer`) — o mesmo catálogo da leitura e da impressão. */
const AreaLazerCard: React.FC = () => <CatalogCardForm card={CATALOG['social.areaLazer']} icon={<Waves size={18} />} />;

export default React.memo(AreaLazerCard);
