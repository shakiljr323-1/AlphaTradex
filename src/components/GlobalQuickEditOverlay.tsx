import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Layers,
  Pencil,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { LiveEditableConfigField } from '../types/platform';
import { openSuperAdminRouteUrl } from '../utils/adminRoute';
import { compressImageToDataUrl } from '../utils/investmentMath';

interface GlobalQuickEditOverlayProps {
  isAdminRoute: boolean;
}

type EditableKind = 'text' | 'image' | 'branding';

interface EditableTarget {
  el: HTMLElement;
  kind: EditableKind;
  key: string;
  label: string;
  configField?: LiveEditableConfigField;
  currentValue: string;
  originalValue: string;
  hasOverride: boolean;
}

interface OverlayPin {
  id: string;
  target: EditableTarget;
  top: number;
  left: number;
  width: number;
  height: number;
  isHovered?: boolean;
}

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'OPTION',
  'SVG',
  'PATH',
  'CANVAS',
  'VIDEO',
  'AUDIO',
  'IFRAME',
  'CODE',
  'PRE',
]);

const TEXT_CANDIDATE_TAGS = new Set([
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'P',
  'SPAN',
  'A',
  'BUTTON',
  'LI',
  'LABEL',
  'BLOCKQUOTE',
  'STRONG',
  'DIV',
  'DT',
  'DD',
]);

const PINNED_SCAN_SELECTOR =
  '[data-edit-kind="branding"], [data-edit-config], [data-edit-key], h1, h2, h3, h4, p, img';

function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function isInsideEditUi(node: Node | null): boolean {
  let cur: HTMLElement | null =
    node instanceof HTMLElement ? node : node?.parentElement || null;
  while (cur) {
    if (cur.dataset?.globalEditUi === 'true') return true;
    cur = cur.parentElement;
  }
  return false;
}

function getNearestScope(el: HTMLElement): string {
  let cur: HTMLElement | null = el.parentElement;
  while (cur && cur !== document.body) {
    if (cur.id) return cur.id.slice(0, 32);
    if (cur.dataset?.section) return cur.dataset.section.slice(0, 32);
    const tag = cur.tagName;
    if (tag === 'HEADER' || tag === 'FOOTER' || tag === 'NAV' || tag === 'MAIN') {
      return tag.toLowerCase();
    }
    cur = cur.parentElement;
  }
  return 'page';
}

function getPrimaryDirectTextNode(el: HTMLElement): Text | null {
  let best: Text | null = null;
  let bestLen = 0;
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = el.childNodes[i];
    if (child.nodeType === Node.TEXT_NODE) {
      const trimmed = (child.nodeValue || '').trim();
      if (trimmed.length > bestLen) {
        best = child as Text;
        bestLen = trimmed.length;
      }
    }
  }
  return bestLen >= 2 ? best : null;
}

function isLikelyDynamicTickerText(text: string): boolean {
  const clean = text.trim();
  if (!clean) return true;
  // Pure formatted prices, timers, or numeric-only readouts shouldn't auto-pin pencils
  if (/^[$€£¥+\-0-9.,:%/\s]+$/.test(clean)) return true;
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(clean)) return true;
  return false;
}

function getConfigLabel(field: LiveEditableConfigField): string {
  switch (field) {
    case 'companyName':
      return 'Brand / Company Name';
    case 'companyTagline':
      return 'Hero Brand Tagline';
    case 'companyDescription':
      return 'Platform Description';
    case 'companyGoal':
      return 'Platform Mission Statement';
    case 'riskDisclosure':
      return 'Risk Disclosure';
    case 'boosterBrandName':
      return 'Booster Brand Name';
    case 'brandLogoUrl':
      return 'Brand Logo';
    default:
      return 'Site Content';
  }
}

function resolveEditableTarget(
  el: HTMLElement,
  liveText: Record<string, string>,
  liveImages: Record<string, string>,
  brandLogoUrl: string,
  configValues: Partial<Record<LiveEditableConfigField, string>>,
  allowNumericText = false
): EditableTarget | null {
  if (!el || SKIP_TAGS.has(el.tagName) || isInsideEditUi(el)) return null;

  // 1. Explicit Branding Target
  const brandingEl = el.closest('[data-edit-kind="branding"]') as HTMLElement | null;
  if (brandingEl && !isInsideEditUi(brandingEl)) {
    const key = brandingEl.dataset.editKey || 'brand_logo';
    return {
      el: brandingEl,
      kind: 'branding',
      key,
      label: brandingEl.dataset.editLabel || 'Site Brand & Logo',
      configField: 'brandLogoUrl',
      currentValue: brandLogoUrl || '',
      originalValue: '',
      hasOverride: Boolean(brandLogoUrl),
    };
  }

  // 2. Explicit Config-Backed Target (updates canonical platform_config field directly)
  const cfgEl = el.closest('[data-edit-config]') as HTMLElement | null;
  if (cfgEl && !isInsideEditUi(cfgEl)) {
    const field = cfgEl.dataset.editConfig as LiveEditableConfigField;
    const val = configValues[field] ?? (cfgEl.textContent || '').trim();
    return {
      el: cfgEl,
      kind: field === 'brandLogoUrl' ? 'branding' : 'text',
      key: `cfg_${field}`,
      label: cfgEl.dataset.editLabel || getConfigLabel(field),
      configField: field,
      currentValue: val,
      originalValue: val,
      hasOverride: false,
    };
  }

  // 3. Image Target (<img>)
  if (el.tagName === 'IMG') {
    const img = el as HTMLImageElement;
    const rect = img.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return null;

    if (!img.dataset.atxOrigSrc) {
      img.dataset.atxOrigSrc = img.getAttribute('src') || img.currentSrc || '';
    }
    const origSrc = img.dataset.atxOrigSrc;
    if (!img.dataset.atxEditKey) {
      const explicitKey = img.dataset.editKey;
      const scope = getNearestScope(img);
      const sig = `${scope}|img|${(img.alt || '').slice(0, 48)}|${origSrc.slice(0, 80)}`;
      img.dataset.atxEditKey = explicitKey || `img_${fnv1aHash(sig)}`;
    }
    const key = img.dataset.atxEditKey;
    const override = liveImages[key];
    return {
      el: img,
      kind: 'image',
      key,
      label: img.dataset.editLabel || (img.alt ? `Image: ${img.alt.slice(0, 36)}` : 'Image Element'),
      currentValue: override || img.getAttribute('src') || origSrc,
      originalValue: origSrc,
      hasOverride: Boolean(override),
    };
  }

  // 4. Universal Text Target
  if (!TEXT_CANDIDATE_TAGS.has(el.tagName)) return null;
  const textNode = getPrimaryDirectTextNode(el);
  if (!textNode) return null;

  const rawText = (textNode.nodeValue || '').trim();
  if (rawText.length < 2) return null;
  if (!allowNumericText && isLikelyDynamicTickerText(rawText)) return null;

  // Avoid selecting huge wrapper divs that accidentally contain a stray word beside many child elements
  if (el.tagName === 'DIV' && el.children.length > 2) return null;

  if (!el.dataset.atxOrigText) {
    el.dataset.atxOrigText = rawText;
  }
  const origText = el.dataset.atxOrigText;
  if (!el.dataset.atxEditKey) {
    const explicitKey = el.dataset.editKey;
    const scope = getNearestScope(el);
    const sig = `${scope}|${el.tagName.toLowerCase()}|${origText.slice(0, 96)}`;
    el.dataset.atxEditKey = explicitKey || `txt_${fnv1aHash(sig)}`;
  }
  const key = el.dataset.atxEditKey;
  const override = liveText[key];
  const tagLabel =
    el.tagName === 'H1'
      ? 'Main Heading'
      : el.tagName === 'H2' || el.tagName === 'H3'
      ? 'Section Heading'
      : el.tagName === 'BUTTON'
      ? 'Button Label'
      : el.tagName === 'A'
      ? 'Link Text'
      : el.tagName === 'P'
      ? 'Paragraph Copy'
      : 'Text Element';

  return {
    el,
    kind: 'text',
    key,
    label: el.dataset.editLabel || tagLabel,
    currentValue: override !== undefined ? override : rawText,
    originalValue: origText,
    hasOverride: override !== undefined,
  };
}

export const GlobalQuickEditOverlay: React.FC<GlobalQuickEditOverlayProps> = ({ isAdminRoute }) => {
  const {
    isAdminUser,
    authUser,
    platformConfig,
    globalEditMode,
    setGlobalEditMode,
    saveLiveOverride,
    resetLiveOverride,
    resetAllLiveOverrides,
  } = usePlatform();

  const canVisualEdit = Boolean(
    !isAdminRoute && isAdminUser && authUser?.emailVerified && globalEditMode
  );

  const liveOverrides = platformConfig.liveOverrides;
  const liveText = useMemo(() => liveOverrides?.text || {}, [liveOverrides?.text]);
  const liveImages = useMemo(() => liveOverrides?.images || {}, [liveOverrides?.images]);
  const brandLogoUrl = liveOverrides?.brandLogoUrl || '';

  const configValues = useMemo<Partial<Record<LiveEditableConfigField, string>>>(
    () => ({
      companyName: platformConfig.companyName || '',
      companyTagline: platformConfig.companyTagline || '',
      companyDescription: platformConfig.companyDescription || '',
      companyGoal: platformConfig.companyGoal || '',
      riskDisclosure: platformConfig.riskDisclosure || '',
      boosterBrandName:
        platformConfig.boosterBrandName || platformConfig.boosterConfig?.brandName || '',
      brandLogoUrl,
    }),
    [
      platformConfig.companyName,
      platformConfig.companyTagline,
      platformConfig.companyDescription,
      platformConfig.companyGoal,
      platformConfig.riskDisclosure,
      platformConfig.boosterBrandName,
      platformConfig.boosterConfig?.brandName,
      brandLogoUrl,
    ]
  );

  const overrideCount = useMemo(() => {
    return (
      Object.keys(liveText).length +
      Object.keys(liveImages).length +
      (brandLogoUrl ? 1 : 0)
    );
  }, [liveText, liveImages, brandLogoUrl]);

  const [pins, setPins] = useState<OverlayPin[]>([]);
  const [hoveredPin, setHoveredPin] = useState<OverlayPin | null>(null);
  const [activeEditor, setActiveEditor] = useState<EditableTarget | null>(null);

  // Editor form states
  const [draftText, setDraftText] = useState('');
  const [draftImageUrl, setDraftImageUrl] = useState('');
  const [draftBrandName, setDraftBrandName] = useState('');
  const [draftBrandTagline, setDraftBrandTagline] = useState('');
  const [draftBrandLogoUrl, setDraftBrandLogoUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const brandFileInputRef = useRef<HTMLInputElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  // =========================================================================
  // 1. UNIVERSAL LIVE OVERRIDE APPLIER (Runs for ALL visitors on public views)
  // =========================================================================
  const applyOverridesToDom = useCallback(() => {
    if (isAdminRoute) return;
    const textEntriesCount = Object.keys(liveText).length;
    const imgEntriesCount = Object.keys(liveImages).length;
    const hasPreviouslyApplied = Boolean(
      document.querySelector('[data-atx-applied="1"]')
    );
    if (textEntriesCount === 0 && imgEntriesCount === 0 && !hasPreviouslyApplied) {
      return;
    }

    // Apply / restore Images
    const imgs = document.querySelectorAll('img');
    imgs.forEach((img) => {
      if (isInsideEditUi(img)) return;
      if (!img.dataset.atxOrigSrc) {
        img.dataset.atxOrigSrc = img.getAttribute('src') || img.currentSrc || '';
      }
      if (!img.dataset.atxEditKey) {
        const scope = getNearestScope(img);
        const sig = `${scope}|img|${(img.alt || '').slice(0, 48)}|${(img.dataset.atxOrigSrc || '').slice(0, 80)}`;
        img.dataset.atxEditKey = img.dataset.editKey || `img_${fnv1aHash(sig)}`;
      }
      const key = img.dataset.atxEditKey;
      const override = liveImages[key];
      if (override) {
        if (img.getAttribute('src') !== override) {
          img.setAttribute('src', override);
        }
        img.dataset.atxApplied = '1';
      } else if (img.dataset.atxApplied === '1' && img.dataset.atxOrigSrc) {
        img.setAttribute('src', img.dataset.atxOrigSrc);
        delete img.dataset.atxApplied;
      }
    });

    // Apply / restore Text nodes
    const textEls = document.querySelectorAll(
      'h1, h2, h3, h4, h5, h6, p, span, a, button, li, label, blockquote, strong, div, dt, dd'
    );
    textEls.forEach((node) => {
      const el = node as HTMLElement;
      if (isInsideEditUi(el) || el.dataset.editConfig || el.dataset.editKind === 'branding') {
        return;
      }
      if (el.tagName === 'DIV' && el.children.length > 2) return;
      const textNode = getPrimaryDirectTextNode(el);
      if (!textNode) return;

      const currentTrimmed = (textNode.nodeValue || '').trim();
      if (!el.dataset.atxOrigText && currentTrimmed.length >= 2) {
        el.dataset.atxOrigText = currentTrimmed;
      }
      const origText = el.dataset.atxOrigText;
      if (!origText) return;

      if (!el.dataset.atxEditKey) {
        const scope = getNearestScope(el);
        const sig = `${scope}|${el.tagName.toLowerCase()}|${origText.slice(0, 96)}`;
        el.dataset.atxEditKey = el.dataset.editKey || `txt_${fnv1aHash(sig)}`;
      }
      const key = el.dataset.atxEditKey;
      const override = liveText[key];
      if (override !== undefined) {
        if (textNode.nodeValue !== override) {
          textNode.nodeValue = override;
        }
        el.dataset.atxApplied = '1';
      } else if (el.dataset.atxApplied === '1') {
        if (textNode.nodeValue !== origText) {
          textNode.nodeValue = origText;
        }
        delete el.dataset.atxApplied;
      }
    });
  }, [isAdminRoute, liveText, liveImages]);

  useEffect(() => {
    if (isAdminRoute) return;
    applyOverridesToDom();

    let scheduled = false;
    const scheduleApply = () => {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(() => {
        scheduled = false;
        applyOverridesToDom();
      });
    };

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (isInsideEditUi(m.target)) continue;
        scheduleApply();
        break;
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => observer.disconnect();
  }, [isAdminRoute, applyOverridesToDom]);

  // =========================================================================
  // 2. VISIBLE 'QUICK EDIT' PENCIL ICONS SCANNER (Admin Global Edit Mode ON)
  // =========================================================================
  const scanVisiblePins = useCallback(() => {
    if (!canVisualEdit) {
      setPins([]);
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const candidates = document.querySelectorAll(PINNED_SCAN_SELECTOR);
    const nextPins: OverlayPin[] = [];
    const seenKeys = new Set<string>();
    const occupiedCoords: Array<{ x: number; y: number }> = [];

    candidates.forEach((node) => {
      if (nextPins.length >= 42) return;
      const el = node as HTMLElement;
      if (isInsideEditUi(el)) return;

      const rect = el.getBoundingClientRect();
      if (
        rect.width < 18 ||
        rect.height < 14 ||
        rect.bottom < 0 ||
        rect.top > vh ||
        rect.right < 0 ||
        rect.left > vw
      ) {
        return;
      }

      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return;
      }

      const target = resolveEditableTarget(
        el,
        liveText,
        liveImages,
        brandLogoUrl,
        configValues,
        false
      );
      if (!target) return;

      const dedupeKey = `${target.kind}:${target.key}`;
      if (seenKeys.has(dedupeKey)) return;

      const pinTop = Math.max(4, Math.min(vh - 30, rect.top - 6));
      const pinLeft = Math.max(4, Math.min(vw - 32, rect.right - 20));

      // Keep pencil badges cleanly spaced so nested elements never stack awkwardly
      const tooClose = occupiedCoords.some(
        (c) => Math.abs(c.x - pinLeft) < 28 && Math.abs(c.y - pinTop) < 24
      );
      if (tooClose) return;

      seenKeys.add(dedupeKey);
      occupiedCoords.push({ x: pinLeft, y: pinTop });
      nextPins.push({
        id: `${dedupeKey}_${nextPins.length}`,
        target,
        top: pinTop,
        left: pinLeft,
        width: rect.width,
        height: rect.height,
      });
    });

    setPins(nextPins);
  }, [canVisualEdit, liveText, liveImages, brandLogoUrl, configValues]);

  useEffect(() => {
    if (!canVisualEdit) {
      setPins([]);
      setHoveredPin(null);
      setActiveEditor(null);
      return;
    }

    const scheduleScan = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        scanVisiblePins();
      });
    };

    scanVisiblePins();
    const timer = window.setTimeout(scanVisiblePins, 350);

    window.addEventListener('scroll', scheduleScan, true);
    window.addEventListener('resize', scheduleScan);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (isInsideEditUi(m.target)) continue;
        scheduleScan();
        break;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    // Universal hover detection for EVERY text/image/branding element
    const onPointerMove = (e: MouseEvent) => {
      if (activeEditor) return;
      const rawTarget = e.target as HTMLElement | null;
      if (!rawTarget || isInsideEditUi(rawTarget)) return;

      let cur: HTMLElement | null = rawTarget;
      let found: EditableTarget | null = null;
      let depth = 0;
      while (cur && cur !== document.body && depth < 5) {
        found = resolveEditableTarget(
          cur,
          liveText,
          liveImages,
          brandLogoUrl,
          configValues,
          true
        );
        if (found) break;
        cur = cur.parentElement;
        depth += 1;
      }

      if (!found) {
        setHoveredPin(null);
        return;
      }

      const rect = found.el.getBoundingClientRect();
      if (rect.width < 12 || rect.height < 10) {
        setHoveredPin(null);
        return;
      }

      setHoveredPin({
        id: `hover_${found.kind}_${found.key}`,
        target: found,
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        isHovered: true,
      });
    };

    document.addEventListener('mousemove', onPointerMove, { passive: true });

    return () => {
      window.clearTimeout(timer);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      window.removeEventListener('scroll', scheduleScan, true);
      window.removeEventListener('resize', scheduleScan);
      document.removeEventListener('mousemove', onPointerMove);
      observer.disconnect();
    };
  }, [
    canVisualEdit,
    scanVisiblePins,
    activeEditor,
    liveText,
    liveImages,
    brandLogoUrl,
    configValues,
  ]);

  // Close editor modal on Escape
  useEffect(() => {
    if (!activeEditor) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveEditor(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeEditor]);

  const openEditorForTarget = useCallback(
    (target: EditableTarget) => {
      setEditorError('');
      setActiveEditor(target);
      if (target.kind === 'branding') {
        setDraftBrandName(platformConfig.companyName || '');
        setDraftBrandTagline(platformConfig.companyTagline || '');
        setDraftBrandLogoUrl(brandLogoUrl || '');
      } else if (target.kind === 'image') {
        setDraftImageUrl(target.currentValue || '');
      } else {
        setDraftText(target.currentValue || '');
      }
    },
    [platformConfig.companyName, platformConfig.companyTagline, brandLogoUrl]
  );

  const openGlobalBrandingModal = () => {
    openEditorForTarget({
      el: document.body,
      kind: 'branding',
      key: 'brand_logo',
      label: 'Global Site Branding & Logo',
      configField: 'brandLogoUrl',
      currentValue: brandLogoUrl,
      originalValue: '',
      hasOverride: Boolean(brandLogoUrl),
    });
  };

  const handleUploadImageFile = async (
    file: File | undefined,
    setter: (dataUrl: string) => void
  ) => {
    if (!file) return;
    setEditorError('');
    try {
      const compressed = await compressImageToDataUrl(file, 720, 0.8);
      setter(compressed);
    } catch {
      setEditorError('Unable to read image file. Please select a valid PNG, JPG, or WebP.');
    }
  };

  const handleSaveActiveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEditor) return;
    setEditorError('');
    setSaving(true);
    try {
      if (activeEditor.kind === 'branding') {
        await saveLiveOverride({
          kind: 'branding',
          key: 'brand_logo',
          value: draftBrandLogoUrl.trim(),
          configField: 'brandLogoUrl',
          brandingPatch: {
            companyName: draftBrandName.trim() || platformConfig.companyName,
            companyTagline: draftBrandTagline.trim(),
            brandLogoUrl: draftBrandLogoUrl.trim(),
          },
        });
        showToast('Branding updated live across the site.');
      } else if (activeEditor.kind === 'image') {
        const cleanUrl = draftImageUrl.trim();
        if (!cleanUrl) {
          setEditorError('Enter an image URL or upload an image file.');
          setSaving(false);
          return;
        }
        await saveLiveOverride({
          kind: 'image',
          key: activeEditor.key,
          value: cleanUrl,
        });
        // Immediate live DOM swap without waiting for observer
        if (activeEditor.el.tagName === 'IMG') {
          activeEditor.el.setAttribute('src', cleanUrl);
          activeEditor.el.dataset.atxApplied = '1';
        }
        showToast('Image updated live without reload.');
      } else {
        await saveLiveOverride({
          kind: 'text',
          key: activeEditor.key,
          value: draftText,
          configField: activeEditor.configField,
        });
        // Immediate live DOM update for generic leaf text nodes
        if (!activeEditor.configField) {
          const textNode = getPrimaryDirectTextNode(activeEditor.el);
          if (textNode) {
            textNode.nodeValue = draftText;
            activeEditor.el.dataset.atxApplied = '1';
          }
        }
        showToast('Text content updated live.');
      }
      setActiveEditor(null);
      window.setTimeout(scanVisiblePins, 120);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Unable to save live edit.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetActiveEdit = async () => {
    if (!activeEditor) return;
    setEditorError('');
    setSaving(true);
    try {
      await resetLiveOverride(activeEditor.kind, activeEditor.key);
      if (activeEditor.kind === 'image' && activeEditor.el.tagName === 'IMG') {
        const orig = activeEditor.el.dataset.atxOrigSrc || activeEditor.originalValue;
        if (orig) activeEditor.el.setAttribute('src', orig);
        delete activeEditor.el.dataset.atxApplied;
      } else if (activeEditor.kind === 'text' && !activeEditor.configField) {
        const textNode = getPrimaryDirectTextNode(activeEditor.el);
        const orig = activeEditor.el.dataset.atxOrigText || activeEditor.originalValue;
        if (textNode && orig) textNode.nodeValue = orig;
        delete activeEditor.el.dataset.atxApplied;
      }
      showToast('Restored original content.');
      setActiveEditor(null);
      window.setTimeout(scanVisiblePins, 120);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Unable to reset override.');
    } finally {
      setSaving(false);
    }
  };

  if (!canVisualEdit) {
    return null;
  }

  return (
    <div data-global-edit-ui="true" className="pointer-events-none fixed inset-0 z-[90]">
      {/* 1. Pinned Quick-Edit Pencil Icons on visible UI components */}
      {!activeEditor &&
        pins.map((pin) => {
          const KindIcon =
            pin.target.kind === 'image'
              ? ImageIcon
              : pin.target.kind === 'branding'
              ? Sparkles
              : Pencil;
          return (
            <button
              key={pin.id}
              type="button"
              data-global-edit-ui="true"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openEditorForTarget(pin.target);
              }}
              style={{ top: `${pin.top}px`, left: `${pin.left}px` }}
              title={`Quick Edit (${pin.target.label})`}
              aria-label={`Quick Edit ${pin.target.label}`}
              className={`pointer-events-auto fixed w-7 h-7 rounded-full flex items-center justify-center shadow-lg transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                pin.target.kind === 'branding'
                  ? 'bg-orange-600 text-white border-2 border-amber-200 shadow-orange-950/60'
                  : pin.target.kind === 'image'
                  ? 'bg-sky-600 text-white border-2 border-sky-200 shadow-sky-950/60'
                  : pin.target.hasOverride
                  ? 'bg-emerald-600 text-white border-2 border-emerald-200 shadow-emerald-950/60'
                  : 'bg-amber-500 text-slate-950 border-2 border-white shadow-amber-950/60'
              }`}
            >
              <KindIcon className="w-3.5 h-3.5" />
            </button>
          );
        })}

      {/* 2. Live Hover Bounding Frame + Quick Edit Button for ANY hovered text/image/branding */}
      {!activeEditor && hoveredPin && (
        <div
          data-global-edit-ui="true"
          style={{
            top: `${Math.max(2, hoveredPin.top - 3)}px`,
            left: `${Math.max(2, hoveredPin.left - 3)}px`,
            width: `${hoveredPin.width + 6}px`,
            height: `${hoveredPin.height + 6}px`,
          }}
          className="pointer-events-none fixed rounded-lg border-2 border-dashed border-amber-400 bg-amber-400/5 transition-all duration-75"
        >
          <button
            type="button"
            data-global-edit-ui="true"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openEditorForTarget(hoveredPin.target);
            }}
            className="pointer-events-auto absolute -top-8 right-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-950/95 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-400/80 text-[11px] font-semibold shadow-xl whitespace-nowrap transition-colors"
          >
            <Pencil className="w-3 h-3" />
            <span>Quick Edit · {hoveredPin.target.label}</span>
          </button>
        </div>
      )}

      {/* 3. Live Toast Confirmation */}
      {toastMsg && (
        <div
          data-global-edit-ui="true"
          className="pointer-events-auto fixed top-20 right-5 z-[105] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-950/95 border border-emerald-400/60 text-emerald-100 text-xs font-semibold shadow-2xl"
        >
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 4. Floating Global Edit Mode Toolbar Dock */}
      <div
        data-global-edit-ui="true"
        className="pointer-events-auto fixed bottom-4 right-4 z-[95] flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#090F1D]/95 backdrop-blur-xl border border-amber-400/65 shadow-[0_16px_48px_rgba(0,0,0,0.65)] text-slate-100 max-w-[calc(100vw-2rem)]"
      >
        <div className="flex items-center gap-2 pr-2 border-r border-slate-700/80">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
          <div className="leading-tight">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <span>Global Edit Mode</span>
              <span className="text-[10px] font-mono text-amber-300">
                ({overrideCount} {overrideCount === 1 ? 'override' : 'overrides'})
              </span>
            </div>
            <div className="text-[10px] text-slate-400">
              Click any pencil icon to update live
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={openGlobalBrandingModal}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-200 text-xs font-semibold transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>Branding</span>
        </button>

        {overrideCount > 0 && !confirmResetAll && (
          <button
            type="button"
            onClick={() => setConfirmResetAll(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/80 border border-slate-700 hover:border-rose-500/60 text-slate-300 hover:text-rose-200 text-xs font-medium transition-colors"
            title="Reset all live text and image overrides"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset All</span>
          </button>
        )}

        {confirmResetAll && (
          <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-rose-950/90 border border-rose-500/60 text-[11px]">
            <span className="text-rose-200 font-semibold">Reset all?</span>
            <button
              type="button"
              onClick={async () => {
                setConfirmResetAll(false);
                await resetAllLiveOverrides();
                showToast('All live overrides cleared.');
              }}
              className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setConfirmResetAll(false)}
              className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 hover:text-white"
            >
              Cancel
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => openSuperAdminRouteUrl()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>/shakil</span>
        </button>

        <button
          type="button"
          onClick={() => setGlobalEditMode(false)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors"
        >
          <X className="w-3.5 h-3.5" />
          <span>Exit</span>
        </button>
      </div>

      {/* 5. Live Quick Edit Popover Modal */}
      {activeEditor && (
        <div
          data-global-edit-ui="true"
          className="pointer-events-auto fixed inset-0 z-[110] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !saving && setActiveEditor(null)}
        >
          <div
            data-global-edit-ui="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-[#0B1222] border border-amber-400/50 shadow-2xl overflow-hidden text-slate-100"
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                  {activeEditor.kind === 'image' ? (
                    <ImageIcon className="w-4 h-4 text-sky-400" />
                  ) : activeEditor.kind === 'branding' ? (
                    <Layers className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Type className="w-4 h-4 text-amber-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-sm text-white truncate">
                    Quick Edit · {activeEditor.label}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono truncate">
                    {activeEditor.configField
                      ? `platform_config/${activeEditor.configField === 'boosterBrandName' ? 'boosters' : 'general'} · ${activeEditor.configField}`
                      : `platform_config/live_overrides · ${activeEditor.key}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setActiveEditor(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                aria-label="Close Quick Edit"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveActiveEdit} className="p-5 space-y-4">
              {editorError && (
                <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-500/50 text-xs text-rose-200">
                  {editorError}
                </div>
              )}

              {/* BRANDING EDITOR */}
              {activeEditor.kind === 'branding' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-300">
                      Company / Brand Name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={draftBrandName}
                      onChange={(e) => setDraftBrandName(e.target.value)}
                      placeholder="e.g. Alphatrdx.com"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-amber-400 focus:outline-none text-sm text-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-300">
                      Brand Hero Tagline
                    </label>
                    <input
                      type="text"
                      maxLength={400}
                      value={draftBrandTagline}
                      onChange={(e) => setDraftBrandTagline(e.target.value)}
                      placeholder="Primary headline shown across the hero"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-amber-400 focus:outline-none text-sm text-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-300">
                      Custom Brand Logo Image (URL or Upload — leave blank for default 3D Crest)
                    </label>
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
                        {draftBrandLogoUrl ? (
                          <img
                            src={draftBrandLogoUrl}
                            alt="Brand preview"
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <Sparkles className="w-5 h-5 text-amber-400" />
                        )}
                      </div>
                      <input
                        type="text"
                        value={draftBrandLogoUrl}
                        onChange={(e) => setDraftBrandLogoUrl(e.target.value)}
                        placeholder="https://... or upload logo"
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-white"
                      />
                      <input
                        ref={brandFileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          handleUploadImageFile(e.target.files?.[0], setDraftBrandLogoUrl)
                        }
                      />
                      <button
                        type="button"
                        onClick={() => brandFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-amber-200 shrink-0"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload</span>
                      </button>
                    </div>
                    {draftBrandLogoUrl && (
                      <button
                        type="button"
                        onClick={() => setDraftBrandLogoUrl('')}
                        className="text-[11px] text-amber-300 hover:text-amber-200 underline underline-offset-2"
                      >
                        Clear custom image &amp; restore 3D metallic crest
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* IMAGE EDITOR */}
              {activeEditor.kind === 'image' && (
                <div className="space-y-4">
                  <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 flex items-center justify-center min-h-[140px] max-h-[220px] overflow-hidden">
                    {draftImageUrl ? (
                      <img
                        src={draftImageUrl}
                        alt="Live preview"
                        className="max-h-[196px] max-w-full object-contain rounded-lg"
                      />
                    ) : (
                      <span className="text-xs text-slate-500">No image preview</span>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-300">
                      Image URL
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={draftImageUrl}
                        onChange={(e) => setDraftImageUrl(e.target.value)}
                        placeholder="https://example.com/image.png"
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-amber-400 focus:outline-none text-xs text-white"
                      />
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          handleUploadImageFile(e.target.files?.[0], setDraftImageUrl)
                        }
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-sky-300 shrink-0"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TEXT EDITOR */}
              {activeEditor.kind === 'text' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-semibold text-slate-300">Live Content</label>
                    <span className="font-mono text-[11px] text-slate-400">
                      {draftText.length} chars
                    </span>
                  </div>
                  {draftText.length > 75 ||
                  activeEditor.el.tagName === 'P' ||
                  activeEditor.configField === 'companyDescription' ||
                  activeEditor.configField === 'companyGoal' ||
                  activeEditor.configField === 'riskDisclosure' ? (
                    <textarea
                      rows={4}
                      autoFocus
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-amber-400 focus:outline-none text-sm text-white leading-relaxed"
                    />
                  ) : (
                    <input
                      type="text"
                      autoFocus
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-amber-400 focus:outline-none text-sm text-white"
                    />
                  )}
                  {activeEditor.hasOverride && activeEditor.originalValue && (
                    <div className="text-[11px] text-slate-400 bg-slate-900/70 border border-slate-800 rounded-lg px-3 py-2">
                      <span className="text-slate-500 font-semibold">Original: </span>
                      <span>{activeEditor.originalValue}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-3">
                <div>
                  {activeEditor.hasOverride && !activeEditor.configField && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleResetActiveEdit}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 hover:border-rose-500/60 text-xs font-semibold text-slate-300 hover:text-rose-200 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore Default</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setActiveEditor(null)}
                    className="px-4 py-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs font-semibold text-slate-300 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs font-bold transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{saving ? 'Saving Live...' : 'Save Live'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
