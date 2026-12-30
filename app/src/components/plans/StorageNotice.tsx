import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HardDrive } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getStorageState, type StorageState } from '../../services/usageService.ts';

// Aviso do espaco de armazenamento, numa linha como a da licenca: a partir de 80% do limite do plano. Sem limite no plano
// (ou abaixo disso) nao mostra nada. Para toda a equipe, que e quem envia arquivos; o link para o plano e so do Titular.

const gb = (bytes: number) => (bytes / 1024 ** 3).toLocaleString('pt-BR', { maximumFractionDigits: 1 });

const StorageNotice: React.FC = () => {
  const { user } = useAuth();
  const [storage, setStorage] = useState<StorageState | null>(null);

  useEffect(() => {
    if (!user?.id || user.is_guest) return;
    let alive = true;
    void getStorageState().then((s) => {
      if (alive) setStorage(s);
    });
    return () => {
      alive = false;
    };
  }, [user?.id, user?.is_guest]);

  if (!storage || storage.limit_bytes === null || storage.state === 'ok' || storage.state === 'none') return null;

  const used = `${gb(storage.used_bytes)} de ${gb(storage.limit_bytes)} GB`;
  const text =
    storage.state === 'blocked'
      ? `O espaço de armazenamento acabou (${used}): o envio de arquivos está bloqueado. Apague arquivos que não usa mais ou amplie o plano.`
      : storage.state === 'over'
        ? `O armazenamento passou do limite do plano (${used}). O envio ainda funciona por uma pequena margem; libere espaço ou amplie o plano.`
        : `O armazenamento está perto do limite do plano (${used}).`;
  const tone = storage.state === 'blocked' ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-800';

  return (
    <div role="status" className={`flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-1.5 text-xs ${tone}`}>
      <HardDrive size={13} className="shrink-0" />
      <span>{text}</span>
      {user?.role === 'owner' && (
        <Link to="/settings?tab=subscription" className="font-semibold underline underline-offset-2 hover:opacity-80">
          Ver planos
        </Link>
      )}
    </div>
  );
};

export default StorageNotice;
