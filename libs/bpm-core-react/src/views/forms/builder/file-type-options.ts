type FileTypeOption = Readonly<{ id: string; name: string }>;

type FileTypePreset = FileTypeOption & {
  readonly mimeTypes: readonly string[];
};

const FILE_TYPE_PRESETS: readonly FileTypePreset[] = [
  { id: 'pdf', mimeTypes: ['application/pdf'], name: 'PDF' },
  { id: 'image', mimeTypes: ['image/*'], name: '所有圖片' },
  {
    id: 'word',
    mimeTypes: [
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    name: 'Word',
  },
  {
    id: 'excel',
    mimeTypes: [
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    name: 'Excel',
  },
  {
    id: 'powerpoint',
    mimeTypes: [
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ],
    name: 'PowerPoint',
  },
  { id: 'csv', mimeTypes: ['text/csv'], name: 'CSV' },
  { id: 'text', mimeTypes: ['text/plain'], name: '純文字' },
  {
    id: 'zip',
    mimeTypes: ['application/zip', 'application/x-zip-compressed'],
    name: 'ZIP 壓縮檔',
  },
];

/** Readable names of the image types older forms list one by one. */
const FILE_TYPE_NAMES: Readonly<Record<string, string>> = {
  'image/gif': 'GIF 圖片',
  'image/heic': 'HEIC 圖片',
  'image/jpeg': 'JPG 圖片',
  'image/png': 'PNG 圖片',
  'image/webp': 'WebP 圖片',
};

/**
 * The 可上傳的檔案類型 select. A preset is picked when every MIME type it
 * stands for is stored; a stored type no preset covers (typed into the JSON)
 * is listed by its own name, so it is kept and can be removed.
 */
export function readFileTypeChoice(
  mimeTypes: readonly string[] | undefined,
): Readonly<{
  options: readonly FileTypeOption[];
  selected: readonly FileTypeOption[];
}> {
  const stored = [...new Set(mimeTypes ?? [])];
  const picked = FILE_TYPE_PRESETS.filter((preset) =>
    preset.mimeTypes.every((mimeType) => stored.includes(mimeType)),
  );
  const covered = picked.flatMap((preset) => preset.mimeTypes);
  const others = stored
    .filter((mimeType) => !covered.includes(mimeType))
    .map((mimeType): FileTypeOption => ({
      id: mimeType,
      name: FILE_TYPE_NAMES[mimeType] ?? mimeType,
    }));
  const toOption = ({ id, name }: FileTypeOption): FileTypeOption => ({
    id,
    name,
  });

  return {
    options: [...FILE_TYPE_PRESETS.map(toOption), ...others],
    selected: [...picked.map(toOption), ...others],
  };
}

/** The MIME types the picked options store; `undefined` when none is picked. */
export function readFileTypeMimeTypes(
  optionIds: readonly string[],
): readonly string[] | undefined {
  const mimeTypes = [
    ...new Set(
      optionIds.flatMap(
        (id) =>
          FILE_TYPE_PRESETS.find((preset) => preset.id === id)?.mimeTypes ?? [
            id,
          ],
      ),
    ),
  ];

  return mimeTypes.length > 0 ? mimeTypes : undefined;
}
