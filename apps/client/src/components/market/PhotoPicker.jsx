import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { FieldError, SafeImage } from './MarketUI';
import { IMAGE_TYPES, imageFileError } from './marketUtils';

/**
 * Photo field for the post and stay composers. Keeps existing photos (edit mode) and new
 * files apart; new files are checked for type and the 10 MB limit before upload.
 */
export function PhotoPicker({ id, label, hint, existing = [], onRemoveExisting, files, onFilesChange, max, required = false, error }) {
  const inputRef = useRef(null);
  const [pickError, setPickError] = useState('');
  const previews = useMemo(() => files.map((file) => ({ file, url: URL.createObjectURL(file) })), [files]);
  useEffect(() => () => previews.forEach((preview) => URL.revokeObjectURL(preview.url)), [previews]);

  const total = existing.length + files.length;
  const addFiles = (list) => {
    const picked = [...list];
    const problems = picked.map(imageFileError).filter(Boolean);
    const valid = picked.filter((file) => !imageFileError(file));
    const room = Math.max(0, max - total);
    if (valid.length > room) problems.push(`You can add ${room} more photo${room === 1 ? '' : 's'} (up to ${max}).`);
    setPickError(problems.join(' '));
    if (valid.length && room) onFilesChange([...files, ...valid.slice(0, room)]);
  };

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span id={`${id}-label`} className="text-sm font-medium text-ink-strong">{label}{required && <span className="text-danger-ink"> *</span>}</span>
        <span className="text-xs text-ink-muted">{total}/{max} · JPG, PNG, WebP or GIF, up to 10 MB each</span>
      </div>
      {hint && <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>}
      <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4" role="list" aria-labelledby={`${id}-label`}>
        {existing.map((photo) => (
          <div key={photo._id} role="listitem" className="group relative aspect-square overflow-hidden rounded-lg border border-line">
            <SafeImage src={photo.url} width={300} className="h-full w-full object-cover" alt="" />
            <button type="button" onClick={() => onRemoveExisting(photo._id)} aria-label="Remove photo" className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/70 text-white hover:bg-slate-950/90">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
        {previews.map((preview, index) => (
          <div key={preview.url} role="listitem" className="relative aspect-square overflow-hidden rounded-lg border border-line">
            <img src={preview.url} alt="" className="h-full w-full object-cover" />
            <button type="button" onClick={() => onFilesChange(files.filter((_, i) => i !== index))} aria-label={`Remove ${preview.file.name}`} className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-slate-950/70 text-white hover:bg-slate-950/90">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
        {total < max && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-strong text-ink-muted transition-colors hover:border-ink-muted hover:text-ink-strong"
          >
            <ImagePlus className="h-6 w-6" aria-hidden="true" />
            <span className="text-xs font-medium">Add photos</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={IMAGE_TYPES.join(',')}
        multiple
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          addFiles(event.target.files || []);
          event.target.value = '';
        }}
      />
      <FieldError>{pickError || error}</FieldError>
    </div>
  );
}
