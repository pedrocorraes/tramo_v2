import { useState, useEffect, useRef } from 'react';
import { useSystemDialog } from '../../hooks/useSystemDialog.tsx';
import { Paperclip, Upload, Download, X, FileText, Image as ImageIcon, Loader, ExternalLink } from 'lucide-react';
import { Anexo, anexoService, ANEXO_MAX_BYTES } from '../../services/anexoService';
import { acceptAttribute, acceptedTypesLabel, checkUploadFile } from '../../utils/fileAcceptance.ts';

interface AnexosManagerProps {
  lancamentoId: string;
  onAnexosChange?: () => void;
}

export default function AnexosManager({ lancamentoId, onAnexosChange }: AnexosManagerProps) {
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  // Item 274.13: avisos e confirmações pela janela do sistema (no lugar do alert/confirm do navegador)
  const { alert: systemAlert, confirm: systemConfirm, dialog: systemDialog } = useSystemDialog();
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadAnexos();
  }, [lancamentoId]);

  useEffect(() => {
    if (showModal) {
      loadAnexos();
    }
  }, [showModal]);

  const loadAnexos = async () => {
    setLoading(true);
    const result = await anexoService.getAnexosByLancamento(lancamentoId);
    if (result.success && result.data) {
      setAnexos(result.data);
    }
    setLoading(false);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    // Item 271.21 (#49): limite e tipos do bucket lancamento-anexos (Item 261: 5 MB, PDF/PNG/JPG) conferidos antes do envio.
    // Regra de arquivos (10/11/2026): o tipo é conferido pelo CONTEÚDO (perfil "anexos"), com a mensagem da regra
    const check = await checkUploadFile(file, 'anexos', { maxBytes: ANEXO_MAX_BYTES });
    if (!check.ok) {
      await systemAlert(`${file.name}: ${check.message}`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploading(true);

    const result = await anexoService.uploadAnexo(lancamentoId, file);

    if (result.success) {
      await loadAnexos();
      if (onAnexosChange) {
        onAnexosChange();
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } else {
      await systemAlert(result.error || 'Erro ao fazer upload do arquivo');
    }

    setUploading(false);
  };

  const handleDelete = async (anexo: Anexo) => {
    // Item 299 (D7): janela vermelha "Excluir", com o nome do arquivo
    if (!await systemConfirm(`Excluir o anexo "${anexo.arquivo_nome}"? O arquivo sai e não dá para desfazer.`, { title: 'Excluir anexo', confirmLabel: 'Excluir', danger: true })) return;

    const result = await anexoService.deleteAnexo(anexo.id);

    if (result.success) {
      await loadAnexos();
      if (onAnexosChange) {
        onAnexosChange();
      }
    } else {
      await systemAlert(result.error || 'Erro ao excluir anexo');
    }
  };

  // Item 271.21 (#50): abrir o anexo em nova aba pela URL assinada (bucket privado, 1 h)
  const handleOpen = async (anexo: Anexo) => {
    const result = await anexoService.getAnexoUrl(anexo.arquivo_path);
    if (result.success && result.url) {
      window.open(result.url, '_blank', 'noopener');
    } else {
      await systemAlert(result.error || 'Não foi possível abrir o anexo.');
    }
  };

  const handleDownload = async (anexo: Anexo) => {
    const result = await anexoService.downloadAnexo(anexo.arquivo_path, anexo.arquivo_nome);
    if (!result.success) {
      await systemAlert(result.error || 'Erro ao baixar arquivo');
    }
  };

  const getFileIcon = (tipo: string) => {
    if (tipo.startsWith('image/')) {
      return <ImageIcon className="w-5 h-5 text-primary-500" />;
    }
    return <FileText className="w-5 h-5 text-red-500" />;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  return (<>{systemDialog}
    <>
      <button
        onClick={() => setShowModal(true)}
        className="relative inline-flex items-center gap-1 text-gray-600 hover:text-primary-600 transition-colors"
        title="Ver anexos"
      >
        <Paperclip className="w-4 h-4" />
        {anexos.length > 0 && (
          <span className="absolute -top-2 -right-2 bg-primary-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
            {anexos.length}
          </span>
        )}
      </button>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[80vh] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Anexos</h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader className="w-6 h-6 animate-spin text-primary-500" />
                </div>
              ) : anexos.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Paperclip className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                  <p>Nenhum anexo adicionado</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {anexos.map((anexo) => (
                    <div
                      key={anexo.id}
                      className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      {getFileIcon(anexo.arquivo_tipo)}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">
                          {anexo.arquivo_nome}
                        </p>
                        <p className="text-xs text-gray-500">
                          {formatFileSize(anexo.arquivo_tamanho)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleOpen(anexo)}
                          className="p-1.5 text-gray-600 hover:bg-gray-100 rounded transition-colors"
                          title="Abrir em nova aba"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDownload(anexo)}
                          className="p-1.5 text-primary-600 hover:bg-primary-50 rounded transition-colors"
                          title="Baixar"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(anexo)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors"
                          title="Excluir"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-gray-200 p-4">
              <input
                ref={fileInputRef}
                type="file"
                accept={acceptAttribute('anexos')}
                onChange={handleFileSelect}
                className="hidden"
                disabled={uploading}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {uploading ? (
                  <>
                    <Loader className="w-4 h-4 animate-spin" />
                    <span>Enviando...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>Adicionar Anexo</span>
                  </>
                )}
              </button>
              <p className="text-xs text-gray-500 text-center mt-2">
                Tipos permitidos: {acceptedTypesLabel('anexos')} (máx. 5 MB)
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  </>);
}
