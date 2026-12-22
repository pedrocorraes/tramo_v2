import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useSystemDialog } from '../../hooks/useSystemDialog.tsx';
import { registerSystemDialogs } from '../../utils/systemDialogs.ts';

// Item 296: o anfitrião único da janela do sistema — montado uma vez no App; as telas chamam utils/systemDialogs.ts.
// A janela vai para o fim do <body> (portal): nenhuma caixa com rolagem ou transformação a prende.
const SystemDialogHost: React.FC = () => {
  const { alert, confirm, prompt, choose, dialog } = useSystemDialog();
  useEffect(() => {
    registerSystemDialogs({ alert, confirm, prompt, choose });
    return () => registerSystemDialogs(null);
  }, [alert, confirm, prompt, choose]);
  return dialog ? createPortal(dialog, document.body) : null;
};

export default SystemDialogHost;
