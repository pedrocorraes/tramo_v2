import React, { useState, useCallback, useEffect, useRef } from 'react';
import Cropper from 'react-easy-crop';
import { X, Check, ZoomIn } from 'lucide-react';
import { getCroppedImg, CropArea } from '../../utils/cropUtils';

interface ImageCropperModalProps {
    imageSrc: string;
    onCancel: () => void;
    onCropComplete: (croppedImageBlob: Blob) => void;
    // Item 286 — a mesma ferramenta serve para a logo do escritório (sem estes, é a foto do perfil, como sempre foi)
    title?: string;
    confirmLabel?: string;
    aspect?: number;
    cropShape?: 'round' | 'rect';
    minZoom?: number;
    maxZoom?: number;
    /** false = a área pode passar das bordas da imagem (afastar, com sobra transparente) */
    restrictPosition?: boolean;
    /** começa com a imagem inteira dentro da área (em vez de preenchendo a área) */
    startFitted?: boolean;
    /** como gerar o arquivo — padrão: foto do perfil (500×500 JPEG) */
    produce?: (imageSrc: string, area: CropArea) => Promise<Blob | null>;
    /** a área a cada ajuste (para a prévia ao vivo) */
    onAreaChange?: (area: CropArea) => void;
    /** conteúdo abaixo do recorte (ex.: a prévia) */
    children?: React.ReactNode;
    /** ação extra ao lado de Cancelar (ex.: "Usar sem cortar") */
    secondaryAction?: { label: string; onClick: () => void; disabled?: boolean };
    /** sem recorte (ex.: SVG): mostra a imagem inteira e só as ações */
    cropDisabled?: boolean;
    /** a área de recorte ocupa esta fração do espaço de ajuste, qualquer que seja o formato da imagem (sem isto, a
     *  área cabe dentro da imagem — numa logo alta, uma área retangular ficaria minúscula) */
    cropFill?: number;
}

const ImageCropperModal: React.FC<ImageCropperModalProps> = ({
    imageSrc, onCancel, onCropComplete,
    title = 'Ajustar Foto de Perfil',
    confirmLabel = 'Salvar Foto',
    aspect = 1,
    cropShape = 'round',
    minZoom = 1,
    maxZoom = 3,
    restrictPosition = true,
    startFitted = false,
    produce,
    onAreaChange,
    children,
    secondaryAction,
    cropDisabled = false,
    cropFill,
}) => {
    const [crop, setCrop] = useState({ x: 0, y: 0 });
    const [zoom, setZoom] = useState(1);
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    // Item 286: para começar com a imagem inteira dentro da área (logo larga ou alta)
    const [mediaSize, setMediaSize] = useState<{ width: number; height: number } | null>(null);
    const [cropSize, setCropSize] = useState<{ width: number; height: number } | null>(null);
    const fittedRef = useRef(false);
    // Item 286: tamanho fixo da área de recorte, pela largura do espaço de ajuste
    const areaRef = useRef<HTMLDivElement | null>(null);
    const [fixedCropSize, setFixedCropSize] = useState<{ width: number; height: number } | null>(null);
    useEffect(() => {
        if (!cropFill || !areaRef.current) return;
        const el = areaRef.current;
        const measure = () => {
            const w = el.clientWidth * cropFill;
            const h = el.clientHeight * cropFill;
            const width = Math.round(Math.min(w, h * aspect));
            if (width > 0) setFixedCropSize({ width, height: Math.round(width / aspect) });
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [cropFill, aspect, cropDisabled]);

    useEffect(() => {
        const area = fixedCropSize ?? cropSize;
        if (!startFitted || fittedRef.current || !mediaSize || !area || !mediaSize.width || !mediaSize.height) return;
        fittedRef.current = true;
        const fit = Math.min(1, area.width / mediaSize.width, area.height / mediaSize.height);
        setZoom(Math.max(minZoom, Math.round(fit * 100) / 100));
        setCrop({ x: 0, y: 0 });
    }, [startFitted, mediaSize, cropSize, fixedCropSize, minZoom]);

    const onCropChange = (crop: { x: number; y: number }) => {
        setCrop(crop);
    };

    const onZoomChange = (zoom: number) => {
        setZoom(zoom);
    };

    const onCropCompleteHandler = useCallback((_: any, croppedAreaPixels: any) => {
        setCroppedAreaPixels(croppedAreaPixels);
        onAreaChange?.(croppedAreaPixels);
    }, [onAreaChange]);

    const handleConfirm = async () => {
        try {
            setLoading(true);
            const croppedImage = produce ? await produce(imageSrc, croppedAreaPixels) : await getCroppedImg(imageSrc, croppedAreaPixels);
            if (croppedImage) {
                onCropComplete(croppedImage);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    // Com conteúdo extra (a prévia da logo) a janela cresce e rola; sem ele, a da foto do perfil, como sempre foi
    const frame = children
        ? 'bg-white w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]'
        : 'bg-white w-full max-w-md rounded-2xl overflow-hidden shadow-2xl flex flex-col h-[500px]';

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className={frame} role="dialog" aria-modal="true" aria-label={title}>

                {/* Cabeçalho */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
                    <h3 className="font-bold text-gray-800">{title}</h3>
                    <button onClick={onCancel} className="text-gray-400 hover:text-gray-600 transition-colors">
                        <X size={24} />
                    </button>
                </div>

                <div className={children ? 'flex-1 overflow-y-auto' : 'contents'}>
                {/* Área do Cropper */}
                {cropDisabled ? (
                    <div className="relative h-56 shrink-0 bg-gray-100 flex items-center justify-center p-4">
                        <img src={imageSrc} alt="" className="max-w-full max-h-full object-contain" />
                    </div>
                ) : (
                <div ref={areaRef} className={`relative bg-gray-900 ${children ? 'h-56 shrink-0' : 'flex-1'}`}>
                    {(!cropFill || fixedCropSize) && <Cropper
                        image={imageSrc}
                        crop={crop}
                        zoom={zoom}
                        minZoom={minZoom}
                        maxZoom={maxZoom}
                        aspect={aspect}
                        cropShape={cropShape}
                        showGrid={false}
                        restrictPosition={restrictPosition}
                        onCropChange={onCropChange}
                        onZoomChange={onZoomChange}
                        onCropComplete={onCropCompleteHandler}
                        onMediaLoaded={(m) => setMediaSize({ width: m.width, height: m.height })}
                        onCropSizeChange={(s) => setCropSize(s)}
                        cropSize={fixedCropSize ?? undefined}
                    />}
                </div>
                )}

                {/* Controles */}
                <div className="px-6 py-4 bg-white space-y-4">
                    {!cropDisabled && (
                    <div className="flex items-center gap-4">
                        <ZoomIn size={18} className="text-gray-400" />
                        <input
                            type="range"
                            value={zoom}
                            min={minZoom}
                            max={maxZoom}
                            step={minZoom < 1 ? 0.01 : 0.1}
                            onChange={(e) => setZoom(Number(e.target.value))}
                            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary-600"
                            aria-label="Zoom"
                        />
                    </div>
                    )}

                    {children}

                    {/* com a ação extra, no celular os botões ficam um embaixo do outro (o principal em cima) */}
                    <div className={secondaryAction ? 'flex flex-col-reverse sm:flex-row gap-2 sm:gap-3' : 'flex gap-3'}>
                        <button
                            onClick={onCancel}
                            className="flex-1 py-2.5 border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors"
                        >
                            Cancelar
                        </button>
                        {secondaryAction && (
                            <button
                                onClick={secondaryAction.onClick}
                                disabled={loading || secondaryAction.disabled}
                                className="flex-1 py-2.5 border border-primary-200 text-primary-700 font-medium rounded-lg hover:bg-primary-50 transition-colors disabled:opacity-50"
                            >
                                {secondaryAction.label}
                            </button>
                        )}
                        {!cropDisabled && (
                        <button
                            onClick={handleConfirm}
                            disabled={loading || !croppedAreaPixels}
                            className="flex-1 py-2.5 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                        >
                            {loading ? 'Processando...' : <><Check size={18} /> {confirmLabel}</>}
                        </button>
                        )}
                    </div>
                </div>
                </div>
            </div>
        </div>
    );
};

export default ImageCropperModal;
