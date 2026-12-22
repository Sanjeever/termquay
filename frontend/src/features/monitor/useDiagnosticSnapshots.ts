import { t as translate, currentLocale } from '../../i18n/index.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import {
  CaptureDiagnosticSnapshot,
  ListDiagnosticSnapshots,
  ReadDiagnosticSnapshot,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  DiagnosticCaptureOptions,
  DiagnosticSection,
  DiagnosticSnapshot,
  DiagnosticSnapshotInfo,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
const initialOptions: DiagnosticCaptureOptions = {
  system: true,
  file_systems: true,
  processes: false,
  ports: true,
  containers: false,
  docker_socket: '/var/run/docker.sock',
  services: [],
  service_logs: false,
  logs: [],
};
const lines = (value: string) =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
type Snapshot = Omit<DiagnosticSnapshot, 'sections'> & { sections: DiagnosticSection[] };
export default function useDiagnosticSnapshots({
  targets,
  initial,
  onClose,
}: {
  targets: { id: string; name: string }[];
  initial?: string;
  onClose(): void;
}) {
  useTranslation();
  const [workspace, setWorkspace] = useState(initial || targets[0]?.id || '');
  const [options, setOptions] = useState(initialOptions);
  const [services, setServices] = useState('');
  const [logs, setLogs] = useState('');
  const [items, setItems] = useState<DiagnosticSnapshotInfo[]>([]);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [baseline, setBaseline] = useState<Snapshot>();
  const [baselineID, setBaselineID] = useState('');
  const [section, setSection] = useState('');
  const [expanded, setExpanded] = useState(-1);
  const [selected, setSelected] = useState(new Set<number>());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useMessageState('');
  const [saved, setSaved] = useState('');
  const [deleting, setDeleting] = useState(false);
  const pending = useRef<{ cancel(): void }>();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    void refresh().catch((e) => {
      if (mounted.current) setError(e);
    });
    return () => {
      mounted.current = false;
      pending.current?.cancel();
    };
  }, [setError]);
  async function refresh() {
    const value = await ListDiagnosticSnapshots();
    if (mounted.current) setItems(value || []);
  }
  async function operation<T>(request: Promise<T> & { cancel(): void }, apply: (value: T) => void) {
    setBusy(true);
    setError('');
    pending.current = request;
    try {
      const value = await request;
      if (mounted.current) apply(value);
    } catch (e) {
      if (mounted.current) setError(e);
    } finally {
      if (pending.current === request) pending.current = undefined;
      if (mounted.current) setBusy(false);
    }
  }
  function show(value: DiagnosticSnapshot, isSaved: boolean) {
    setSnapshot({ ...value, sections: value.sections || [] });
    setSelected(new Set((value.sections || []).map((_, index) => index)));
    setExpanded(-1);
    setSection('');
    setSaved(isSaved ? JSON.stringify([value.info.id, value.info.name]) : '');
    if (value.info.id === baselineID) {
      setBaseline(undefined);
      setBaselineID('');
    }
  }
  function capture() {
    void operation(
      CaptureDiagnosticSnapshot(workspace, {
        ...options,
        services: lines(services),
        logs: lines(logs),
      }),
      (value) => {
        if (snapshot) {
          setBaseline(snapshot);
          setBaselineID(snapshot.info.id);
        }
        show(
          {
            ...value,
            info: {
              ...value.info,
              name: `${(targets.find((target) => target.id === workspace)?.name || translate('monitor:host')).slice(0, 24)} · ${new Date(value.info.time).toLocaleString(currentLocale())}`,
            },
          },
          false,
        );
      },
    );
  }
  useEffect(() => {
    if (!baselineID || baselineID === baseline?.info.id) return;
    let ended = false;
    const request = ReadDiagnosticSnapshot(baselineID);
    request
      .then((value) => {
        if (!ended) {
          setBaseline({ ...value, sections: value.sections || [] });
          setSection('');
        }
      })
      .catch((e) => {
        if (!ended) {
          setError(e);
          setBaseline(undefined);
        }
      });
    return () => {
      ended = true;
      request.cancel();
    };
  }, [baselineID, baseline?.info.id, setError]);
  const sectionName = (item: DiagnosticSection) =>
    (
      {
        system: translate('monitor:systemAndResources'),
        filesystems: translate('monitor:filesystems'),
        processes: translate('monitor:processes2'),
        ports: translate('monitor:listeningPorts'),
        containers: translate('monitor:dockerContainers'),
      } as Record<string, string>
    )[item.kind] || item.name;
  const key = (item: DiagnosticSection) => `${item.kind}:${item.name}`;
  const before = new Map((baseline?.sections || []).map((item) => [key(item), item]));
  const after = new Map((snapshot?.sections || []).map((item) => [key(item), item]));
  const keys = [...new Set([...before.keys(), ...after.keys()])];
  const oldSection = before.get(section),
    newSection = after.get(section);
  const snapshotSignature = snapshot ? JSON.stringify([snapshot.info.id, snapshot.info.name]) : '';
  const same = (name: string) => {
    const left = before.get(name),
      right = after.get(name);
    return (
      !!left &&
      !!right &&
      left.content === right.content &&
      left.error === right.error &&
      left.truncated === right.truncated
    );
  };
  return {
    targets,
    onClose,
    workspace,
    setWorkspace,
    options,
    setOptions,
    services,
    setServices,
    logs,
    setLogs,
    items,
    setItems,
    snapshot,
    setSnapshot,
    baseline,
    setBaseline,
    baselineID,
    setBaselineID,
    section,
    setSection,
    expanded,
    setExpanded,
    selected,
    setSelected,
    busy,
    error,
    setError,
    saved,
    setSaved,
    deleting,
    setDeleting,
    pending,
    refresh,
    operation,
    show,
    capture,
    sectionName,
    key,
    before,
    after,
    keys,
    oldSection,
    newSection,
    snapshotSignature,
    same,
  };
}
