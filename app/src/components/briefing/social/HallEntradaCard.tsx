import React from 'react';
import { DoorOpen } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`social.hallEntrada`) — o mesmo catálogo da leitura e da impressão. */
const HallEntradaCard: React.FC = () => <CatalogCardForm card={CATALOG['social.hallEntrada']} icon={<DoorOpen size={18} />} />;

export default React.memo(HallEntradaCard);
