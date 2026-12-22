import React, { useCallback, useEffect, useRef, useState } from 'react';
import ImageCropperModal from './ImageCropperModal.tsx';
import { getCroppedLogo, CropArea } from '../../utils/cropUtils.ts';
import { useTheme } from '../../contexts/ThemeContext.tsx';
import { acceptedTypesLabel, checkUploadFile } from '../../utils/fileAcceptance.ts';
import { LOGO_MAX_BYTES } from '../../services/officeBrandService.ts';

// Item 286 — ajustar a logo do escritório antes de enviar, com a mesma ferramenta da foto do perfil (ImageCropperModal),
// mas em RETÂNGULO no formato do espaço da logo no topo do Tramo (até 120×32 px — Header.tsx; o portal usa até 140×36 e
// a impressão do briefing até 40×8 mm, todos com "object-contain"). Saída em PNG com fundo transparente, 480×128 px (4×
// o espaço do topo — nítida em tela retina e na impressão). Dá para afastar (zoom abaixo de 100%) para caber logo larga ou
// alta, com sobra transparente. "Usar sem cortar" envia o arquivo como veio (e é a única opção para SVG).

export const LOGO_SLOT = { width: 120, height: 32 };
export const LOGO_OUTPUT = { width: 480, height: 128 };

export const isSvgFile = (file: File) => file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);

interface LogoCropperModalProps {
  file: File;
  onCancel: () => void;
  /** o PNG recortado */
  onCropped: (blob: Blob) => void;
  /** enviar o arquivo como veio */
  onUseOriginal: () => void;
}

const formatKB = (bytes: number) => `${Math.max(1, Math.round(bytes / 1024))} KB`;

const LogoCropperModal: React.FC<LogoCropperModalProps> = ({ file, onCancel, onCropped, onUseOriginal }) => {
  const { primaryColor } = useTheme();
  const [src, setSrc] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; size: number } | null>(null);
  const timerRef = useRef<number | null>(null);
  const svg = isSvgFile(file);
  // "Usar sem cortar" só quando o arquivo, como veio, passa na regra de arquivos (perfil "logo", pelo CONTEÚDO) e no limite
  // do bucket (2 MB) — o recorte (PNG 480×128) cabe sempre
  const [originalOk, setOriginalOk] = useState(false);
  useEffect(() => {
    let alive = true;
    void checkUploadFile(file, 'logo', { maxBytes: LOGO_MAX_BYTES }).then((check) => { if (alive) setOriginalOk(check.ok); });
    return () => { alive = false; };
  }, [file]);

  useEffect(() => {
    const reader = new FileReader();
    reader.onload = () => setSrc(String(reader.result));
    reader.readAsDataURL(file);
  }, [file]);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  // prévia ao vivo: o mesmo PNG que vai ser enviado, gerado um instante depois de cada ajuste
  const onAreaChange = useCallback((area: CropArea) => {
    if (!src) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(async () => {
      const blob = await getCroppedLogo(src, area, LOGO_OUTPUT);
      if (blob) setPreview({ url: URL.createObjectURL(blob), size: blob.size });
    }, 120);
  }, [src]);

  if (!src) return null;

  const shown = svg ? src : preview?.url;
  // cores fixas (não as classes do tema): a prévia "Claro" fica clara mesmo com o Tramo no modo escuro, e vice-versa
  const strip = (dark: boolean) => (
    <div className="rounded-lg overflow-hidden" style={{ border: `1px solid ${dark ? '#374151' : '#e5e7eb'}` }}>
      <div className="h-12 flex items-center px-3" style={{ backgroundColor: dark ? '#1f2937' : '#ffffff', borderBottom: `1px solid ${dark ? '#374151' : '#e5e7eb'}` }}>
        {shown
          ? <img src={shown} alt="" className="h-8 w-auto object-contain max-w-[120px]" />
          : <span className="text-[11px]" style={{ color: dark ? '#6b7280' : '#9ca3af' }}>gerando a prévia…</span>}
      </div>
      <div className="px-2 py-2" style={{ backgroundColor: dark ? '#111827' : '#f9fafb' }}>
        <span
          className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold"
          style={{ backgroundColor: `${primaryColor}${dark ? '33' : '1f'}`, color: dark ? '#e5e7eb' : primaryColor }}
        >
          Projetos
        </span>
      </div>
    </div>
  );

  return (
    <ImageCropperModal
      imageSrc={src}
      title="Ajustar a logo do escritório"
      confirmLabel="Usar recorte"
      aspect={LOGO_SLOT.width / LOGO_SLOT.height}
      cropShape="rect"
      minZoom={0.1}
      maxZoom={4}
      restrictPosition={false}
      startFitted
      cropFill={0.9}
      produce={(imageSrc, area) => getCroppedLogo(imageSrc, area, LOGO_OUTPUT)}
      onAreaChange={onAreaChange}
      onCancel={onCancel}
      onCropComplete={onCropped}
      cropDisabled={svg}
      secondaryAction={{ label: 'Usar sem cortar', onClick: onUseOriginal, disabled: !originalOk }}
    >
      <div className="space-y-2">
        {svg ? (
          <p className="text-xs text-gray-500">
            Arquivo <strong>SVG</strong>: fica nítido em qualquer tamanho e é usado como veio, sem recorte. Para outro
            enquadramento, ajuste o arquivo ou envie em PNG.
          </p>
        ) : (
          <p className="text-xs text-gray-500">
            Arraste para enquadrar e use o zoom — abaixo de 100% a logo afasta e a sobra fica transparente.
          </p>
        )}
        <p className="text-xs font-semibold text-gray-700">Como fica no topo do Tramo</p>
        <div className="grid grid-cols-2 gap-2">
          <div><p className="text-[10px] uppercase tracking-wide text-gray-400 mb-1">Claro</p>{strip(false)}</div>
          <div><p className="text-[10px] uppercase tracking-wide text-gray-400 mb-1">Escuro</p>{strip(true)}</div>
        </div>
        <p className="text-[11px] text-gray-400">
          {svg
            ? `SVG · ${formatKB(file.size)}`
            : preview ? `PNG ${LOGO_OUTPUT.width}×${LOGO_OUTPUT.height} px, fundo transparente · ${formatKB(preview.size)}` : ''}
          {' '}· No escuro o topo fica escuro: logo escura com fundo transparente pode sumir — confira acima.
        </p>
        {!originalOk && !svg && (
          <p className="text-[11px] text-amber-700">"Usar sem cortar" só para {acceptedTypesLabel('logo')} de até 2 MB — este arquivo vai como recorte (PNG).</p>
        )}
      </div>
    </ImageCropperModal>
  );
};

export default LogoCropperModal;
