import { Platform } from 'react-native';

import { pickImportDocument } from './import-document';
import { parseLibraryCsv } from './importer';

const maxBytes = 10 * 1024 * 1024;

export async function pickLibraryCsv() {
  const result = await pickImportDocument({
    type: ['text/csv', 'text/comma-separated-values', 'public.comma-separated-values-text', '*/*'],
    copyToCacheDirectory: true,
    base64: false,
  });
  if (result.canceled) return null;
  const [asset] = result.assets;
  if (!asset?.name.toLowerCase().endsWith('.csv')) throw new Error('Choose a file with a .csv extension.');
  if ((asset.size ?? asset.file?.size ?? 0) > maxBytes) throw new Error('Choose a CSV file smaller than 10 MB.');

  let text: string;
  if (Platform.OS === 'web') {
    if (!asset.file) throw new Error('Couldn’t open the selected CSV. Choose it again.');
    try {
      text = await asset.file.text();
    } finally {
      if (asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri);
    }
  } else {
    const { File } = await import('expo-file-system');
    text = await new File(asset.uri).text();
  }
  if (text.length > maxBytes) throw new Error('Choose a CSV file smaller than 10 MB.');
  return { name: asset.name, ...parseLibraryCsv(text) };
}
