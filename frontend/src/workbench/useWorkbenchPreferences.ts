import type useWorkbenchState from './useWorkbenchState';

import { message as uiMessage } from '../i18n/messages.ts';
import { useCallback, useEffect } from 'react';
import {
  GetCatalog,
  GetConnectionPreferences,
  ListSnippets,
} from '../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import {
  GetPortableUI,
  SavePortableUI,
} from '../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { applyPortableUI, capturePortableUI } from '../features/settings/portable';
import {
  mergeShortcuts,
  shortcutConflict,
  shortcutDefinitions,
  shortcutStorageKey,
  type Shortcuts,
} from '../lib/shortcuts';

export default function useWorkbenchPreferences(state: ReturnType<typeof useWorkbenchState>) {
  const {
    catalog,
    setCatalog,
    setStorageError,
    setCatalogLoading,
    setPreferences,
    setPreferenceError,
    setPreferenceLoadError,
    setPortableError,
    setPortableFailure,
    portableGeneration,
    transferHeight,
    fontSize,
    palette,
    setSnippets,
    setSnippetError,
    setShortcuts,
    setShortcutError,
  } = state;
  const reload = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const data = await GetCatalog();
      try {
        setPreferences((await GetConnectionPreferences()) || {});
        setPreferenceLoadError('');
      } catch (e) {
        setPreferenceLoadError(e);
      }
      setCatalog({ ...data, groups: data.groups ?? [], connections: data.connections ?? [] });
      setStorageError('');
    } catch (e) {
      setStorageError(e);
    } finally {
      setCatalogLoading(false);
    }
  }, [setPreferenceLoadError, setStorageError, setPreferences, setCatalogLoading, setCatalog]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const needSnippets =
    !state.appLock.status?.locked &&
    (palette ||
      (!state.settings &&
        !state.current?.docker?.open &&
        state.current?.panels?.tool === 'snippets'));
  useEffect(() => {
    if (!needSnippets) {
      setSnippets([]);
      return;
    }
    let ended = false;
    const request = ListSnippets();
    request
      .then((values) => {
        if (!ended) {
          setSnippets(values || []);
          setSnippetError('');
        }
      })
      .catch((e) => {
        if (!ended) setSnippetError(e);
      });
    return () => {
      ended = true;
      request.cancel();
    };
  }, [needSnippets, setSnippetError, setSnippets]);
  useEffect(() => {
    try {
      const stored = localStorage.getItem(shortcutStorageKey);
      if (!stored) return;
      const values = mergeShortcuts(JSON.parse(stored));
      for (const d of shortcutDefinitions) {
        if (typeof values[d.id] !== 'string' || shortcutConflict(d.id, values[d.id], values))
          throw uiMessage('common:invalidShortcutConfigurationResetItInSettings');
      }
      setShortcuts(values);
    } catch (e) {
      setShortcutError(e);
    }
  }, [setShortcutError, setShortcuts]);
  function saveShortcuts(values: Shortcuts) {
    try {
      localStorage.setItem(shortcutStorageKey, JSON.stringify(values));
      setShortcuts(values);
      setShortcutError('');
      window.dispatchEvent(new Event('termquay:portable-changed'));
    } catch (e) {
      setShortcutError(e);
    }
  }
  const savePortable = useCallback(async () => {
    const request = ++portableGeneration.current;
    try {
      await SavePortableUI(capturePortableUI());
      if (request === portableGeneration.current) setPortableError('');
    } catch (error) {
      if (request === portableGeneration.current) {
        setPortableError(error);
        setPortableFailure((value) => value + 1);
      }
    }
  }, [setPortableError, portableGeneration, setPortableFailure]);
  const storageMode = catalog?.session_only;
  useEffect(() => {
    if (storageMode === undefined) return;
    let ended = false;
    let changed = false;
    let timer: ReturnType<typeof setTimeout>;
    const restored = () => {
      try {
        setShortcuts(mergeShortcuts(JSON.parse(localStorage.getItem(shortcutStorageKey) || '{}')));
      } catch (e) {
        setShortcutError(e);
      }
    };
    const save = () => {
      changed = true;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!ended) void savePortable();
      }, 300);
    };
    window.addEventListener('termquay:portable-restored', restored);
    window.addEventListener('termquay:portable-changed', save);
    GetPortableUI()
      .then(async (values) => {
        if (ended || changed) return;
        if (Object.keys(values || {}).length) applyPortableUI(values);
        else await savePortable();
      })
      .catch((e) => {
        if (!ended)
          setPreferenceError(uiMessage('common:couldNotReadInterfaceSettings', { value1: e }));
      });
    return () => {
      ended = true;
      // oxlint-disable-next-line react/exhaustive-deps -- Invalidate the latest generation, including requests started after setup.
      ++portableGeneration.current;
      clearTimeout(timer);
      window.removeEventListener('termquay:portable-restored', restored);
      window.removeEventListener('termquay:portable-changed', save);
    };
  }, [
    storageMode,
    savePortable,
    setShortcutError,
    setPreferenceError,
    portableGeneration,
    setShortcuts,
  ]);
  useEffect(() => {
    localStorage.setItem('termquay.layout.transfer-height', String(transferHeight));
  }, [transferHeight]);
  useEffect(() => {
    localStorage.setItem('termquay.terminal.font-size', String(fontSize));
  }, [fontSize]);
  return { reload, saveShortcuts, savePortable };
}
