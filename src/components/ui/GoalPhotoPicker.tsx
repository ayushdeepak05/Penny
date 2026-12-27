import { useEffect, useRef, useState } from 'react';
import { Check, Crop, Image as ImageIcon, Loader2, Search, Upload, X, ZoomIn } from 'lucide-react';
import {
  COVER_IMAGES,
  type CoverAttribution,
  type GoalCategory,
  type UnsplashPhotoOption,
} from '../../shared/types.ts';
import { api } from '../../lib/api.ts';

interface GoalPhotoPickerProps {
  goalName: string;
  category: GoalCategory;
  value: string;
  attribution: CoverAttribution | null;
  onChange: (url: string, attribution: CoverAttribution | null) => void;
}

const ACCEPTED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const CROP_OUTPUT_W = 1280;
const CROP_OUTPUT_H = 720;

export function GoalPhotoPicker({
  goalName,
  category,
  value,
  attribution,
  onChange,
}: GoalPhotoPickerProps) {
  const [photos, setPhotos] = useState<UnsplashPhotoOption[]>([]);
  const [unsplashConfigured, setUnsplashConfigured] = useState<boolean | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [manualQuery, setManualQuery] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [activeTab, setActiveTab] = useState<'unsplash' | 'presets'>('unsplash');

  // Client-side 16:9 cropper state
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropImgSize, setCropImgSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastAutoQueryRef = useRef('');

  const runSearch = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (trimmed.length < 2) return;
    setSearching(true);
    setSearchError('');
    try {
      const result = await api.searchUnsplash(trimmed);
      setUnsplashConfigured(result.configured);
      setPhotos(result.photos ?? []);
      if (!result.configured) {
        setActiveTab('presets');
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Unable to search photos right now.');
    } finally {
      setSearching(false);
    }
  };

  // Debounced auto-search after user stops typing the goal name
  useEffect(() => {
    const trimmed = goalName.trim();
    if (trimmed.length < 3) return;
    if (trimmed.toLowerCase() === lastAutoQueryRef.current.toLowerCase()) return;

    const timer = window.setTimeout(() => {
      lastAutoQueryRef.current = trimmed;
      void runSearch(trimmed);
    }, 650);

    return () => window.clearTimeout(timer);
  }, [goalName]);

  const handleSelectUnsplash = (photo: UnsplashPhotoOption) => {
    const attr: CoverAttribution = {
      source: 'unsplash',
      photographerName: photo.photographerName,
      photographerUrl: photo.photographerUrl,
      unsplashUrl: photo.unsplashUrl,
      downloadLocation: photo.downloadLocation,
    };
    onChange(photo.regularUrl, attr);
    if (photo.downloadLocation) {
      void api.trackUnsplashDownload(photo.downloadLocation).catch(() => {});
    }
  };

  const handleFileChosen = (event: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!ACCEPTED_MIME.includes(file.type)) {
      setUploadError('Please choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('Image must be 5 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setUploadError('Could not read the selected image.');
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        setCropImgSize({ w: img.naturalWidth, h: img.naturalHeight });
        setZoom(1);
        setOffset({ x: 0, y: 0 });
        setCropSrc(dataUrl);
      };
      img.onerror = () => setUploadError('Could not decode the image file.');
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleConfirmCrop = async () => {
    if (!cropSrc || !cropImgSize) return;
    setUploading(true);
    setUploadError('');
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image load failed'));
        el.src = cropSrc;
      });

      const canvas = document.createElement('canvas');
      canvas.width = CROP_OUTPUT_W;
      canvas.height = CROP_OUTPUT_H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is unavailable in this browser.');

      // Cover-fit source image into 16:9 canvas with user pan & zoom
      const baseScale = Math.max(CROP_OUTPUT_W / img.naturalWidth, CROP_OUTPUT_H / img.naturalHeight);
      const scale = baseScale * zoom;
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const maxOffX = Math.max(0, (drawW - CROP_OUTPUT_W) / 2);
      const maxOffY = Math.max(0, (drawH - CROP_OUTPUT_H) / 2);
      const clampedX = Math.max(-maxOffX, Math.min(maxOffX, offset.x * (CROP_OUTPUT_W / 360)));
      const clampedY = Math.max(-maxOffY, Math.min(maxOffY, offset.y * (CROP_OUTPUT_H / 202.5)));

      const dx = (CROP_OUTPUT_W - drawW) / 2 + clampedX;
      const dy = (CROP_OUTPUT_H - drawH) / 2 + clampedY;

      ctx.fillStyle = '#12102B';
      ctx.fillRect(0, 0, CROP_OUTPUT_W, CROP_OUTPUT_H);
      ctx.drawImage(img, dx, dy, drawW, drawH);

      const croppedDataUrl = canvas.toDataURL('image/jpeg', 0.86);
      const res = await api.uploadGoalCover(croppedDataUrl);
      onChange(res.url, { source: 'upload' });
      setCropSrc(null);
      setCropImgSize(null);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload cropped image.');
    } finally {
      setUploading(false);
    }
  };

  const categoryFallback = COVER_IMAGES.find((c) => c.category === category) ?? COVER_IMAGES[0];

  return (
    <div className="space-y-3">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg bg-[#F4ECE1] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('unsplash')}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              activeTab === 'unsplash'
                ? 'bg-white text-[#12102B] shadow-xs'
                : 'text-[#5D5878] hover:text-[#12102B]'
            }`}
          >
            Search photos
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('presets')}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              activeTab === 'presets'
                ? 'bg-white text-[#12102B] shadow-xs'
                : 'text-[#5D5878] hover:text-[#12102B]'
            }`}
          >
            Presets
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChosen}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#12102B]/20 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#12102B] hover:border-[#12102B]/40 hover:bg-[#FFF8F0]"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload my own
          </button>
        </div>
      </div>

      {uploadError ? (
        <p className="rounded-lg border border-[#E5484D]/25 bg-[#FEECEE] px-3 py-2 text-xs text-[#B4232C]">
          {uploadError}
        </p>
      ) : null}

      {/* Selected Preview */}
      {value ? (
        <div className="relative aspect-[16/9] max-h-40 w-full overflow-hidden rounded-xl border border-[#12102B]/12 bg-[#12102B]">
          <img
            src={value}
            alt="Selected goal cover"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          {attribution?.source === 'unsplash' && attribution.photographerName ? (
            <div className="absolute bottom-2 left-2 rounded-md bg-[#12102B]/70 px-2 py-1 text-[10px] text-[#FFF8F0] backdrop-blur-xs">
              Photo by{' '}
              <a
                href={attribution.photographerUrl || 'https://unsplash.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-[#FF7AAE]"
              >
                {attribution.photographerName}
              </a>{' '}
              on{' '}
              <a
                href={attribution.unsplashUrl || 'https://unsplash.com'}
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-[#FF7AAE]"
              >
                Unsplash
              </a>
            </div>
          ) : null}
          {attribution?.source === 'upload' ? (
            <div className="absolute bottom-2 left-2 rounded-md bg-[#12102B]/70 px-2 py-1 text-[10px] text-[#FFF8F0] backdrop-blur-xs">
              Custom upload
            </div>
          ) : null}
        </div>
      ) : null}

      {activeTab === 'unsplash' ? (
        <div className="space-y-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(manualQuery || goalName);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#5D5878]" />
              <input
                type="text"
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
                placeholder={goalName ? `Search "${goalName}"...` : 'Search Unsplash photos...'}
                className="penny-input w-full py-1.5 pl-8 pr-3 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="penny-btn penny-btn-cream inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Search'}
            </button>
          </form>

          {searchError ? (
            <p className="text-xs text-[#B4232C]">{searchError}</p>
          ) : unsplashConfigured === false ? (
            <div className="rounded-xl border border-[#12102B]/12 bg-[#FFF8F0] px-3 py-3 text-xs text-[#5D5878]">
              Unsplash search is not configured yet (<span className="font-money">UNSPLASH_ACCESS_KEY</span>).
              You can upload your own photo (JPG, PNG, WebP up to 5 MB) or pick a curated preset below.
            </div>
          ) : photos.length > 0 ? (
            <div className="grid grid-cols-3 gap-2">
              {photos.slice(0, 6).map((photo) => {
                const selected = value === photo.regularUrl;
                return (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => handleSelectUnsplash(photo)}
                    className={`group relative aspect-[16/10] overflow-hidden rounded-lg border text-left transition-all ${
                      selected
                        ? 'border-[#12102B] ring-2 ring-[#FF7AAE]'
                        : 'border-[#12102B]/12 hover:border-[#12102B]/40'
                    }`}
                  >
                    <img
                      src={photo.thumbUrl}
                      alt={photo.alt}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    {selected ? (
                      <span className="absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#12102B] text-[#FFF8F0]">
                        <Check className="h-3 w-3" />
                      </span>
                    ) : null}
                    <span className="absolute inset-x-0 bottom-0 truncate bg-[#12102B]/65 px-1.5 py-0.5 text-[9px] text-[#FFF8F0] opacity-0 transition-opacity group-hover:opacity-100">
                      {photo.photographerName}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : searching ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-[#12102B]/10 bg-[#FFF8F0] py-6 text-xs text-[#5D5878]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Searching photos...
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-xs text-[#5D5878]">
              <ImageIcon className="h-3.5 w-3.5 shrink-0" />
              Type a goal name above and matching photo options will appear automatically.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {COVER_IMAGES.map((img) => {
            const selected = value === img.url;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => onChange(img.url, { source: 'preset' })}
                className={`relative aspect-[16/10] overflow-hidden rounded-lg border transition-all ${
                  selected
                    ? 'border-[#12102B] ring-2 ring-[#FF7AAE]'
                    : 'border-[#12102B]/12 hover:border-[#12102B]/40'
                }`}
              >
                <img src={img.url} alt={img.label} className="h-full w-full object-cover" />
                {selected ? (
                  <span className="absolute right-1 top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#12102B] text-[#FFF8F0]">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                ) : null}
              </button>
            );
          })}
          {!value ? (
            <button
              type="button"
              onClick={() => onChange(categoryFallback.url, { source: 'preset' })}
              className="col-span-full text-left text-xs font-medium text-[#5D5878] underline"
            >
              Use default {category.toLowerCase()} cover
            </button>
          ) : null}
        </div>
      )}

      {/* 16:9 Interactive Crop Modal */}
      {cropSrc && cropImgSize ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Crop goal cover image"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#12102B]/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#12102B]/15 bg-white p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crop className="h-4 w-4 text-[#12102B]" />
                <h3 className="font-display text-base font-bold text-[#12102B]">Crop cover (16:9)</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCropSrc(null);
                  setCropImgSize(null);
                }}
                className="rounded-lg p-1 text-[#5D5878] hover:bg-[#F4ECE1]"
                aria-label="Cancel crop"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              className="relative mx-auto aspect-[16/9] w-full max-w-[360px] cursor-grab overflow-hidden rounded-xl border border-[#12102B]/20 bg-[#12102B] select-none active:cursor-grabbing"
              onPointerDown={(e) => {
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                dragRef.current = {
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: offset.x,
                  origY: offset.y,
                };
              }}
              onPointerMove={(e) => {
                if (!dragRef.current) return;
                const dx = e.clientX - dragRef.current.startX;
                const dy = e.clientY - dragRef.current.startY;
                setOffset({
                  x: Math.max(-140, Math.min(140, dragRef.current.origX + dx)),
                  y: Math.max(-90, Math.min(90, dragRef.current.origY + dy)),
                });
              }}
              onPointerUp={() => {
                dragRef.current = null;
              }}
            >
              <img
                src={cropSrc}
                alt="Crop preview"
                draggable={false}
                style={{
                  transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="mt-4 flex items-center gap-3">
              <ZoomIn className="h-4 w-4 shrink-0 text-[#5D5878]" />
              <input
                type="range"
                min={1}
                max={2.6}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="coin-slider flex-1"
                aria-label="Zoom image"
              />
              <span className="w-10 text-right font-money text-xs font-medium text-[#5D5878]">
                {zoom.toFixed(1)}x
              </span>
            </div>

            <p className="mt-2 text-[11px] text-[#5D5878]">
              Drag the image to reposition it inside the 16:9 frame. Max 5 MB (JPG, PNG, WebP).
            </p>

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCropSrc(null);
                  setCropImgSize(null);
                }}
                className="penny-btn penny-btn-cream px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={handleConfirmCrop}
                className="penny-btn penny-btn-ink inline-flex items-center gap-1.5 px-4 py-2 text-xs"
              >
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save cover
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
