import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  GRAPH_ENTITIES,
  type Locale,
  type WorkbenchCopy,
  type WorkspaceView,
} from '../data/graphModel';
import { CloseIcon, SearchIcon } from './Icons';

interface CommandItem {
  id: string;
  group: 'view' | 'action' | 'entity';
  label: string;
  meta: string;
  searchBlob: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  copy: WorkbenchCopy;
  onJumpToEntity: (id: string) => void;
  onSelectView: (view: WorkspaceView) => void;
  onToggleTheme: () => void;
  onToggleLocale: () => void;
  onResetFilters: () => void;
}

export function CommandPalette({
  open,
  onClose,
  locale,
  copy,
  onJumpToEntity,
  onSelectView,
  onToggleTheme,
  onToggleLocale,
  onResetFilters,
}: CommandPaletteProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const executedActionRef = useRef<boolean>(false);
  const titleId = useId();
  const listboxId = useId();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        previousFocusRef.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        executedActionRef.current = false;
      }
      setQuery('');
      setActiveIndex(0);
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
      const shouldRestore = !executedActionRef.current;
      const prevEl = previousFocusRef.current;
      previousFocusRef.current = null;
      if (shouldRestore && prevEl && prevEl.isConnected) {
        requestAnimationFrame(() => prevEl.focus({ preventScroll: true }));
      }
    };
    dialog.addEventListener('close', handleClose);

    // Safari / fallback light-dismiss outside bounds
    let cleanupFallback: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };
      const onPointerDown = (e: PointerEvent) => {
        if (dialog.open) pressedOutside = isOutside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (dialog.open && pressedOutside && isOutside(e)) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback?.();
    };
  }, [onClose]);

  const allItems = useMemo<CommandItem[]>(() => {
    const viewItems: CommandItem[] = copy.bar.tabs.map((tab) => ({
      id: `view-${tab.id}`,
      group: 'view',
      label: tab.label,
      meta: tab.shortcut,
      searchBlob: `${tab.label} ${tab.id} view tab widok`,
      run: () => onSelectView(tab.id),
    }));

    const actionItems: CommandItem[] = [
      {
        id: 'act-cv-en',
        group: 'action',
        label: copy.table.cvEnLabel,
        meta: 'PDF',
        searchBlob: 'download cv pdf english resume',
        run: () => {
          const a = document.createElement('a');
          a.href = './cv/Nikodem_Reszka_CV_EN.pdf';
          a.download = 'Nikodem_Reszka_CV_EN.pdf';
          a.click();
        },
      },
      {
        id: 'act-cv-pl',
        group: 'action',
        label: copy.table.cvPlLabel,
        meta: 'PDF',
        searchBlob: 'pobierz cv pdf polski resume',
        run: () => {
          const a = document.createElement('a');
          a.href = './cv/Nikodem_Reszka_CV_PL.pdf';
          a.download = 'Nikodem_Reszka_CV_PL.pdf';
          a.click();
        },
      },
      {
        id: 'act-theme',
        group: 'action',
        label: locale === 'en' ? 'Toggle light / dark theme' : 'Przełącz jasny / ciemny motyw',
        meta: locale === 'en' ? 'Theme' : 'Motyw',
        searchBlob: 'theme dark light mode motyw ciemny jasny',
        run: () => onToggleTheme(),
      },
      {
        id: 'act-locale',
        group: 'action',
        label: locale === 'en' ? 'Switch to Polish (PL)' : 'Przełącz na angielski (EN)',
        meta: 'EN / PL',
        searchBlob: 'language polish english en pl język',
        run: () => onToggleLocale(),
      },
      {
        id: 'act-reset',
        group: 'action',
        label: copy.lenses.resetLabel,
        meta: copy.lenses.categories.all,
        searchBlob: 'reset clear filters wyczyść filtry',
        run: () => onResetFilters(),
      },
    ];

    const entityItems: CommandItem[] = GRAPH_ENTITIES.map((ent) => ({
      id: `ent-${ent.id}`,
      group: 'entity',
      label: ent.title[locale],
      meta: `${ent.code[locale]} · ${ent.period[locale]}`,
      searchBlob: `${ent.code[locale]} ${ent.title[locale]} ${ent.subtitle[locale]} ${ent.summary[locale]} ${ent.stack.join(' ')}`,
      run: () => onJumpToEntity(ent.id),
    }));

    return [...viewItems, ...actionItems, ...entityItems];
  }, [copy, locale, onJumpToEntity, onResetFilters, onSelectView, onToggleLocale, onToggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.meta.toLowerCase().includes(q) ||
        item.searchBlob.toLowerCase().includes(q)
    );
  }, [allItems, query]);

  useEffect(() => {
    if (activeIndex >= filtered.length) {
      setActiveIndex(0);
    }
  }, [filtered.length, activeIndex]);

  useEffect(() => {
    if (!open || filtered.length === 0) return;
    const activeItem = filtered[activeIndex];
    if (!activeItem) return;
    document.getElementById(`cmd-opt-${activeItem.id}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, filtered]);

  const executeItem = (item: CommandItem) => {
    executedActionRef.current = true;
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    }
    onClose();
    item.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((i) => (i + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((i) => Math.min(filtered.length - 1, i + 5));
    } else if (e.key === 'PageUp') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((i) => Math.max(0, i - 5));
    } else if (e.key === 'Home' && query === '' && filtered.length > 0) {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End' && query === '' && filtered.length > 0) {
      e.preventDefault();
      setActiveIndex(filtered.length - 1);
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      executeItem(filtered[activeIndex]);
    }
  };

  const activeItemId = filtered[activeIndex] ? `cmd-opt-${filtered[activeIndex].id}` : undefined;
  const groupLabels: Record<CommandItem['group'], string> = {
    view: copy.palette.viewsGroup,
    action: copy.palette.actionsGroup,
    entity: copy.palette.entitiesGroup,
  };

  return (
    <dialog
      ref={dialogRef}
      className="command-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, unknown>)}
    >
      <div className="palette-head">
        <h2 id={titleId} className="sr-only">
          {copy.palette.title}
        </h2>
        <SearchIcon size={16} />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={activeItemId}
          className="palette-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={copy.palette.placeholder}
          aria-label={copy.palette.title}
        />
        <button
          type="button"
          className="dialog-close-btn"
          aria-label={copy.palette.closeAria}
          onClick={() => dialogRef.current?.close()}
        >
          <CloseIcon size={16} />
        </button>
      </div>

      <div id={listboxId} className="palette-results" role="listbox" aria-label={copy.palette.title}>
        {!open ? null : filtered.length === 0 ? (
          <div className="palette-empty">{copy.palette.empty}</div>
        ) : (
          filtered.map((item, idx) => {
            const showGroupHeader = idx === 0 || filtered[idx - 1].group !== item.group;
            return (
              <div key={item.id} className="palette-entry-wrap">
                {showGroupHeader && (
                  <div className="palette-group-label mono" role="presentation">
                    {groupLabels[item.group]}
                  </div>
                )}
                <button
                  id={`cmd-opt-${item.id}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={idx === activeIndex}
                  className={idx === activeIndex ? 'palette-item is-active' : 'palette-item'}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => executeItem(item)}
                >
                  <span className="palette-item-label">{item.label}</span>
                  <span className="palette-item-meta mono">{item.meta}</span>
                </button>
              </div>
            );
          })
        )}
      </div>
    </dialog>
  );
}
