// File types allowed in a project's Documents tab (kept in step with lambda/project-documents).

const DOCUMENT_TYPES = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  heic: 'image/heic',
  webp: 'image/webp',
};

export const DOCUMENT_MAX_BYTES = 25 * 1024 * 1024;

/** MIME type the server accepts for a file name, or null when the type isn't allowed. */
export function documentContentType(name = '') {
  const ext = String(name).split('.').pop().toLowerCase();
  return DOCUMENT_TYPES[ext] || null;
}

export const DOCUMENT_ACCEPT = Object.keys(DOCUMENT_TYPES).map((e) => `.${e}`).join(',');
