import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Download } from 'lucide-react';

const COMPONENT_SELECTOR = '[data-download-component], .glass-panel, section[aria-labelledby], article, figure, table';
const CONTROL_SELECTOR = 'button, a, input, select, textarea, summary';
const SCROLL_OVERFLOW = /^(auto|scroll|overlay)$/;
const EXPORT_BACKGROUND = '#070b13';
const MAX_RASTER_SIDE = 16_384;
const MAX_RASTER_PIXELS = 16_777_216;
const PDF_MARGIN = 12;
const PDF_MM_PER_CSS_PIXEL = 25.4 / 96;
const px = value => Math.ceil(value) + 'px';

function rasterScale(width, height) {
  return Math.min(2, MAX_RASTER_SIDE / Math.max(width, height), Math.sqrt(MAX_RASTER_PIXELS / (width * height)));
}

function findComponent(start, dashboard) {
  if (!(start instanceof Element)) return null;
  const marked = start.closest('[data-download-component]');
  if (marked && dashboard.contains(marked)) return marked;

  const control = start.closest(CONTROL_SELECTOR);
  for (let node = control?.parentElement || start; node && node !== dashboard; node = node.parentElement) {
    if (!(node instanceof HTMLElement)) continue;
    const isCard = node.classList.contains('border') &&
      ['rounded-xl', 'rounded-2xl', 'rounded-3xl'].some(name => node.classList.contains(name)) &&
      node.offsetWidth >= 100 && node.offsetHeight >= 48;
    if (node.matches(COMPONENT_SELECTOR) || isCard) return node;
  }
  return null;
}

function componentName(node) {
  const heading = node.querySelector('h1, h2, h3, h4, caption') ||
    node.parentElement?.closest('section, .glass-panel')?.querySelector('h1, h2, h3, h4');
  const label = node.dataset.downloadComponent || heading?.textContent || node.getAttribute('aria-label') ||
    node.querySelector('p')?.textContent || (node.tagName === 'TABLE' ? 'table' : 'component');
  return label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'component';
}

function fullScrollCapture(node) {
  const elements = [node, ...node.querySelectorAll('*')];
  const scrollAreas = elements.flatMap((element, index) => {
    if (!(element instanceof HTMLElement) || !element.offsetWidth || !element.offsetHeight) return [];
    const { overflowX, overflowY } = getComputedStyle(element);
    const horizontal = SCROLL_OVERFLOW.test(overflowX) && element.scrollWidth > element.clientWidth;
    const vertical = SCROLL_OVERFLOW.test(overflowY) && element.scrollHeight > element.clientHeight;
    return horizontal || vertical ? [{ element, index, horizontal, vertical }] : [];
  });
  if (!scrollAreas.length) return { node };

  // Expand a separate copy so exporting preserves the dashboard's layout and scroll position.
  const staging = document.createElement('div');
  staging.inert = true;
  Object.assign(staging.style, {
    position: 'fixed', top: '0', left: '-100000px', width: px(node.offsetWidth), pointerEvents: 'none',
  });
  const copy = node.cloneNode(true);
  const copies = [copy, ...copy.querySelectorAll('*')];
  const { font, color, colorScheme } = getComputedStyle(node);
  Object.assign(copy.style, {
    font, color, colorScheme, boxSizing: 'border-box', width: px(node.offsetWidth), maxWidth: 'none',
    height: 'auto', maxHeight: 'none', margin: '0',
  });
  staging.append(copy);
  document.body.append(staging);

  try {
    const originalBounds = node.getBoundingClientRect();
    for (const { element, index, horizontal, vertical } of scrollAreas.toReversed()) {
      const area = copies[index];
      area.style.overflow = 'visible';
      area.style.boxSizing = 'border-box';

      if (horizontal) {
        area.style.maxWidth = 'none';
        const borderWidth = area.offsetWidth - area.clientWidth;
        area.style.minWidth = px(Math.max(element.scrollWidth, area.scrollWidth) + borderWidth);
      }
      if (vertical) {
        area.style.height = 'auto';
        area.style.maxHeight = 'none';
        const borderHeight = area.offsetHeight - area.clientHeight;
        area.style.minHeight = px(Math.max(area.clientHeight, area.scrollHeight) + borderHeight);
      }

      for (let parent = area.parentElement; parent !== staging; parent = parent.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(parent);
        if ((horizontal && overflowX !== 'visible') || (vertical && overflowY !== 'visible')) {
          parent.style.overflow = 'visible';
        }
      }
    }

    const copyLeft = copy.getBoundingClientRect().left;
    const width = Math.ceil(scrollAreas.reduce((requiredWidth, { element, index, horizontal }) => {
      if (!horizontal) return requiredWidth;
      const rightInset = Math.max(0, originalBounds.right - element.getBoundingClientRect().right);
      const expandedRight = copies[index].getBoundingClientRect().right;
      return Math.max(requiredWidth, expandedRight - copyLeft + rightInset);
    }, Math.max(copy.offsetWidth, copy.scrollWidth + copy.offsetWidth - copy.clientWidth)));
    copy.style.width = px(width);

    const copyBounds = copy.getBoundingClientRect();
    const height = scrollAreas.reduce((requiredHeight, { element, index }) => {
      const originalBottom = element.getBoundingClientRect().bottom;
      const bottomInset = Math.max(0, originalBounds.bottom - originalBottom);
      const expandedBottom = copies[index].getBoundingClientRect().bottom;
      return Math.max(requiredHeight, expandedBottom - copyBounds.top + bottomInset);
    }, Math.max(copy.offsetHeight, copy.scrollHeight + copy.offsetHeight - copy.clientHeight));

    return { node: copy, width, height: Math.ceil(height), dispose: () => staging.remove() };
  } catch (error) {
    staging.remove();
    throw error;
  }
}

async function componentPdf(node, options, toSvg) {
  const { width, height } = options;
  const orientation = width * PDF_MM_PER_CSS_PIXEL > 210 - PDF_MARGIN * 2 ? 'landscape' : 'portrait';
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ format: 'a4', orientation, unit: 'mm', compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const scale = Math.min(PDF_MM_PER_CSS_PIXEL, (pageWidth - PDF_MARGIN * 2) / width);
  const pageContentHeight = Math.floor((pageHeight - PDF_MARGIN * 2) / scale);
  const left = (pageWidth - width * scale) / 2;

  const top = node.getBoundingClientRect().top;
  const breakPoints = [...node.querySelectorAll('tr, li, article, .border.rounded-xl, .border.rounded-2xl')]
    .map(row => Math.ceil(row.getBoundingClientRect().bottom - top))
    .sort((a, b) => a - b);

  // Keep the full layout in the SVG, and render only the region needed for each page.
  const dataUrl = await toSvg(node, options);
  const markup = decodeURIComponent(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const svg = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
  svg.firstElementChild.setAttribute('width', width);
  svg.firstElementChild.setAttribute('height', height);
  const serializer = new XMLSerializer();
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { alpha: false });

  for (let start = 0; start < height;) {
    const limit = Math.min(start + pageContentHeight, height);
    const end = limit === height ? height
      : breakPoints.findLast(bottom => bottom <= limit && bottom >= start + pageContentHeight * 0.88) ?? limit;
    const sliceHeight = end - start;
    const pixelRatio = rasterScale(width, sliceHeight);
    canvas.width = Math.max(1, Math.floor(width * pixelRatio));
    canvas.height = Math.max(1, Math.floor(sliceHeight * pixelRatio));
    svg.setAttribute('width', canvas.width);
    svg.setAttribute('height', canvas.height);
    svg.setAttribute('viewBox', `0 ${start} ${width} ${sliceHeight}`);
    const image = new Image();
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(serializer.serializeToString(svg));
    await image.decode();
    context.fillStyle = EXPORT_BACKGROUND;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0);

    if (start > 0) pdf.addPage();
    pdf.addImage(canvas, 'PNG', left, PDF_MARGIN, width * scale, sliceHeight * scale, undefined, 'FAST');
    start = end;
  }

  return pdf.output('blob');
}

async function downloadComponent(node, format) {
  const name = componentName(node);
  const capture = fullScrollCapture(node);
  const { width = node.offsetWidth, height = node.offsetHeight } = capture;
  let blob;
  try {
    const { toBlob, toSvg } = await import('html-to-image');
    blob = format === 'pdf'
      ? await componentPdf(capture.node, { width, height, backgroundColor: EXPORT_BACKGROUND }, toSvg)
      : await toBlob(capture.node, { width, height, backgroundColor: EXPORT_BACKGROUND, pixelRatio: rasterScale(width, height) });
  } finally {
    capture.dispose?.();
  }
  if (!blob?.size) throw new Error('Component export returned an empty file');

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name + '.' + format;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export default function AdminComponentDownload({ contentRef }) {
  const [mode, setMode] = useState('idle');
  const [format, setFormat] = useState('png');
  const [notice, setNotice] = useState('');
  const optionsId = useId();
  const wrapperRef = useRef(null);
  const buttonRef = useRef(null);
  const firstOptionRef = useRef(null);

  useEffect(() => {
    if (mode !== 'formats') return;
    firstOptionRef.current?.focus();

    const dismissOnOutsideClick = (event) => {
      if (!wrapperRef.current?.contains(event.target)) setMode('idle');
    };
    const dismissOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setMode('idle');
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', dismissOnOutsideClick);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOnOutsideClick);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [mode]);

  useEffect(() => {
    const content = contentRef.current;
    if (mode !== 'select' || !content) return;
    let highlighted = null;
    let captured = false;

    const highlight = (node) => {
      if (node === highlighted) return;
      highlighted?.removeAttribute('data-download-highlight');
      highlighted = node;
      highlighted?.setAttribute('data-download-highlight', '');
    };
    const deactivate = () => {
      highlight(null);
      content.removeAttribute('data-download-selecting');
    };
    const updateHighlight = (event) => highlight(findComponent(event.target, content));
    const clearHighlight = () => highlight(null);
    const suppressControl = (event) => {
      if (event.target instanceof Element && event.target.closest(CONTROL_SELECTOR)) event.preventDefault();
    };
    const cancelOnEscape = (event) => {
      if (event.key !== 'Escape' || captured) return;
      event.preventDefault();
      deactivate();
      setMode('idle');
      buttonRef.current?.focus();
    };
    const selectComponent = async (event) => {
      event.preventDefault();
      event.stopPropagation();
      const node = findComponent(event.target, content);
      if (!node || captured) return;

      captured = true;
      deactivate();
      setMode('export');
      try {
        await downloadComponent(node, format);
        setNotice('Download started.');
      } catch (error) {
        console.error('Component export failed:', error);
        setNotice('Couldn’t export this component. Try again.');
      } finally {
        setMode('idle');
      }
    };

    content.setAttribute('data-download-selecting', '');
    content.addEventListener('pointermove', updateHighlight);
    content.addEventListener('pointerleave', clearHighlight);
    content.addEventListener('focusin', updateHighlight);
    content.addEventListener('mousedown', suppressControl, true);
    content.addEventListener('click', selectComponent, true);
    document.addEventListener('keydown', cancelOnEscape);

    return () => {
      deactivate();
      content.removeEventListener('pointermove', updateHighlight);
      content.removeEventListener('pointerleave', clearHighlight);
      content.removeEventListener('focusin', updateHighlight);
      content.removeEventListener('mousedown', suppressControl, true);
      content.removeEventListener('click', selectComponent, true);
      document.removeEventListener('keydown', cancelOnEscape);
    };
  }, [contentRef, format, mode]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const isSelecting = mode === 'select';
  const isChoosingFormat = mode === 'formats';
  const formatLabel = format.toUpperCase();
  const message = isSelecting ? `Choose a component to download as ${formatLabel}. Esc cancels.`
    : mode === 'export' ? `Preparing ${formatLabel}…` : notice;

  return (
    <div ref={wrapperRef} data-download-overlay={isChoosingFormat || message ? '' : undefined} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={isSelecting ? 'Cancel component selection' : 'Download component'}
        aria-expanded={isChoosingFormat}
        aria-controls={isChoosingFormat ? optionsId : undefined}
        title={isSelecting ? 'Cancel component selection' : 'Download component'}
        disabled={mode === 'export'}
        onClick={() => {
          setNotice('');
          setMode(isSelecting || isChoosingFormat ? 'idle' : 'formats');
        }}
        className={'inline-flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-sky-400 disabled:opacity-60 ' +
          (isSelecting ? 'border-sky-400/60 bg-sky-500/15 text-sky-200' : 'border-white/10 bg-slate-900/60 text-slate-200 hover:border-sky-400/40 hover:text-white')}
      >
        <Download size={15} aria-hidden="true" />
        <span className="hidden sm:inline">{isSelecting ? 'Cancel' : 'Download'}</span>
        {!isSelecting && <ChevronDown size={12} aria-hidden="true" />}
      </button>
      {isChoosingFormat && (
        <div id={optionsId} className="absolute right-0 top-full z-20 mt-2 w-44 rounded-lg border border-slate-700 bg-slate-900 p-1 shadow-lg">
          {['pdf', 'png'].map((option, index) => (
            <button
              key={option}
              ref={index === 0 ? firstOptionRef : undefined}
              type="button"
              onClick={() => {
                buttonRef.current?.focus();
                setFormat(option);
                setMode('select');
              }}
              className="block w-full rounded-md px-3 py-2 text-left text-xs font-semibold text-slate-200 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              Download as {option.toUpperCase()}
            </button>
          ))}
        </div>
      )}
      <div role="status" className={message
        ? 'absolute right-0 top-full z-20 mt-2 w-52 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs leading-5 text-slate-200 shadow-lg'
        : 'sr-only'}>
        {message}
      </div>
    </div>
  );
}
