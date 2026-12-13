import { useRef, useState } from 'react';
import { resizeImage } from '../utils/image';
import { PRESET_COLORS, swatchOf } from '../utils/colors';

/**
 * Colours of one product. Each colour has its own picture (link or uploaded photo) and its own stock,
 * e.g. Yellow 5 pairs, Blue 4, Red 3. The product's total stock is the sum.
 * value: [{ color, imageUrl, stockQuantity }]   onChange(nextArray)
 */
export default function ColorVariantsEditor({ value = [], onChange, accent = 'purple', unit = 'pcs' }) {
  const [error, setError] = useState('');
  const fileRefs = useRef({});
  const ring = accent === 'rose' ? 'focus:ring-rose-400' : 'focus:ring-purple-400';
  const btn = accent === 'rose' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-purple-600 hover:bg-purple-700';
  const input = `w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 ${ring}`;

  const update = (i, patch) => onChange(value.map((v, k) => (k === i ? { ...v, ...patch } : v)));
  const remove = (i) => onChange(value.filter((_, k) => k !== i));
  const add = (color = '') => {
    if (color && value.some((v) => v.color.toLowerCase() === color.toLowerCase())) return;
    onChange([...value, { color, imageUrl: '', stockQuantity: 0 }]);
  };
  const upload = async (i, file) => {
    setError('');
    try {
      update(i, { imageUrl: await resizeImage(file) });
    } catch (e) {
      setError(e.message);
    }
  };

  const total = value.reduce((s, v) => s + (Number(v.stockQuantity) || 0), 0);
  const unused = PRESET_COLORS.filter((c) => !value.some((v) => v.color.toLowerCase() === c.toLowerCase()));

  return (
    <div className="space-y-3">
      {value.length === 0 && (
        <p className="text-sm text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-xl p-4">
          No colours yet. Add each colour you have, with its own photo and how many pieces of that colour are in stock.
          Customers on the online store will see the photo change when they pick a colour, and the bill will ask which colour was sold.
        </p>
      )}

      {value.map((v, i) => (
        <div key={i} className="grid grid-cols-12 gap-3 items-center bg-slate-50 border border-slate-200 rounded-xl p-3">
          <div className="col-span-12 sm:col-span-2 flex justify-center">
            {v.imageUrl ? (
              <img src={v.imageUrl} alt={v.color} className="w-16 h-16 object-cover rounded-lg bg-white border border-slate-200" />
            ) : (
              <div className="w-16 h-16 rounded-lg border-2 border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400 text-center px-1">No photo</div>
            )}
          </div>
          <div className="col-span-6 sm:col-span-3">
            <label className="text-[11px] font-bold text-slate-500 uppercase">Colour</label>
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full border border-slate-300 shrink-0" style={{ background: swatchOf(v.color) }} />
              <input value={v.color} onChange={(e) => update(i, { color: e.target.value.replace(/,/g, '') })} list="ms-colour-names" placeholder="e.g. Yellow" className={input} maxLength={50} />
            </div>
          </div>
          <div className="col-span-6 sm:col-span-2">
            <label className="text-[11px] font-bold text-slate-500 uppercase">Stock ({unit})</label>
            <input type="number" min="0" step="1" value={v.stockQuantity} onChange={(e) => update(i, { stockQuantity: e.target.value === '' ? '' : Math.max(0, Math.trunc(Number(e.target.value))) })} className={input} />
          </div>
          <div className="col-span-10 sm:col-span-4">
            <label className="text-[11px] font-bold text-slate-500 uppercase">Photo of this colour</label>
            <div className="flex gap-2">
              <input value={v.imageUrl && v.imageUrl.startsWith('data:') ? '(uploaded photo)' : v.imageUrl} readOnly={v.imageUrl?.startsWith('data:')}
                onChange={(e) => update(i, { imageUrl: e.target.value })} placeholder="https://... or upload" className={input} />
              <button type="button" onClick={() => fileRefs.current[i]?.click()} className="px-3 py-2 text-xs font-bold bg-slate-800 text-white rounded-lg hover:bg-slate-700 whitespace-nowrap">Upload</button>
              {v.imageUrl && <button type="button" onClick={() => update(i, { imageUrl: '' })} className="px-2 text-xs text-slate-500 hover:text-red-600" title="Remove photo">✕</button>}
              <input ref={(el) => { fileRefs.current[i] = el; }} type="file" accept="image/*" className="hidden" onChange={(e) => { if (e.target.files?.[0]) upload(i, e.target.files[0]); e.target.value = ''; }} />
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 flex justify-end pt-4">
            <button type="button" onClick={() => remove(i)} className="w-8 h-8 rounded-lg text-red-500 hover:bg-red-50" title="Remove colour">🗑</button>
          </div>
        </div>
      ))}

      <datalist id="ms-colour-names">{PRESET_COLORS.map((c) => <option key={c} value={c} />)}</datalist>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => add('')} className={`px-4 py-2 text-white rounded-xl text-sm font-bold ${btn}`}>+ Add colour</button>
        {unused.slice(0, 8).map((c) => (
          <button key={c} type="button" onClick={() => add(c)} className="flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 hover:border-slate-400">
            <span className="w-3 h-3 rounded-full border border-slate-300" style={{ background: swatchOf(c) }} /> {c}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {value.length > 0 && (
        <p className="text-sm font-bold text-slate-700">
          Total stock: <span className="text-slate-900">{total} {unit}</span>
          <span className="font-normal text-slate-500"> ({value.filter((v) => v.color).map((v) => `${v.color} ${Number(v.stockQuantity) || 0}`).join(', ')})</span>
        </p>
      )}
    </div>
  );
}

/** Checks the colour rows before saving. Returns an error message or ''. */
export function validateVariants(list) {
  const seen = new Set();
  for (const v of list) {
    const c = String(v.color || '').trim();
    if (!c) return 'Every colour needs a name.';
    if (seen.has(c.toLowerCase())) return `Colour "${c}" is listed twice.`;
    seen.add(c.toLowerCase());
    if (!Number.isInteger(Number(v.stockQuantity)) || Number(v.stockQuantity) < 0) return `Stock for ${c} must be 0 or more.`;
  }
  return '';
}
export const cleanVariants = (list) => list.map((v) => ({ color: String(v.color).trim(), imageUrl: v.imageUrl || '', stockQuantity: Number(v.stockQuantity) || 0 }));
