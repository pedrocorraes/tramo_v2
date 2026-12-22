import React from 'react';
import { PenTool } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`social.escritorio`) — o mesmo catálogo da leitura e da impressão. */
const EscritorioCard: React.FC = () => <CatalogCardForm card={CATALOG['social.escritorio']} icon={<PenTool size={18} />} />;

export default React.memo(EscritorioCard);
