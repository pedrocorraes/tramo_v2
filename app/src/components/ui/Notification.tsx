import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle, XCircle, AlertCircle, Info, X } from 'lucide-react';

export type NotificationType = 'success' | 'error' | 'warning' | 'info';

interface NotificationProps {
  type: NotificationType;
  message: string;
  onClose: () => void;
  duration?: number;
}

// 13/11/2026 (pedido do Pedro): o aviso do canto de cima (salvou, erro, atenção) com fundo SÓLIDO — no escuro ele ficava
// transparente e não se lia —, a cor pelo tipo (as classes aviso-* do index.css, no claro e no escuro) e tempo para ler:
// o erro e a atenção ficam mais, e o tempo para enquanto o mouse está em cima.
const DURACAO_PADRAO: Record<NotificationType, number> = { success: 5000, info: 5000, warning: 8000, error: 9000 };
const CLASSE: Record<NotificationType, string> = { success: 'aviso-sucesso', error: 'aviso-erro', warning: 'aviso-alerta', info: 'aviso-info' };

const Notification: React.FC<NotificationProps> = ({
  type,
  message,
  onClose,
  duration
}) => {
  const tempo = duration ?? DURACAO_PADRAO[type];
  const [pausado, setPausado] = useState(false);
  // o onClose costuma vir novo a cada desenho da tela: pela ref, o tempo não recomeça a cada desenho
  const fechar = useRef(onClose);
  fechar.current = onClose;

  useEffect(() => {
    if (tempo > 0 && !pausado) {
      const timer = setTimeout(() => fechar.current(), tempo);
      return () => clearTimeout(timer);
    }
  }, [tempo, pausado, message]);

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle className="w-5 h-5" />;
      case 'error':
        return <XCircle className="w-5 h-5" />;
      case 'warning':
        return <AlertCircle className="w-5 h-5" />;
      case 'info':
        return <Info className="w-5 h-5" />;
    }
  };

  return (
    <div className="fixed top-4 right-4 z-50 max-w-md animate-slide-in">
      <div
        role={type === 'error' || type === 'warning' ? 'alert' : 'status'}
        className={`aviso ${CLASSE[type]} flex items-center gap-3 p-4 rounded-lg border border-l-4 shadow-xl`}
        onMouseEnter={() => setPausado(true)}
        onMouseLeave={() => setPausado(false)}
      >
        <div className="aviso-icone shrink-0">
          {getIcon()}
        </div>
        <p className="flex-1 text-sm font-medium">{message}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar aviso"
          className="shrink-0 text-current opacity-70 hover:opacity-100 transition-opacity"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default Notification;
