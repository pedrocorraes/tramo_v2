import React from 'react';
import { Archive } from 'lucide-react';
import { CatalogCardForm } from '../kit/index.ts';
import { CATALOG } from '../../../utils/briefingCatalog.ts';

/** Campos, opções e observações: utils/briefingCatalog.ts (`servico.deposito`) — o mesmo catálogo da leitura e da impressão. */
const DepositoCard: React.FC = () => <CatalogCardForm card={CATALOG['servico.deposito']} icon={<Archive size={18} />} />;

export default React.memo(DepositoCard);
