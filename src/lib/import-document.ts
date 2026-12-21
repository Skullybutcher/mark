import { requireOptionalNativeModule } from 'expo';
import type { DocumentPickerOptions } from 'expo-document-picker';

export async function pickImportDocument(options: DocumentPickerOptions) {
  if (!requireOptionalNativeModule('ExpoDocumentPicker')) {
    throw new Error('Update Mark to pick CSV files on this device.');
  }
  const { getDocumentAsync } = await import('expo-document-picker');
  return getDocumentAsync(options);
}
