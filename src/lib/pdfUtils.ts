import html2pdf from 'html2pdf.js';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

/**
 * Converts OKLCH color parameters (Lightness, Chroma, Hue, Alpha) to standard rgb()/rgba() strings.
 */
export function oklchToRgb(lStr: string, cStr: string, hStr: string, aStr?: string): string {

  let l = parseFloat(lStr);
  if (lStr.endsWith('%')) l /= 100;

  let c = parseFloat(cStr);
  if (cStr.endsWith('%')) c /= 100;

  let h = parseFloat(hStr);

  let a = 1;
  if (aStr !== undefined && aStr !== null && aStr.trim() !== '') {
    a = parseFloat(aStr);
    if (aStr.endsWith('%')) a /= 100;
  }

  if (isNaN(l)) l = 0;
  if (isNaN(c)) c = 0;
  if (isNaN(h)) h = 0;
  if (isNaN(a)) a = 1;

  const hRad = (h * Math.PI) / 180;
  const a_val = c * Math.cos(hRad);
  const b_val = c * Math.sin(hRad);

  const l_s = l + 0.3963377774 * a_val + 0.2158037573 * b_val;
  const m_s = l - 0.1055613458 * a_val - 0.0638541728 * b_val;
  const s_s = l - 0.0894841775 * a_val - 1.291485548 * b_val;

  const L_lms = Math.pow(Math.max(0, l_s), 3);
  const M_lms = Math.pow(Math.max(0, m_s), 3);
  const S_lms = Math.pow(Math.max(0, s_s), 3);

  const r_linear = +4.0767416621 * L_lms - 3.3077115913 * M_lms + 0.2309699292 * S_lms;
  const g_linear = -1.2684380046 * L_lms + 2.6097574011 * M_lms - 0.3413193965 * S_lms;
  const b_linear = -0.0041960863 * L_lms - 0.7034186147 * M_lms + 1.707614701 * S_lms;

  const transfer = (x: number) =>
    x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.max(0, x), 1 / 2.4) - 0.055;

  const r = Math.min(255, Math.max(0, Math.round(transfer(r_linear) * 255)));
  const g = Math.min(255, Math.max(0, Math.round(transfer(g_linear) * 255)));
  const b = Math.min(255, Math.max(0, Math.round(transfer(b_linear) * 255)));

  if (a < 0.999) {
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  }
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Converts OKLAB color parameters (L, a, b, Alpha) to standard rgb()/rgba() strings.
 */
export function oklabToRgb(lStr: string, aStr: string, bStr: string, alphaStr?: string): string {
  let l = parseFloat(lStr);
  if (lStr.endsWith('%')) l /= 100;

  let a_val = parseFloat(aStr);
  if (aStr.endsWith('%')) a_val /= 100;

  let b_val = parseFloat(bStr);
  if (bStr.endsWith('%')) b_val /= 100;

  let alpha = 1;
  if (alphaStr !== undefined && alphaStr !== null && alphaStr.trim() !== '') {
    alpha = parseFloat(alphaStr);
    if (alphaStr.endsWith('%')) alpha /= 100;
  }

  if (isNaN(l)) l = 0;
  if (isNaN(a_val)) a_val = 0;
  if (isNaN(b_val)) b_val = 0;
  if (isNaN(alpha)) alpha = 1;

  const l_s = l + 0.3963377774 * a_val + 0.2158037573 * b_val;
  const m_s = l - 0.1055613458 * a_val - 0.0638541728 * b_val;
  const s_s = l - 0.0894841775 * a_val - 1.291485548 * b_val;

  const L_lms = Math.pow(Math.max(0, l_s), 3);
  const M_lms = Math.pow(Math.max(0, m_s), 3);
  const S_lms = Math.pow(Math.max(0, s_s), 3);

  const r_linear = +4.0767416621 * L_lms - 3.3077115913 * M_lms + 0.2309699292 * S_lms;
  const g_linear = -1.2684380046 * L_lms + 2.6097574011 * M_lms - 0.3413193965 * S_lms;
  const b_linear = -0.0041960863 * L_lms - 0.7034186147 * M_lms + 1.707614701 * S_lms;

  const transfer = (x: number) =>
    x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.max(0, x), 1 / 2.4) - 0.055;

  const r = Math.min(255, Math.max(0, Math.round(transfer(r_linear) * 255)));
  const g = Math.min(255, Math.max(0, Math.round(transfer(g_linear) * 255)));
  const b = Math.min(255, Math.max(0, Math.round(transfer(b_linear) * 255)));

  if (alpha < 0.999) {
    return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
  }
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Cache for 2D canvas context used for native browser color parsing.
 */
let _canvasColorCtx: CanvasRenderingContext2D | null = null;
function getCanvasColorContext(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!_canvasColorCtx) {
    try {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 1;
      _canvasColorCtx = c.getContext('2d');
    } catch {
      return null;
    }
  }
  return _canvasColorCtx;
}

/**
 * Universal color parser that converts modern CSS colors (OKLCH, OKLAB, color-mix, color(), etc.)
 * to standard #rrggbb, rgb(...) or rgba(...) strings safe for html2canvas.
 */
export function parseCssColorToRgbString(colorStr: string): string {
  if (!colorStr || colorStr === 'transparent' || colorStr === 'inherit' || colorStr === 'initial' || colorStr === 'currentColor') {
    return colorStr || 'transparent';
  }
  // Try native canvas context conversion first (handles all modern CSS Color Level 4 in modern browsers)
  try {
    const ctx = getCanvasColorContext();
    if (ctx) {
      ctx.fillStyle = '#000000';
      ctx.fillStyle = colorStr;
      const normalized = ctx.fillStyle;
      if (
        normalized && 
        typeof normalized === 'string' && 
        !normalized.includes('oklch') && 
        !normalized.includes('oklab') && 
        !normalized.includes('color-mix') &&
        !normalized.includes('light-dark') &&
        !normalized.includes('lab(')
      ) {
        return normalized;
      }
    }
  } catch {
    // Fallback below
  }
  return replaceUnsupportedColorsInString(colorStr);
}

/**
 * Replaces all unsupported CSS color functions (oklch, oklab, color-mix, light-dark, lab, lch, color) in a string
 * with valid rgb()/rgba() equivalents using balanced parenthesis matching.
 */
export function replaceUnsupportedColorsInString(cssText: string): string {
  if (!cssText) return cssText;

  let result = cssText;
  const colorFuncRegex = /(oklch|oklab|color-mix|light-dark|lab|lch|color)\s*\(/gi;

  let safetyCounter = 0;
  let match;

  while (safetyCounter < 1000 && (match = colorFuncRegex.exec(result))) {
    safetyCounter++;
    const startIndex = match.index;
    const funcName = match[1].toLowerCase();

    // Find matching parenthesis
    let depth = 1;
    let endIndex = startIndex + match[0].length;

    while (endIndex < result.length && depth > 0) {
      if (result[endIndex] === '(') depth++;
      else if (result[endIndex] === ')') depth--;
      endIndex++;
    }

    if (depth === 0) {
      const fullExpr = result.slice(startIndex, endIndex);
      let replacement = 'transparent';

      if (funcName === 'oklch') {
        const nums = fullExpr.match(/[-+]?[\d.]+%?/g);
        if (nums && nums.length >= 3) {
          try {
            replacement = oklchToRgb(nums[0], nums[1], nums[2], nums[3]);
          } catch {
            replacement = 'currentColor';
          }
        }
      } else if (funcName === 'oklab') {
        const nums = fullExpr.match(/[-+]?[\d.]+%?/g);
        if (nums && nums.length >= 3) {
          try {
            replacement = oklabToRgb(nums[0], nums[1], nums[2], nums[3]);
          } catch {
            replacement = 'currentColor';
          }
        }
      } else if (funcName === 'color') {
        const nums = fullExpr.match(/[-+]?[\d.]+%?/g);
        if (nums && nums.length >= 3) {
          const r = Math.min(255, Math.max(0, Math.round(parseFloat(nums[0]) * 255)));
          const g = Math.min(255, Math.max(0, Math.round(parseFloat(nums[1]) * 255)));
          const b = Math.min(255, Math.max(0, Math.round(parseFloat(nums[2]) * 255)));
          const a = nums[3] ? parseFloat(nums[3]) : 1;
          replacement = a < 0.999 ? `rgba(${r}, ${g}, ${b}, ${a})` : `rgb(${r}, ${g}, ${b})`;
        }
      } else if (funcName === 'light-dark') {
        replacement = 'currentColor';
      }

      result = result.slice(0, startIndex) + replacement + result.slice(endIndex);
      colorFuncRegex.lastIndex = 0; // Reset regex to re-scan
    } else {
      break;
    }
  }

  return result;
}

export function replaceOklchInString(cssText: string): string {
  return replaceUnsupportedColorsInString(cssText);
}

/**
 * Sanitizes all document <style> tags, stylesheets, and element inline styles in both live and cloned DOM.
 */
export function sanitizeDocumentStyles(targetDoc: Document = document): void {
  // 1. Sanitize all style elements
  try {
    const styleTags = Array.from(targetDoc.querySelectorAll('style'));
    styleTags.forEach((styleTag) => {
      if (styleTag.textContent && (
        styleTag.textContent.includes('oklch') || 
        styleTag.textContent.includes('oklab') || 
        styleTag.textContent.includes('color-mix') || 
        styleTag.textContent.includes('light-dark') ||
        styleTag.textContent.includes('lab(') ||
        styleTag.textContent.includes('color(')
      )) {
        styleTag.textContent = replaceUnsupportedColorsInString(styleTag.textContent);
      }
    });
  } catch {
    // Ignore
  }

  // 2. Iterate stylesheet rules if available
  try {
    const stylesheets = Array.from(targetDoc.styleSheets);
    stylesheets.forEach((sheet) => {
      try {
        if (sheet.cssRules) {
          const rules = Array.from(sheet.cssRules);
          rules.forEach((rule) => {
            if (rule.cssText && (
              rule.cssText.includes('oklch') || 
              rule.cssText.includes('oklab') || 
              rule.cssText.includes('color-mix') || 
              rule.cssText.includes('light-dark') ||
              rule.cssText.includes('lab(') ||
              rule.cssText.includes('color(')
            )) {
              if ('style' in rule && (rule as CSSStyleRule).style) {
                const styleObj = (rule as CSSStyleRule).style;
                for (let i = 0; i < styleObj.length; i++) {
                  const propName = styleObj[i];
                  const val = styleObj.getPropertyValue(propName);
                  if (val && (val.includes('oklch') || val.includes('oklab') || val.includes('color-mix') || val.includes('light-dark') || val.includes('lab(') || val.includes('color('))) {
                    styleObj.setProperty(propName, replaceUnsupportedColorsInString(val), styleObj.getPropertyPriority(propName));
                  }
                }
              }
            }
          });
        }
      } catch {
        // Cross-origin stylesheet access restriction
      }
    });
  } catch {
    // Continuation safety
  }

  // 3. Sanitize all elements with inline style attributes
  try {
    const elementsWithStyle = Array.from(targetDoc.querySelectorAll('[style]'));
    elementsWithStyle.forEach((el) => {
      const currentStyle = el.getAttribute('style');
      if (currentStyle && (
        currentStyle.includes('oklch') || 
        currentStyle.includes('oklab') || 
        currentStyle.includes('color-mix') || 
        currentStyle.includes('light-dark') ||
        currentStyle.includes('lab(') ||
        currentStyle.includes('color(')
      )) {
        el.setAttribute('style', replaceUnsupportedColorsInString(currentStyle));
      }
    });
  } catch {
    // Ignore
  }
}

/**
 * Comprehensive DOM & CSS Sanitizer for html2canvas compatibility.
 * Resolves all Tailwind v4 OKLCH / OKLAB stylesheet parser errors
 * and strips interactive editor overlays, hover badges, and outline borders for pristine PDF exports.
 */
export function sanitizeClonedDocumentForHtml2Canvas(clonedDoc: Document, targetId?: string): void {
  // 1. Inject PDF Print Reset CSS into cloned document head with Tailwind variable neutralization
  try {
    const styleEl = clonedDoc.createElement('style');
    styleEl.textContent = `
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        box-shadow: none !important;
        text-shadow: none !important;
        --tw-ring-color: transparent !important;
        --tw-shadow-color: transparent !important;
        --tw-border-color: #cbd5e1 !important;
      }
      .print\\:hidden,
      [class*="print:hidden"],
      button:not(#cv-preview button):not(#letter-preview button):not(#kdp-printable-manuscript button):not(#dokya-document-capture-target button):not(#business-doc-preview button),
      .canva-toolbar,
      .group-hover\\/section\\:opacity-100,
      .group-hover\\/item\\:opacity-100,
      .group-hover\\/edu\\:opacity-100 {
        display: none !important;
        visibility: hidden !important;
        opacity: 0 !important;
      }
      [contenteditable] {
        outline: none !important;
        border: none !important;
        background: transparent !important;
      }
      .group\\/section,
      .group\\/item,
      .group\\/edu {
        margin: 0 !important;
        padding-top: 0.25rem !important;
        padding-bottom: 0.25rem !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      .kdp-page-break {
        page-break-before: always !important;
        break-before: page !important;
      }
      .kdp-no-break {
        page-break-inside: avoid !important;
        break-inside: avoid !important;
      }
      h1, h2, h3, h4 {
        page-break-after: avoid !important;
        break-after: avoid !important;
      }
      p {
        orphans: 2 !important;
        widows: 2 !important;
      }
    `;
    clonedDoc.head.appendChild(styleEl);
  } catch {
    // Fallback
  }

  // 2. Hide all interactive editing UI, reorder toolbars, buttons, badges outside preview
  const hideSelectors = [
    '.print\\:hidden',
    '[class*="print:hidden"]',
    '[role="dialog"]',
    '.canva-toolbar',
    '[title*="Déplacer"]',
    '[title*="Monter"]',
    '[title*="Descendre"]',
    '[title*="Masquer"]'
  ];

  hideSelectors.forEach((selector) => {
    try {
      clonedDoc.querySelectorAll(selector).forEach((el) => {
        (el as HTMLElement).style.display = 'none';
        (el as HTMLElement).style.visibility = 'hidden';
      });
    } catch {
      // Ignore
    }
  });

  // 3. Strip contenteditable and editing outlines
  try {
    clonedDoc.querySelectorAll('[contenteditable]').forEach((el) => {
      const htmlEl = el as HTMLElement;
      htmlEl.removeAttribute('contenteditable');
      htmlEl.style.outline = 'none';
      htmlEl.style.border = 'none';
      htmlEl.style.background = 'transparent';
    });
  } catch {
    // Ignore
  }

  // 4. Reset section wrapper margins/paddings added for interactive hover states
  try {
    clonedDoc.querySelectorAll('.group\\/section, .group\\/item, .group\\/edu').forEach((el) => {
      const htmlEl = el as HTMLElement;
      htmlEl.style.margin = '0';
      htmlEl.style.border = 'none';
      htmlEl.style.boxShadow = 'none';
      htmlEl.style.background = 'transparent';
    });
  } catch {
    // Ignore
  }

  // 5. Sanitize document styles (OKLCH, OKLAB, color-mix, lab, color)
  sanitizeDocumentStyles(clonedDoc);

  // 6. Thorough color sanitization on all elements in clonedDoc
  try {
    const allClonedElements = Array.from(clonedDoc.querySelectorAll<HTMLElement>('*'));
    allClonedElements.forEach((clone) => {
      if (!clone.style) return;
      const propsToCheck = [
        'color', 
        'backgroundColor', 
        'borderColor', 
        'borderTopColor', 
        'borderRightColor', 
        'borderBottomColor', 
        'borderLeftColor', 
        'outlineColor', 
        'textDecorationColor', 
        'fill', 
        'stroke'
      ] as const;

      propsToCheck.forEach((prop) => {
        try {
          const val = (clone.style as any)[prop];
          if (val && typeof val === 'string' && (
            val.includes('oklch') || 
            val.includes('oklab') || 
            val.includes('color-mix') || 
            val.includes('light-dark') || 
            val.includes('lab(') ||
            val.includes('color(')
          )) {
            (clone.style as any)[prop] = replaceUnsupportedColorsInString(val);
          }
        } catch {
          // Ignore individual property error
        }
      });
    });
  } catch {
    // Ignore
  }

  // 7. Direct RGB/RGBA computed color application from live DOM to cloned document
  const elementId = targetId || 
    (document.getElementById('dokya-document-capture-target') ? 'dokya-document-capture-target' : 
    (document.getElementById('cv-preview') ? 'cv-preview' : 
    (document.getElementById('letter-preview') ? 'letter-preview' : 
    (document.getElementById('business-doc-preview') ? 'business-doc-preview' : 
    (document.getElementById('kdp-printable-manuscript') ? 'kdp-printable-manuscript' : '')))));

  const liveTarget = elementId ? document.getElementById(elementId) : null;
  const clonedTarget = elementId ? clonedDoc.getElementById(elementId) : null;

  if (liveTarget && clonedTarget) {
    const liveElements = [liveTarget, ...Array.from(liveTarget.querySelectorAll('*'))];
    const clonedElements = [clonedTarget, ...Array.from(clonedTarget.querySelectorAll('*'))];

    const limit = Math.min(liveElements.length, clonedElements.length);
    for (let i = 0; i < limit; i++) {
      const orig = liveElements[i] as HTMLElement;
      const clone = clonedElements[i] as HTMLElement;

      if (!orig || !clone || !clone.style) continue;

      try {
        const computed = window.getComputedStyle(orig);

        if (computed.color && (computed.color.includes('oklch') || computed.color.includes('oklab') || computed.color.includes('color-mix') || computed.color.includes('lab') || computed.color.includes('color('))) {
          clone.style.color = parseCssColorToRgbString(computed.color);
        }
        if (computed.backgroundColor && computed.backgroundColor !== 'rgba(0, 0, 0, 0)' && computed.backgroundColor !== 'transparent') {
          if (computed.backgroundColor.includes('oklch') || computed.backgroundColor.includes('oklab') || computed.backgroundColor.includes('color-mix') || computed.backgroundColor.includes('lab') || computed.backgroundColor.includes('color(')) {
            clone.style.backgroundColor = parseCssColorToRgbString(computed.backgroundColor);
          }
        }
        if (computed.borderColor && computed.borderColor !== 'rgba(0, 0, 0, 0)' && computed.borderColor !== 'transparent') {
          if (computed.borderColor.includes('oklch') || computed.borderColor.includes('oklab') || computed.borderColor.includes('color-mix') || computed.borderColor.includes('lab') || computed.borderColor.includes('color(')) {
            clone.style.borderColor = parseCssColorToRgbString(computed.borderColor);
          }
        }
      } catch {
        // Continuation safety
      }
    }
  }
}

/**
 * Preloads and decodes all images (<img> tags and CSS background-images) inside an HTML element
 * before canvas capture to ensure 100% complete rendering without missing images or blank canvas.
 */
export async function preloadAllImages(element: HTMLElement): Promise<void> {
  const imgElements = Array.from(element.querySelectorAll('img'));
  const allElements = [element, ...Array.from(element.querySelectorAll('*'))] as HTMLElement[];

  const loadPromises: Promise<void>[] = [];

  // 1. Wait for standard <img> tags
  imgElements.forEach((img) => {
    if (!img.complete || img.naturalWidth === 0) {
      loadPromises.push(
        new Promise<void>((resolve) => {
          img.crossOrigin = 'anonymous';
          const onDone = () => resolve();
          img.addEventListener('load', onDone, { once: true });
          img.addEventListener('error', onDone, { once: true });
          if (img.decode) {
            img.decode().then(resolve).catch(resolve);
          }
          // Max safety timeout 3s
          setTimeout(resolve, 3000);
        })
      );
    }
  });

  // 2. Wait for CSS background-image URLs
  allElements.forEach((el) => {
    try {
      const inlineBg = el.style.backgroundImage;
      const computedBg = window.getComputedStyle(el).backgroundImage;
      const bgStr = inlineBg || computedBg;

      if (bgStr && bgStr.startsWith('url(')) {
        const match = bgStr.match(/url\(["']?([^"']+)["']?\)/);
        if (match && match[1] && !match[1].startsWith('data:')) {
          const url = match[1];
          loadPromises.push(
            new Promise<void>((resolve) => {
              const testImg = new Image();
              testImg.crossOrigin = 'anonymous';
              testImg.onload = () => resolve();
              testImg.onerror = () => resolve();
              testImg.src = url;
              setTimeout(resolve, 3000);
            })
          );
        }
      }
    } catch {
      // Ignore
    }
  });

  if (loadPromises.length > 0) {
    await Promise.all(loadPromises);
  }
  // Short frame tick for browser paint flush
  await new Promise((r) => setTimeout(r, 100));
}

/**
 * Applique un filigrane Dokya semi-transparent discret officiel sur un canevas de document
 */
export function applyWatermarkToCanvas(canvas: HTMLCanvasElement, watermarkText = 'Généré sur Dokya.site'): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Filigrane diagonal central semi-transparent discret
  ctx.save();
  ctx.globalAlpha = 0.10;
  ctx.font = 'bold 36px sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(-Math.PI / 4);
  ctx.fillText(watermarkText || 'Généré sur Dokya.site', 0, 0);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Dokya.site • Formule Gratuite', 0, 45);
  ctx.restore();

  // 2. Bandeau discret en bas de page
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, canvas.height - 38, canvas.width, 38);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, canvas.height - 39, canvas.width, 1); // border top

  ctx.font = 'bold 11px sans-serif';
  ctx.fillStyle = '#475569';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚡ Généré sur Dokya.site — Formule Gratuite • Supprimez ce filigrane pour 300 XOF ou Pass VIP Illimité à 4 300 XOF', canvas.width / 2, canvas.height - 19);
  ctx.restore();
}

/**
 * Downloads an HTML element as a PDF file directly.
 * Employs strict inline print styling (white background #ffffff, dark text #1a1a1a),
 * image preloading with useCORS/allowTaint, and page-by-page rendering to prevent blank pages.
 */
export async function downloadElementAsPDF(
  elementId: string, 
  fileName: string,
  options?: { watermark?: boolean; watermarkText?: string }
): Promise<boolean> {
  const element = document.getElementById(elementId);
  if (!element) {
    throw new Error(`L'élément #${elementId} est introuvable pour l'export PDF.`);
  }

  // 1. Sanitize style tags & inline oklch/oklab colors first
  sanitizeDocumentStyles(document);

  // 2. Preload and decode all images inside the element
  await preloadAllImages(element);

  try {
    // Check if this is a multi-page book/ebook document (has .kdp-page-break or [id^="ebook-page-"])
    const isEbook = elementId === 'ebook-printable-area' || element.classList.contains('kdp-printable-manuscript');
    const childPages = Array.from(element.querySelectorAll<HTMLElement>('.kdp-page-break, [id^="ebook-page-"]'));

    // =========================================================================
    // A. MULTI-PAGE EBOOK / MANUSCRIPT EXPORT (Page-by-page rendering)
    // =========================================================================
    if (isEbook && childPages.length > 0) {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pdfWidth = 210;
      const pdfHeight = 297;

      for (let pIdx = 0; pIdx < childPages.length; pIdx++) {
        const pageEl = childPages[pIdx];

        // Ensure page element is visible with non-zero dimensions & full opacity
        const origOpacity = pageEl.style.opacity;
        const origDisplay = pageEl.style.display;
        const origBreakAfter = pageEl.style.breakAfter;
        const origPageBreakAfter = pageEl.style.pageBreakAfter;
        const origWidth = pageEl.style.width;
        const origMinWidth = pageEl.style.minWidth;
        const origMaxWidth = pageEl.style.maxWidth;
        const origMinHeight = pageEl.style.minHeight;
        const origTransform = pageEl.style.transform;

        pageEl.style.opacity = '1';
        pageEl.style.display = 'flex';
        pageEl.style.breakAfter = 'page';
        pageEl.style.pageBreakAfter = 'always';
        pageEl.style.width = '794px';
        pageEl.style.minWidth = '794px';
        pageEl.style.maxWidth = '794px';
        pageEl.style.minHeight = '1123px';
        pageEl.style.transform = 'none';

        // Check if page is front or back cover (has rich dark background / gradient / background-image)
        const isCoverPage = pageEl.id === 'ebook-page-1' || pageEl.id === `ebook-page-${childPages.length}` || pIdx === 0 || pIdx === childPages.length - 1;

        // Apply strict explicit print styles to elements inside interior pages
        const styleRestorers: Array<{ el: HTMLElement; color: string; bg: string; border: string; opacity: string }> = [];
        const descendants = Array.from(pageEl.querySelectorAll<HTMLElement>('*'));

        if (!isCoverPage) {
          // Interior Page: Force pure white paper #ffffff and dark text #1a1a1a
          pageEl.style.backgroundColor = '#ffffff';
          pageEl.style.color = '#1a1a1a';

          descendants.forEach((desc) => {
            if (!desc.style) return;
            const computed = window.getComputedStyle(desc);
            styleRestorers.push({
              el: desc,
              color: desc.style.color,
              bg: desc.style.backgroundColor,
              border: desc.style.borderColor,
              opacity: desc.style.opacity
            });

            // Prevent invisible or zero opacity elements
            desc.style.opacity = '1';

            // Clean OKLCH colors
            if (computed.color && (computed.color.includes('oklch') || computed.color.includes('oklab') || computed.color.includes('color-mix'))) {
              desc.style.color = replaceUnsupportedColorsInString(computed.color);
            }
            if (computed.backgroundColor && (computed.backgroundColor.includes('oklch') || computed.backgroundColor.includes('oklab') || computed.backgroundColor.includes('color-mix'))) {
              desc.style.backgroundColor = replaceUnsupportedColorsInString(computed.backgroundColor);
            }
            if (computed.borderColor && (computed.borderColor.includes('oklch') || computed.borderColor.includes('oklab') || computed.borderColor.includes('color-mix'))) {
              desc.style.borderColor = replaceUnsupportedColorsInString(computed.borderColor);
            }
          });
        } else {
          // Cover Page: Convert unsupported OKLCH colors while keeping dark palette
          descendants.forEach((desc) => {
            if (!desc.style) return;
            const computed = window.getComputedStyle(desc);
            styleRestorers.push({
              el: desc,
              color: desc.style.color,
              bg: desc.style.backgroundColor,
              border: desc.style.borderColor,
              opacity: desc.style.opacity
            });

            desc.style.opacity = '1';

            if (computed.color && (computed.color.includes('oklch') || computed.color.includes('oklab') || computed.color.includes('color-mix'))) {
              desc.style.color = replaceUnsupportedColorsInString(computed.color);
            }
            if (computed.backgroundColor && (computed.backgroundColor.includes('oklch') || computed.backgroundColor.includes('oklab') || computed.backgroundColor.includes('color-mix'))) {
              desc.style.backgroundColor = replaceUnsupportedColorsInString(computed.backgroundColor);
            }
          });
        }

        // Render page cleanly to canvas with desktop viewport evaluation
        const canvas = await html2canvas(pageEl, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: isCoverPage ? null : '#ffffff',
          windowWidth: 1440,
          width: 794,
          scrollX: 0,
          scrollY: 0,
          onclone: (clonedDoc) => {
            sanitizeClonedDocumentForHtml2Canvas(clonedDoc, pageEl.id);
          }
        });

        if (options?.watermark && !isCoverPage) {
          applyWatermarkToCanvas(canvas, options.watermarkText);
        }

        // Restore styles
        styleRestorers.forEach(({ el, color, bg, border, opacity }) => {
          el.style.color = color;
          el.style.backgroundColor = bg;
          el.style.borderColor = border;
          el.style.opacity = opacity;
        });
        pageEl.style.opacity = origOpacity;
        pageEl.style.display = origDisplay;
        pageEl.style.breakAfter = origBreakAfter;
        pageEl.style.pageBreakAfter = origPageBreakAfter;
        pageEl.style.width = origWidth;
        pageEl.style.minWidth = origMinWidth;
        pageEl.style.maxWidth = origMaxWidth;
        pageEl.style.minHeight = origMinHeight;
        pageEl.style.transform = origTransform;

        const imgData = canvas.toDataURL('image/jpeg', 0.98);

        // Add page to PDF
        if (pIdx > 0) {
          pdf.addPage();
        }

        // Full A4 page bleed (0, 0, 210mm, 297mm)
        pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
      }

      pdf.save(fileName);
      return true;
    }

    // =========================================================================
    // B. SINGLE-PAGE OR MULTI-PAGE A4 DOCUMENT EXPORT (CV, Letter, Devis, Facture)
    // =========================================================================
    if (
      elementId === 'cv-preview' || 
      elementId === 'letter-preview' || 
      elementId === 'business-doc-preview' || 
      element.getAttribute('data-single-page') === 'true' ||
      element.getAttribute('data-a4-document') === 'true'
    ) {
      // Find all ancestor elements that have transform scale (e.g. A4PreviewContainer)
      const scaledAncestors: Array<{ el: HTMLElement; origTransform: string }> = [];
      let curr: HTMLElement | null = element.parentElement;
      while (curr && curr !== document.body) {
        if (curr.style && curr.style.transform && curr.style.transform.includes('scale')) {
          scaledAncestors.push({ el: curr, origTransform: curr.style.transform });
          curr.style.transform = 'none';
        }
        curr = curr.parentElement;
      }

      // Save element original sizing & force unscaled standard A4 dimensions (794px x 1123px)
      const origElWidth = element.style.width;
      const origElMinWidth = element.style.minWidth;
      const origElMaxWidth = element.style.maxWidth;
      const origElMinHeight = element.style.minHeight;
      const origElTransform = element.style.transform;
      const origBoxSizing = element.style.boxSizing;

      element.style.width = '794px';
      element.style.minWidth = '794px';
      element.style.maxWidth = '794px';
      element.style.minHeight = '1123px';
      element.style.boxSizing = 'border-box';
      element.style.transform = 'none';

      const allElements = [element, ...Array.from(element.querySelectorAll<HTMLElement>('*'))];
      const styleRestorers: Array<{ el: HTMLElement; color: string; bg: string; border: string; opacity: string }> = [];

      allElements.forEach((el) => {
        if (!el.style) return;
        try {
          const computed = window.getComputedStyle(el);
          const origColor = el.style.color;
          const origBg = el.style.backgroundColor;
          const origBorder = el.style.borderColor;
          const origOpacity = el.style.opacity;

          let modified = false;

          if (computed.opacity === '0') {
            el.style.opacity = '1';
            modified = true;
          }

          if (computed.color && (computed.color.includes('oklch') || computed.color.includes('color-mix') || computed.color.includes('oklab') || computed.color.includes('lab'))) {
            el.style.color = replaceUnsupportedColorsInString(computed.color);
            modified = true;
          }
          if (computed.backgroundColor && (computed.backgroundColor.includes('oklch') || computed.backgroundColor.includes('color-mix') || computed.backgroundColor.includes('oklab') || computed.backgroundColor.includes('lab'))) {
            el.style.backgroundColor = replaceUnsupportedColorsInString(computed.backgroundColor);
            modified = true;
          }
          if (computed.borderColor && (computed.borderColor.includes('oklch') || computed.borderColor.includes('color-mix') || computed.borderColor.includes('oklab') || computed.borderColor.includes('lab'))) {
            el.style.borderColor = replaceUnsupportedColorsInString(computed.borderColor);
            modified = true;
          }

          if (modified) {
            styleRestorers.push({ el, color: origColor, bg: origBg, border: origBorder, opacity: origOpacity });
          }
        } catch {
          // Ignore style extraction errors
        }
      });

      // Capture high-fidelity canvas with desktop width emulation
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        logging: false,
        allowTaint: true,
        backgroundColor: '#ffffff',
        windowWidth: 1440,
        width: 794,
        scrollX: 0,
        scrollY: 0,
        onclone: (clonedDoc) => {
          sanitizeClonedDocumentForHtml2Canvas(clonedDoc, elementId);
        }
      });

      if (options?.watermark) {
        applyWatermarkToCanvas(canvas, options.watermarkText);
      }

      // Restore original inline styles
      styleRestorers.forEach(({ el, color, bg, border, opacity }) => {
        el.style.color = color;
        el.style.backgroundColor = bg;
        el.style.borderColor = border;
        el.style.opacity = opacity;
      });

      element.style.width = origElWidth;
      element.style.minWidth = origElMinWidth;
      element.style.maxWidth = origElMaxWidth;
      element.style.minHeight = origElMinHeight;
      element.style.transform = origElTransform;
      element.style.boxSizing = origBoxSizing;

      // Restore ancestor scales
      scaledAncestors.forEach(({ el, origTransform }) => {
        el.style.transform = origTransform;
      });

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const pdfWidth = 210;
      const pdfHeight = 297;

      // Check if document fits on 1 page (tolerance up to 1160px for minor padding)
      const singlePageThresholdPx = Math.round(canvas.width * (297 / 210) * 1.05);

      if (canvas.height <= singlePageThresholdPx) {
        // Exact 1-Page A4 Full Bleed
        const imgData = canvas.toDataURL('image/jpeg', 0.98);
        pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
      } else {
        // Multi-page document: Slice accurately by A4 ratio
        const pageHeightPx = Math.round(canvas.width * (297 / 210));
        const totalPages = Math.ceil(canvas.height / pageHeightPx);

        for (let i = 0; i < totalPages; i++) {
          if (i > 0) pdf.addPage();
          
          const pageCanvas = document.createElement('canvas');
          pageCanvas.width = canvas.width;
          pageCanvas.height = pageHeightPx;
          const ctx = pageCanvas.getContext('2d');

          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
            
            const sourceY = i * pageHeightPx;
            const sourceH = Math.min(pageHeightPx, canvas.height - sourceY);

            ctx.drawImage(
              canvas,
              0, sourceY, canvas.width, sourceH,
              0, 0, canvas.width, sourceH
            );

            const pageImgData = pageCanvas.toDataURL('image/jpeg', 0.98);
            pdf.addImage(pageImgData, 'JPEG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
          }
        }
      }

      pdf.save(fileName);
      return true;
    }

    // =========================================================================
    // C. GENERIC MULTI-PAGE FALLBACK
    // =========================================================================
    const opt = {
      margin: [6, 6, 6, 6],
      filename: fileName,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        logging: false,
        allowTaint: true,
        letterRendering: true,
        scrollX: 0,
        scrollY: 0
      },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: {
        mode: ['avoid-all', 'css', 'legacy'],
        before: ['.page-break', '.page-break-before', '.page-break-always', '.kdp-page-break'],
        after: ['.page-break-after'],
        avoid: [
          'section',
          'article',
          '.experience-item',
          '.education-item',
          '.cv-block',
          '.cv-section',
          '.group\\/item',
          '.group\\/edu',
          '.group\\/section',
          '.kdp-no-break',
          'h1',
          'h2',
          'h3',
          'tr',
          'li',
          'blockquote'
        ]
      }
    };

    await (html2pdf as any)().set(opt).from(element).save();
    return true;
  } catch (err) {
    console.warn('Erreur génération PDF, basculement vers impression système :', err);
    window.print();
    return false;
  }
}

