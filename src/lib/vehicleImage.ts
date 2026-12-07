const MAX_VEHICLE_IMAGE_WIDTH = 600;
const VEHICLE_IMAGE_JPEG_QUALITY = 0.6;
const MAX_VEHICLE_BASE64_LENGTH = 340000;

export async function compressVehicleImageToBase64(file: File): Promise<string> {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Veuillez sélectionner un fichier image valide (JPG, PNG ou WebP).');
  }

  if (file.size > 15 * 1024 * 1024) {
    throw new Error('La photo sélectionnée est trop volumineuse (15 Mo maximum).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Impossible de lire le fichier image.'));
      }
    };
    reader.onerror = () => reject(new Error('Erreur lors de la lecture de l’image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Format d’image non pris en charge par votre navigateur.'));
    image.src = dataUrl;
  });

  const sourceWidth = img.naturalWidth || img.width || MAX_VEHICLE_IMAGE_WIDTH;
  const sourceHeight = img.naturalHeight || img.height || MAX_VEHICLE_IMAGE_WIDTH;
  const scale = sourceWidth > MAX_VEHICLE_IMAGE_WIDTH ? MAX_VEHICLE_IMAGE_WIDTH / sourceWidth : 1;
  const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
  const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Impossible d’initialiser le traitement d’image.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const compressed = canvas.toDataURL('image/jpeg', VEHICLE_IMAGE_JPEG_QUALITY);
  if (!compressed.startsWith('data:image/jpeg;base64,')) {
    throw new Error('Erreur lors de la compression JPEG de la photo.');
  }
  if (compressed.length > MAX_VEHICLE_BASE64_LENGTH) {
    throw new Error('L’image compressée dépasse la taille autorisée. Essayez une autre photo.');
  }
  return compressed;
}
