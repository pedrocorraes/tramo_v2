export const createImage = (url: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
        const image = new Image();
        // Define crossOrigin antes do src para evitar problemas de CORS no Canvas
        image.setAttribute('crossOrigin', 'anonymous');
        image.src = url;
        image.addEventListener('load', () => resolve(image));
        image.addEventListener('error', (error) => reject(error));
    });

export function getRadianAngle(degreeValue: number) {
    return (degreeValue * Math.PI) / 180;
}

/**
 * Recorta a imagem, redimensiona para 500x500px e exporta como JPEG otimizado.
 */
export async function getCroppedImg(
    imageSrc: string,
    pixelCrop: { x: number; y: number; width: number; height: number },
    _rotation = 0
): Promise<Blob | null> {
    try {
        const image = await createImage(imageSrc);
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        if (!ctx) return null;

        // Tamanho fixo padronizado para Avatars
        const size = 500;
        canvas.width = size;
        canvas.height = size;

        // Preenche fundo branco para evitar artefatos pretos em áreas transparentes
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);

        // Desenha a imagem recortada
        ctx.drawImage(
            image,
            pixelCrop.x,
            pixelCrop.y,
            pixelCrop.width,
            pixelCrop.height,
            0,
            0,
            size,
            size
        );

        // Exporta como JPEG (90% de qualidade)
        return new Promise((resolve) => {
            canvas.toBlob((file) => {
                resolve(file);
            }, 'image/jpeg', 0.9);
        });
    } catch (error) {
        console.error('Erro ao processar recorte da imagem:', error);
        return null;
    }
}

export interface CropArea { x: number; y: number; width: number; height: number }

/**
 * Item 286 — recorte da LOGO do escritório: retângulo no formato do espaço da logo e saída em PNG que PRESERVA a
 * transparência (sem fundo branco, ao contrário da foto do perfil). A área pode passar das bordas da imagem (afastar =
 * zoom abaixo de 100%, para caber logo larga ou alta): o que sobra fica transparente.
 */
export async function getCroppedLogo(
    imageSrc: string,
    pixelCrop: CropArea,
    output: { width: number; height: number }
): Promise<Blob | null> {
    const image = await createImage(imageSrc);
    const canvas = document.createElement('canvas');
    canvas.width = output.width;
    canvas.height = output.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // a imagem inteira, na posição e escala da área recortada — o que fica fora do canvas é cortado e o que falta fica transparente
    const scaleX = output.width / pixelCrop.width;
    const scaleY = output.height / pixelCrop.height;
    ctx.drawImage(image, -pixelCrop.x * scaleX, -pixelCrop.y * scaleY, image.naturalWidth * scaleX, image.naturalHeight * scaleY);
    return new Promise((resolve) => {
        canvas.toBlob((file) => resolve(file), 'image/png');
    });
}
