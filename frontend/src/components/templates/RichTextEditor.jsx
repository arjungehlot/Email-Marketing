import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Bold, Eraser, Image as ImageIcon, Italic, Link2, List, ListOrdered, Minus, MousePointerClick, Redo2, Underline, Undo2 } from 'lucide-react';
import { Field, Modal } from '../common/ui.jsx';

const FONTS = [['Arial', 'Arial, Helvetica, sans-serif'], ['Georgia', 'Georgia, serif'], ['Verdana', 'Verdana, Geneva, sans-serif'], ['Times New Roman', '"Times New Roman", Times, serif'], ['Courier New', '"Courier New", monospace']];
const SIZES = [12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 40];
const BUTTON_COLORS = [['Blue', '#2563EB'], ['Green', '#16A34A'], ['Purple', '#7C3AED'], ['Red', '#DC2626'], ['Dark', '#0F172A']];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Only http(s), mailto and tel links are allowed. */
export function safeUrl(u) {
  const v = String(u || '').trim();
  if (!v) return '';
  if (/^(https?:\/\/|mailto:|tel:)/i.test(v)) return v;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return ''; // javascript:, data:, ...
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? `mailto:${v}` : `https://${v}`;
}

/** execCommand leaves <font> tags behind; turn them into email-safe spans with inline styles. */
function normalize(root, pxSize) {
  const made = [];
  root.querySelectorAll('font').forEach((f) => {
    const span = document.createElement('span');
    if (f.getAttribute('size') === '7' && pxSize) span.style.fontSize = `${pxSize}px`;
    if (f.getAttribute('color')) span.style.color = f.getAttribute('color');
    if (f.getAttribute('face')) span.style.fontFamily = f.getAttribute('face');
    while (f.firstChild) span.appendChild(f.firstChild);
    f.replaceWith(span);
    made.push(span);
    if (span.style.fontSize) span.querySelectorAll('[style*="font-size"]').forEach((e) => e.style.removeProperty('font-size'));
  });
  root.querySelectorAll('span').forEach((s) => {
    if (!s.getAttribute('style')?.trim() && !s.attributes.length) s.replaceWith(...s.childNodes);
    else if (s.hasAttribute('style') && !s.getAttribute('style').trim()) s.removeAttribute('style');
  });
  return made.filter((m) => m.isConnected);
}

/** Adds the inline styles every email client needs; never overrides what the user chose. */
export function cleanHtml(root) {
  const c = root.cloneNode(true);
  c.querySelectorAll('[contenteditable]').forEach((e) => e.removeAttribute('contenteditable'));
  c.querySelectorAll('[data-mf-btn]').forEach((e) => e.removeAttribute('data-mf-btn'));
  const def = (el, props) => { for (const [k, v] of Object.entries(props)) if (!el.style.getPropertyValue(k)) el.style.setProperty(k, v); };
  c.querySelectorAll('p,div').forEach((e) => { if (!e.closest('table')) def(e, { margin: '0 0 14px' }); });
  c.querySelectorAll('h1').forEach((e) => def(e, { margin: '0 0 12px', 'font-size': '28px', 'line-height': '1.3', color: '#0F172A' }));
  c.querySelectorAll('h2').forEach((e) => def(e, { margin: '0 0 12px', 'font-size': '22px', 'line-height': '1.3', color: '#0F172A' }));
  c.querySelectorAll('h3').forEach((e) => def(e, { margin: '0 0 10px', 'font-size': '18px', 'line-height': '1.3', color: '#0F172A' }));
  c.querySelectorAll('ul,ol').forEach((e) => def(e, { margin: '0 0 14px', 'padding-left': '22px' }));
  c.querySelectorAll('li').forEach((e) => def(e, { margin: '0 0 6px' }));
  c.querySelectorAll('hr').forEach((e) => def(e, { border: '0', 'border-top': '1px solid #E2E8F0', margin: '20px 0' }));
  c.querySelectorAll('a').forEach((e) => {
    if (!e.closest('table')) def(e, { color: '#2563EB', 'text-decoration': 'underline' });
    else def(e, { 'font-family': 'Arial,Helvetica,sans-serif', 'font-size': '15px' }); // browsers drop "redundant" inherited styles that Outlook needs
  });
  c.querySelectorAll('img').forEach((e) => def(e, { display: 'block', 'max-width': '100%', height: 'auto', border: '0' }));
  return c.innerHTML;
}

const buttonHtml = (label, url, color) =>
  `<div data-mf-btn="1" contenteditable="false" style="margin:0 0 14px;"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${color};border-radius:8px;"><a href="${esc(url)}" style="display:inline-block;padding:12px 22px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">${esc(label)}</a></td></tr></table></div><p><br></p>`;

function Tb({ title, active, onClick, children, disabled }) {
  return (
    <button type="button" title={title} aria-label={title} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      className={`h-8 min-w-8 px-1.5 grid place-items-center rounded-md text-[13px] transition-colors ${active ? 'bg-blue-100 text-blue-700' : 'text-slate-600 hover:bg-slate-100'}`}>
      {children}
    </button>
  );
}
const Sep = () => <span className="w-px h-5 bg-line mx-1" />;

/** Word-style editor: bold, italic, underline, font, size, colour, alignment, lists, links, buttons, images. */
export default function RichTextEditor({ value, onChange, variables = [], height = 380 }) {
  const ed = useRef(null);
  const last = useRef(null);
  const saved = useRef(null);
  const pending = useRef(16);
  const [fmt, setFmt] = useState({ bold: false, italic: false, underline: false, ul: false, ol: false, block: 'p', size: '', left: false, center: false, right: false });
  const [dlg, setDlg] = useState(null); // 'link' | 'button' | 'image'
  const [f, setF] = useState({ url: '', label: '', alt: '', color: '#2563EB' });

  useLayoutEffect(() => {
    document.execCommand('defaultParagraphSeparator', false, 'p');
    ed.current.innerHTML = value || '';
    last.current = value || '';
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (value !== last.current && ed.current) { ed.current.innerHTML = value || ''; last.current = value || ''; }
  }, [value]);

  useEffect(() => {
    const h = () => {
      const sel = window.getSelection();
      if (!sel.rangeCount || !ed.current?.contains(sel.anchorNode)) return;
      saved.current = sel.getRangeAt(0).cloneRange();
      const q = (c) => { try { return document.queryCommandState(c); } catch { return false; } };
      let block = 'p';
      try { block = (document.queryCommandValue('formatBlock') || 'p').toLowerCase().replace(/[<>]/g, ''); } catch { /* ignore */ }
      const el = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
      const px = el ? Math.round(parseFloat(getComputedStyle(el).fontSize)) : 0;
      setFmt({ bold: q('bold'), italic: q('italic'), underline: q('underline'), ul: q('insertUnorderedList'), ol: q('insertOrderedList'), left: q('justifyLeft'), center: q('justifyCenter'), right: q('justifyRight'), block: ['h1', 'h2', 'h3'].includes(block) ? block : 'p', size: SIZES.includes(px) ? String(px) : '' });
    };
    document.addEventListener('selectionchange', h);
    return () => document.removeEventListener('selectionchange', h);
  }, []);

  const emit = () => {
    const made = normalize(ed.current, pending.current);
    if (made.length) { // keep the text selected after a size change so the next action (colour, bold…) still applies to it
      const r = document.createRange();
      r.setStartBefore(made[0]);
      r.setEndAfter(made[made.length - 1]);
      const s2 = window.getSelection();
      s2.removeAllRanges();
      s2.addRange(r);
    }
    const html = cleanHtml(ed.current);
    const empty = !ed.current.textContent.trim() && !ed.current.querySelector('img,hr,table');
    last.current = empty ? '' : html;
    const sel = window.getSelection();
    if (sel.rangeCount && ed.current.contains(sel.anchorNode)) saved.current = sel.getRangeAt(0).cloneRange();
    onChange(last.current);
  };
  const restore = () => {
    ed.current.focus();
    if (saved.current) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(saved.current); }
  };
  const exec = (cmd, val = null, css = true) => {
    restore();
    document.execCommand('styleWithCSS', false, css);
    document.execCommand(cmd, false, val);
    emit();
  };
  const insertHtml = (html) => { restore(); document.execCommand('insertHTML', false, html); emit(); };

  const onPaste = (e) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;
    const lines = text.replace(/\r/g, '').split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`);
    document.execCommand('insertHTML', false, lines.length === 1 ? esc(text).replace(/\n/g, '<br>') : lines.join(''));
    emit();
  };

  const openDlg = (k) => {
    const sel = saved.current ? saved.current.toString() : '';
    setF({ url: '', label: k === 'button' ? sel || 'Click here' : sel, alt: '', color: '#2563EB' });
    setDlg(k);
  };
  const applyDlg = () => {
    const url = safeUrl(f.url);
    if (!url) return;
    if (dlg === 'link') {
      if (saved.current && !saved.current.collapsed) exec('createLink', url);
      else insertHtml(`<a href="${esc(url)}">${esc(f.label || url)}</a>`);
    } else if (dlg === 'button') insertHtml(buttonHtml(f.label || 'Click here', url, f.color));
    else if (dlg === 'image') {
      if (!/^https?:\/\//i.test(url)) return;
      insertHtml(`<img src="${esc(url)}" alt="${esc(f.alt)}" style="display:block;max-width:100%;height:auto;border:0;">`);
    }
    setDlg(null);
  };

  const setSize = (px) => { pending.current = Number(px); exec('fontSize', '7', false); };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 border-b border-line bg-slate-50 rounded-t-card">
        <Tb title="Undo" onClick={() => exec('undo')}><Undo2 size={15} /></Tb>
        <Tb title="Redo" onClick={() => exec('redo')}><Redo2 size={15} /></Tb>
        <Sep />
        <select aria-label="Text style" className="h-8 rounded-md border border-line bg-white text-[12.5px] px-1.5" value={fmt.block} onChange={(e) => exec('formatBlock', `<${e.target.value}>`)}>
          <option value="p">Normal text</option><option value="h1">Heading 1</option><option value="h2">Heading 2</option><option value="h3">Heading 3</option>
        </select>
        <select aria-label="Font" className="h-8 rounded-md border border-line bg-white text-[12.5px] px-1.5 ml-1" defaultValue="" onChange={(e) => { if (e.target.value) exec('fontName', e.target.value); e.target.value = ''; }}>
          <option value="">Font</option>{FONTS.map(([n, v]) => <option key={n} value={v}>{n}</option>)}
        </select>
        <select aria-label="Text size" className="h-8 rounded-md border border-line bg-white text-[12.5px] px-1.5 ml-1 w-[74px]" value={fmt.size} onChange={(e) => e.target.value && setSize(e.target.value)}>
          <option value="">Size</option>{SIZES.map((s) => <option key={s} value={s}>{s} px</option>)}
        </select>
        <Sep />
        <Tb title="Bold (Ctrl+B)" active={fmt.bold} onClick={() => exec('bold')}><Bold size={15} /></Tb>
        <Tb title="Italic (Ctrl+I)" active={fmt.italic} onClick={() => exec('italic')}><Italic size={15} /></Tb>
        <Tb title="Underline (Ctrl+U)" active={fmt.underline} onClick={() => exec('underline')}><Underline size={15} /></Tb>
        <label title="Text colour" className="h-8 w-8 grid place-items-center rounded-md hover:bg-slate-100 cursor-pointer relative" onMouseDown={(e) => e.preventDefault()}>
          <span className="text-[14px] font-bold leading-none text-slate-700 border-b-[3px] border-red-500 px-0.5">A</span>
          <input type="color" aria-label="Text colour" className="absolute inset-0 opacity-0 cursor-pointer" defaultValue="#334155" onChange={(e) => exec('foreColor', e.target.value)} />
        </label>
        <Sep />
        <Tb title="Align left" active={fmt.left} onClick={() => exec('justifyLeft')}><AlignLeft size={15} /></Tb>
        <Tb title="Align centre" active={fmt.center} onClick={() => exec('justifyCenter')}><AlignCenter size={15} /></Tb>
        <Tb title="Align right" active={fmt.right} onClick={() => exec('justifyRight')}><AlignRight size={15} /></Tb>
        <Tb title="Bullet list" active={fmt.ul} onClick={() => exec('insertUnorderedList')}><List size={15} /></Tb>
        <Tb title="Numbered list" active={fmt.ol} onClick={() => exec('insertOrderedList')}><ListOrdered size={15} /></Tb>
        <Sep />
        <Tb title="Add link" onClick={() => openDlg('link')}><Link2 size={15} /></Tb>
        <Tb title="Add button" onClick={() => openDlg('button')}><MousePointerClick size={15} /></Tb>
        <Tb title="Add image (from a web address)" onClick={() => openDlg('image')}><ImageIcon size={15} /></Tb>
        <Tb title="Add divider line" onClick={() => exec('insertHorizontalRule')}><Minus size={15} /></Tb>
        <Tb title="Clear formatting" onClick={() => exec('removeFormat')}><Eraser size={15} /></Tb>
      </div>
      {variables.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-3 py-1.5 border-b border-line text-[12px]">
          <span className="text-muted">Personalise — click to insert:</span>
          {variables.map((v) => (
            <button key={v} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { restore(); document.execCommand('insertText', false, `{{${v}}}`); emit(); }}
              className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 hover:bg-blue-100 font-mono">{`{{${v}}}`}</button>
          ))}
          <span className="text-muted hidden md:inline">→ replaced with each contact's own details</span>
        </div>
      )}
      <div ref={ed} className="rte px-5 py-4 overflow-auto outline-none rounded-b-card" style={{ height, minHeight: 200, resize: 'vertical' }} contentEditable suppressContentEditableWarning spellCheck data-placeholder="Start typing your message…" aria-label="Email message" onInput={emit} onBlur={emit} onPaste={onPaste} />

      <Modal center open={dlg !== null} onClose={() => setDlg(null)} width="max-w-md"
        title={dlg === 'link' ? 'Add link' : dlg === 'button' ? 'Add button' : 'Add image'}
        footer={<><button className="btn-outline" onClick={() => setDlg(null)}>Cancel</button><button className="btn-primary" disabled={!safeUrl(f.url) || (dlg === 'image' && !/^https?:\/\//i.test(safeUrl(f.url)))} onClick={applyDlg}>Insert</button></>}>
        <div className="space-y-3">
          {(dlg === 'button' || (dlg === 'link' && !(saved.current && !saved.current.collapsed))) && (
            <Field label={dlg === 'button' ? 'Button text' : 'Link text'}><input className="input" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></Field>
          )}
          <Field label={dlg === 'image' ? 'Image web address' : 'Web address (URL)'} hint={dlg === 'image' ? 'Use a public https:// link to a picture. To send a file, use Attachments instead.' : 'Example: https://yourwebsite.com/offer — or an email address'}>
            <input autoFocus className="input" placeholder="https://" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && applyDlg()} /></Field>
          {dlg === 'image' && <Field label="Description (for people who can't see images)"><input className="input" value={f.alt} onChange={(e) => setF({ ...f, alt: e.target.value })} /></Field>}
          {dlg === 'button' && (
            <Field label="Button colour"><div className="flex gap-2">{BUTTON_COLORS.map(([n, c]) => (
              <button key={c} type="button" title={n} onClick={() => setF({ ...f, color: c })} className={`h-8 w-8 rounded-full border-2 ${f.color === c ? 'border-ink' : 'border-transparent'}`} style={{ background: c }} />
            ))}</div></Field>
          )}
        </div>
      </Modal>
    </div>
  );
}
