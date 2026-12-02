import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  GRAPH_EDGES,
  GRAPH_ENTITIES,
  type Locale,
  type WorkbenchCopy,
  type WorkspaceView,
} from '../data/graphModel';
import { CopyButton } from './CopyButton';
import {
  ArrowUpRightIcon,
  CloseIcon,
  DownloadIcon,
  GitHubIcon,
  GridIcon,
  ScatterIcon,
} from './Icons';

interface DossierInspectorProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  copy: WorkbenchCopy;
  selectedId: string;
  onSelectEntity: (id: string) => void;
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onReturnToProfile: () => void;
}

const SHEET_CURVE = 'cubic-bezier(0.32, 0.72, 0, 1)';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function DossierInspector({
  open,
  onClose,
  locale,
  copy,
  selectedId,
  onSelectEntity,
  activeView,
  onSelectView,
  onReturnToProfile,
}: DossierInspectorProps) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const suppressRestoreRef = useRef<boolean>(false);
  const wasOpenRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [entered, setEntered] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    mode: 'none' | 'pending' | 'drag' | 'scroll';
    startX: number;
    startY: number;
    lastY: number;
    lastTime: number;
    baseY: number;
    dragY: number;
    vy: number;
    fromHandle: boolean;
    pointerId: number | null;
  }>({
    active: false,
    mode: 'none',
    startX: 0,
    startY: 0,
    lastY: 0,
    lastTime: 0,
    baseY: 0,
    dragY: 0,
    vy: 0,
    fromHandle: false,
    pointerId: null,
  });

  const entity = GRAPH_ENTITIES.find((e) => e.id === selectedId) ?? GRAPH_ENTITIES[0];

  const applySheetOffset = useCallback((rawY: number) => {
    const drawerEl = drawerRef.current;
    const backdropEl = backdropRef.current;
    if (!drawerEl || !backdropEl) return 0;
    const y = rawY < 0 ? -Math.min(22, Math.abs(rawY) * 0.14) : rawY;
    const h = Math.max(220, drawerEl.getBoundingClientRect().height);
    const progress = Math.max(0, Math.min(1, y / h));
    drawerEl.style.transition = 'none';
    drawerEl.style.transform = `translate3d(0, ${y}px, 0)`;
    backdropEl.style.transition = 'none';
    backdropEl.style.opacity = String((1 - progress).toFixed(3));
    dragRef.current.dragY = y;
    return y;
  }, []);

  const snapSheetOpen = useCallback(() => {
    const drawerEl = drawerRef.current;
    const backdropEl = backdropRef.current;
    const layerEl = layerRef.current;
    drawerEl?.classList.remove('is-dragging');
    layerEl?.classList.remove('is-dragging');
    const reduced = prefersReducedMotion();
    if (drawerEl) {
      drawerEl.style.transition = reduced ? 'none' : `transform 260ms ${SHEET_CURVE}`;
      drawerEl.style.transform = 'translate3d(0, 0, 0)';
    }
    if (backdropEl) {
      backdropEl.style.transition = reduced ? 'none' : `opacity 220ms ${SHEET_CURVE}`;
      backdropEl.style.opacity = '1';
    }
    dragRef.current.dragY = 0;
    dragRef.current.baseY = 0;
  }, []);

  const dismissWithAnimation = useCallback((velocityY = 0) => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth <= 900;
    if (!isMobile || prefersReducedMotion()) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      dragRef.current.dragY = 0;
      onCloseRef.current();
      return;
    }

    if (closeTimerRef.current !== null) return;

    const drawerEl = drawerRef.current;
    const backdropEl = backdropRef.current;
    const layerEl = layerRef.current;
    drawerEl?.classList.remove('is-dragging');
    layerEl?.classList.remove('is-dragging');

    const drawerH = drawerEl?.getBoundingClientRect().height || 420;
    let curY = dragRef.current.dragY;
    if (drawerEl) {
      const m42 = new DOMMatrixReadOnly(getComputedStyle(drawerEl).transform).m42;
      if (Number.isFinite(m42)) curY = Math.max(0, m42);
    }

    const remaining = Math.max(40, drawerH - curY);
    const dur = Math.max(
      130,
      Math.min(270, Math.round(remaining / Math.max(0.75, velocityY * 1.15)))
    );

    if (drawerEl) {
      drawerEl.style.transition = `transform ${dur}ms ${SHEET_CURVE}`;
      drawerEl.style.transform = `translate3d(0, ${Math.ceil(drawerH + 24)}px, 0)`;
    }
    if (backdropEl) {
      backdropEl.style.transition = `opacity ${dur}ms ${SHEET_CURVE}`;
      backdropEl.style.opacity = '0';
    }

    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      dragRef.current.dragY = 0;
      onCloseRef.current();
    }, dur + 20);
  }, []);

  const finishSheetDrag = useCallback(() => {
    const d = dragRef.current;
    if (performance.now() - d.lastTime > 85) {
      d.vy = 0;
    }
    const drawerEl = drawerRef.current;
    const h = Math.max(220, drawerEl?.getBoundingClientRect().height || 420);
    const shouldDismiss =
      d.dragY >= Math.min(135, h * 0.34) || (d.dragY >= 24 && d.vy >= 0.45);
    if (shouldDismiss) {
      dismissWithAnimation(Math.max(0, d.vy));
    } else {
      snapSheetOpen();
    }
  }, [dismissWithAnimation, snapSheetOpen]);

  // Enter transition setup on mobile (no @keyframes so sheet stays interruptible)
  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    const drawerEl = drawerRef.current;
    const backdropEl = backdropRef.current;
    const layerEl = layerRef.current;
    drawerEl?.classList.remove('is-dragging');
    layerEl?.classList.remove('is-dragging');
    if (drawerEl) {
      drawerEl.style.transform = '';
      drawerEl.style.transition = '';
    }
    if (backdropEl) {
      backdropEl.style.opacity = '';
      backdropEl.style.transition = '';
    }
    dragRef.current = {
      active: false,
      mode: 'none',
      startX: 0,
      startY: 0,
      lastY: 0,
      lastTime: 0,
      baseY: 0,
      dragY: 0,
      vy: 0,
      fromHandle: false,
      pointerId: null,
    };

    if (!open) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        const shouldRestore = !suppressRestoreRef.current;
        const prevEl = previousFocusRef.current;
        previousFocusRef.current = null;
        if (shouldRestore && prevEl && prevEl.isConnected) {
          window.requestAnimationFrame(() => {
            prevEl.focus({ preventScroll: true });
          });
        }
      }
      setEntered(false);
      return;
    }

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      suppressRestoreRef.current = false;
      window.requestAnimationFrame(() => {
        closeBtnRef.current?.focus({ preventScroll: true });
      });
    }

    if (prefersReducedMotion() || window.innerWidth > 900) {
      setEntered(true);
      return;
    }

    setEntered(false);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setEntered(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [open]);

  // Keep scroll reset and focus inside drawer when navigating between connected entities
  useEffect(() => {
    if (!open) return;
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
    const raf = window.requestAnimationFrame(() => {
      const drawerEl = drawerRef.current;
      if (drawerEl && !drawerEl.contains(document.activeElement)) {
        closeBtnRef.current?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, selectedId]);

  // Clean up any pending timer on unmount
  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        dismissWithAnimation(0);
        return;
      }

      if (e.key === 'Tab') {
        const drawerEl = drawerRef.current;
        if (!drawerEl) return;
        const focusables = Array.from(
          drawerEl.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.getClientRects().length > 0);

        if (focusables.length === 0) {
          e.preventDefault();
          drawerEl.focus({ preventScroll: true });
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || !drawerEl.contains(active)) {
            e.preventDefault();
            last.focus({ preventScroll: true });
          }
        } else if (active === last || !drawerEl.contains(active)) {
          e.preventDefault();
          first.focus({ preventScroll: true });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, dismissWithAnimation]);

  // Native non-passive touch listeners for 1:1 interruptible mobile bottom-sheet swipe-down
  useEffect(() => {
    if (!open) return;
    const drawerEl = drawerRef.current;
    if (!drawerEl) return;

    const freezeIfClosing = (): number => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
        const m42 = new DOMMatrixReadOnly(getComputedStyle(drawerEl).transform).m42;
        const baseY = Number.isFinite(m42) ? Math.max(0, m42) : 0;
        applySheetOffset(baseY);
        return baseY;
      }
      return 0;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth > 900) return;
      if (e.touches.length !== 1) {
        if (dragRef.current.mode === 'drag') finishSheetDrag();
        dragRef.current.mode = 'none';
        dragRef.current.active = false;
        return;
      }

      const touch = e.touches[0];
      const target = e.target as HTMLElement | null;
      const inHandle = Boolean(target?.closest('[data-sheet-handle]'));
      const inTopRow = Boolean(target?.closest('.dossier-top-row'));
      const onInteractiveControl = Boolean(target?.closest('button, a, input, select, textarea'));
      if (!inHandle && inTopRow && onInteractiveControl) {
        dragRef.current.mode = 'none';
        dragRef.current.active = false;
        return;
      }

      const now = performance.now();
      const baseY = freezeIfClosing();
      dragRef.current = {
        active: true,
        mode: 'pending',
        startX: touch.clientX,
        startY: touch.clientY,
        lastY: touch.clientY,
        lastTime: now,
        baseY,
        dragY: baseY,
        vy: 0,
        fromHandle: inHandle || inTopRow,
        pointerId: touch.identifier,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const d = dragRef.current;
      if (!d.active || window.innerWidth > 900) return;
      if (e.touches.length !== 1 || d.mode === 'none' || d.mode === 'scroll') return;

      const touch = e.touches[0];
      const dy = touch.clientY - d.startY;
      const dx = touch.clientX - d.startX;

      if (d.mode === 'pending') {
        if (!d.fromHandle) {
          const scrollEl = scrollRef.current;
          if (scrollEl && scrollEl.scrollTop > 1) {
            d.mode = 'scroll';
            return;
          }
          if (Math.hypot(dx, dy) < 6) return;
          if (dy <= 0 || Math.abs(dx) > Math.abs(dy) * 1.15) {
            d.mode = 'scroll';
            return;
          }
          d.mode = 'drag';
        } else {
          if (Math.hypot(dx, dy) < 4) return;
          if (Math.abs(dx) > Math.abs(dy) * 1.35) {
            d.mode = 'scroll';
            return;
          }
          d.mode = 'drag';
        }
        drawerEl.classList.add('is-dragging');
        layerRef.current?.classList.add('is-dragging');
      }

      if (d.mode === 'drag') {
        if (e.cancelable) e.preventDefault();
        const now = performance.now();
        const dt = Math.max(4, now - d.lastTime);
        const instVy = (touch.clientY - d.lastY) / dt;
        d.vy = d.vy * 0.55 + instVy * 0.45;
        d.lastY = touch.clientY;
        d.lastTime = now;
        applySheetOffset(d.baseY + dy);
      }
    };

    const onTouchEnd = () => {
      const d = dragRef.current;
      if (!d.active) return;
      const mode = d.mode;
      const baseY = d.baseY;
      d.active = false;
      d.mode = 'none';
      if (mode === 'drag') {
        finishSheetDrag();
      } else if (baseY > 0) {
        snapSheetOpen();
      }
    };

    drawerEl.addEventListener('touchstart', onTouchStart, { passive: true });
    drawerEl.addEventListener('touchmove', onTouchMove, { passive: false });
    drawerEl.addEventListener('touchend', onTouchEnd, { passive: true });
    drawerEl.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      drawerEl.removeEventListener('touchstart', onTouchStart);
      drawerEl.removeEventListener('touchmove', onTouchMove);
      drawerEl.removeEventListener('touchend', onTouchEnd);
      drawerEl.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [open, applySheetOffset, finishSheetDrag, snapSheetOpen]);

  // Allow mouse dragging on the bottom-sheet grip handle in responsive desktop testing
  const handleMouseGripDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || window.innerWidth > 900) return;
    const drawerEl = drawerRef.current;
    if (!drawerEl) return;

    e.preventDefault();
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    const m42 = new DOMMatrixReadOnly(getComputedStyle(drawerEl).transform).m42;
    const baseY = Number.isFinite(m42) ? Math.max(0, m42) : 0;
    const now = performance.now();
    dragRef.current = {
      active: true,
      mode: 'drag',
      startX: e.clientX,
      startY: e.clientY,
      lastY: e.clientY,
      lastTime: now,
      baseY,
      dragY: baseY,
      vy: 0,
      fromHandle: true,
      pointerId: e.pointerId,
    };
    drawerEl.classList.add('is-dragging');
    layerRef.current?.classList.add('is-dragging');

    const onMove = (ev: globalThis.PointerEvent) => {
      const d = dragRef.current;
      if (!d.active || d.pointerId !== ev.pointerId) return;
      const moveNow = performance.now();
      const dt = Math.max(4, moveNow - d.lastTime);
      const instVy = (ev.clientY - d.lastY) / dt;
      d.vy = d.vy * 0.55 + instVy * 0.45;
      d.lastY = ev.clientY;
      d.lastTime = moveNow;
      applySheetOffset(d.baseY + (ev.clientY - d.startY));
    };

    const onUp = (ev: globalThis.PointerEvent) => {
      if (dragRef.current.pointerId !== ev.pointerId) return;
      dragRef.current.active = false;
      dragRef.current.mode = 'none';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      finishSheetDrag();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  if (!open) return null;

  const isSubject = entity.id === 'subject';
  const isContact = entity.id === 'contact-node';

  const connections = GRAPH_EDGES.filter(
    (edge) => edge.from === entity.id || edge.to === entity.id
  ).map((edge) => {
    const otherId = edge.from === entity.id ? edge.to : edge.from;
    const other = GRAPH_ENTITIES.find((item) => item.id === otherId)!;
    const dir = edge.from === entity.id ? '→' : '←';
    return { edge, other, dir };
  });

  const headlineText = isSubject ? copy.hero.displayTitle : entity.title[locale];

  const hasActions =
    !isSubject &&
    Boolean(
      (entity.launchView === 'vat' && activeView !== 'vat') ||
        (entity.launchView === 'life' && activeView !== 'life') ||
        entity.repoUrl ||
        (entity.externalUrl && entity.externalLabel)
    );

  return (
    <div
      ref={layerRef}
      className={entered ? 'inspector-layer is-entered' : 'inspector-layer'}
    >
      <div
        ref={backdropRef}
        className="inspector-backdrop"
        aria-hidden="true"
        onClick={() => dismissWithAnimation(0)}
      />

      <aside
        ref={drawerRef}
        className="dossier-drawer"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={entity.title[locale]}
      >
        <div
          className="drawer-sheet-handle"
          data-sheet-handle="true"
          aria-hidden="true"
          onPointerDown={handleMouseGripDown}
        >
          <div className="drawer-sheet-grip" />
        </div>

        <div className="dossier-top-row">
          <div className="dossier-top-meta">
            <span className={`dossier-code-badge cat-${entity.category}`}>
              {entity.code[locale]} · {entity.period[locale]}
            </span>
            {!isSubject && (
              <button
                type="button"
                className="dossier-back-btn"
                onClick={() => {
                  suppressRestoreRef.current = true;
                  onReturnToProfile();
                }}
              >
                {copy.inspector.backToSubject}
              </button>
            )}
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            className="drawer-close-btn"
            aria-label={copy.inspector.closeDrawerAria}
            onClick={() => dismissWithAnimation(0)}
          >
            <CloseIcon size={17} />
          </button>
        </div>

        <div ref={scrollRef} className="dossier-scroll">
          <h2 className="dossier-h2">{headlineText}</h2>
          <p className="dossier-subtitle">{entity.subtitle[locale]}</p>

          {isSubject && (
            <>
              <p className="dossier-summary">{entity.summary[locale]}</p>

              <div className="dossier-cta-row">
                <a
                  className="btn btn-primary hero-primary-cta"
                  href={copy.bar.cvHref}
                  download={copy.bar.cvFilename}
                >
                  <DownloadIcon size={15} />
                  <span>{copy.inspector.heroCtaPrimary}</span>
                </a>

                <a
                  className="btn"
                  href={copy.bar.altCvHref}
                  download={copy.bar.altCvFilename}
                >
                  <DownloadIcon size={14} />
                  <span>{copy.inspector.heroCtaSecondary}</span>
                </a>

                <CopyButton
                  value={copy.contact.emailValue}
                  label={copy.inspector.heroCopyEmail}
                  ariaLabel={copy.contact.copyEmailAria}
                  successText={copy.contact.copySuccess}
                  failureText={copy.contact.copyFailure}
                />
              </div>

              <dl className="dossier-facts">
                {copy.inspector.facts.map((fact) => (
                  <div key={fact.label} className="dossier-fact-row">
                    <dt>{fact.label}</dt>
                    <dd className="tabular">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}

          {!isSubject && (
            <>
              <div className="dossier-narrative">
                {entity.story[locale].map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>

              <div className="dossier-section">
                <h3 className="dossier-section-title">{copy.inspector.highlightsHeading}</h3>
                <ul className="dossier-bullets">
                  {entity.highlights[locale].map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            </>
          )}

          <div className="dossier-stack-line mono">{entity.stack.join(' · ')}</div>

          {isContact && (
            <div className="dossier-contact-box">
              <div className="dossier-contact-item">
                <a className="dossier-contact-link" href={`mailto:${copy.contact.emailValue}`}>
                  {copy.contact.emailValue}
                </a>
                <CopyButton
                  value={copy.contact.emailValue}
                  label={locale === 'en' ? 'Copy' : 'Kopiuj'}
                  ariaLabel={copy.contact.copyEmailAria}
                  successText={copy.contact.copySuccess}
                  failureText={copy.contact.copyFailure}
                  compact
                />
              </div>
              <div className="dossier-cta-row">
                <a
                  className="btn btn-compact btn-primary"
                  href={copy.bar.cvHref}
                  download={copy.bar.cvFilename}
                >
                  <DownloadIcon size={14} />
                  <span>{copy.inspector.heroCtaPrimary}</span>
                </a>
                <a
                  className="btn btn-compact"
                  href={copy.bar.altCvHref}
                  download={copy.bar.altCvFilename}
                >
                  <DownloadIcon size={14} />
                  <span>{copy.inspector.heroCtaSecondary}</span>
                </a>
              </div>
            </div>
          )}

          {hasActions && (
            <div className="dossier-actions-row">
              {entity.launchView === 'vat' && activeView !== 'vat' && (
                <button
                  type="button"
                  className="btn btn-compact btn-primary"
                  onClick={() => {
                    suppressRestoreRef.current = true;
                    onSelectView('vat');
                  }}
                >
                  <ScatterIcon size={14} />
                  <span>{copy.inspector.openVatLab}</span>
                </button>
              )}
              {entity.launchView === 'life' && activeView !== 'life' && (
                <button
                  type="button"
                  className="btn btn-compact btn-primary"
                  onClick={() => {
                    suppressRestoreRef.current = true;
                    onSelectView('life');
                  }}
                >
                  <GridIcon size={14} />
                  <span>{copy.inspector.openLifeLab}</span>
                </button>
              )}
              {entity.repoUrl && (
                <a
                  className="btn btn-compact"
                  href={entity.repoUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <GitHubIcon size={14} />
                  <span>{copy.inspector.openRepo}</span>
                  <ArrowUpRightIcon size={13} />
                </a>
              )}
              {entity.externalUrl && entity.externalLabel && (
                <a
                  className="btn btn-compact"
                  href={entity.externalUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <span>{entity.externalLabel[locale]}</span>
                  <ArrowUpRightIcon size={13} />
                </a>
              )}
            </div>
          )}

          {!isSubject && connections.length > 0 && (
            <div className="dossier-section">
              <h3 className="dossier-section-title">{copy.inspector.connectedHeading}</h3>
              <div className="connected-chips">
                {connections.map(({ edge, other, dir }) => (
                  <button
                    key={edge.id}
                    type="button"
                    className={`connected-chip cat-${other.category}`}
                    onClick={() => onSelectEntity(other.id)}
                  >
                    <span className="mono">
                      {dir} {other.code[locale]}
                    </span>
                    <span>{other.shortLabel[locale]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
