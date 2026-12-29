import { message as uiMessage } from '../../i18n/messages.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import {
  SaveConnection,
  GetConnectionPassword,
  ParseQuickConnection,
  SetRDPResolution,
  SetRDPClient,
  SetConnectionPreference,
  SetPlatformOptions,
  GetConnectionPreferences,
  ReleasePrivateKey,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { RDPOptions } from '../rdp/RDPView';
import type {
  PrivateKeySelection,
  CredentialReference,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import {
  ListCredentialReferences,
  SaveConnectionWithCredential,
  SetConnectionTags,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  Connection,
  ConnectionPreference,
  Group,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import type { Request } from '../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models';
import type { ConnectionStep } from '../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models';

export default function useConnectionForm({
  initialAddress = '',
  connection,
  temporary,
  groups,
  connections,
  busy,
  connectionError,
  connectionSteps = [],
  onConnect,
  onSaved,
  onClose,
  onCancel,
  rdpOptions,
  preference,
  systemRDP,
  gateways = [],
}: {
  connection?: Connection;
  temporary: boolean;
  initialAddress?: string;
  groups: Group[];
  busy: boolean;
  connectionError: string;
  connections: Connection[];
  preference?: ConnectionPreference;
  systemRDP: boolean;
  gateways?: { id: string; name: string }[];
  connectionSteps?: ConnectionStep[];
  onConnect(connection: Connection, auth?: Request, options?: RDPOptions): Promise<boolean>;
  onSaved(): void;
  onClose(): void;
  onCancel(): void;
  rdpOptions?: RDPOptions;
}) {
  useTranslation();
  const [error, setError] = useMessageState('');
  const [saved, setSaved] = useState(connection);
  const [protocol, setProtocol] = useState(connection?.protocol || 'ssh');
  const [authKind, setAuthKind] = useState(connection?.auth_method || 'password');
  const [mfa, setMFA] = useState(connection?.mfa || false);
  const [referenceID, setReferenceID] = useState('');
  const [references, setReferences] = useState<CredentialReference[]>([]);
  const [certificate, setCertificate] = useState(connection?.certificate || '');
  const [route, setRoute] = useState(
    connection?.jump_id ? 'jump' : connection?.proxy_address ? 'proxy' : 'direct',
  );
  const connectionIndex = new Map(connections.map((value) => [value.id, value]));
  const jumpCandidates = connections.filter((value) => {
    if (value.protocol !== 'ssh') return false;
    let current: Connection | undefined = value;
    let depth = 0;
    const seen = new Set<string>();
    while (current) {
      if (current.id === saved?.id || seen.has(current.id) || depth++ >= 4) return false;
      seen.add(current.id);
      current = connectionIndex.get(current.jump_id || '');
    }
    return true;
  });
  useEffect(() => {
    let ended = false;
    ListCredentialReferences()
      .then((values) => {
        if (!ended) setReferences(values || []);
      })
      .catch((e) => {
        if (!ended) setError(e);
      });
    return () => {
      ended = true;
    };
  }, [setError]);
  useEffect(() => {
    setReferenceID('');
  }, [protocol]);
  const [privateKey, setPrivateKey] = useState<PrivateKeySelection>();
  const privateKeyRef = useRef(privateKey);
  privateKeyRef.current = privateKey;
  useEffect(
    () => () => {
      if (privateKeyRef.current) ReleasePrivateKey(privateKeyRef.current.id);
    },
    [],
  );
  const [replace, setReplace] = useState(
    !connection?.credential_id || !connection.auth_method || connection.auth_method === 'password',
  );
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(
    !!connection?.credential_id &&
      (!connection.auth_method || connection.auth_method === 'password'),
  );
  const originalPassword = useRef('');
  const [saving, setSaving] = useState(false);
  const [stored, setStored] = useState(false);
  const [credentialEpoch, setCredentialEpoch] = useState(0);
  const [quickAddress, setQuickAddress] = useState(initialAddress);
  const [targetReady, setTargetReady] = useState(!temporary || !!connection);
  const [parsing, setParsing] = useState(false);
  const [keySource, setKeySource] = useState('file');
  const [parsed, setParsed] = useState<{ value: Connection; epoch: number }>();
  const [rdpClipboard, setRDPClipboard] = useState(rdpOptions?.clipboard || false);
  const [rdpResolution, setRDPResolution] = useState(rdpOptions?.resolution || 'dynamic');
  const [rdpClient, setRDPClient] = useState(
    rdpOptions?.client || preference?.rdp_client || 'internal',
  );
  const [rdpGateway, setRDPGateway] = useState(rdpOptions?.gateway || '');
  const form = useRef<HTMLFormElement>(null);

  /* oxlint-disable react/exhaustive-deps -- Read the initial saved password once; password edits and load completion must not clear the original-password baseline. */
  useEffect(() => {
    if (!passwordLoading || !connection) return;
    let active = true;
    const request = GetConnectionPassword(connection.id);
    request
      .then((value) => {
        if (active) {
          originalPassword.current = value;
          setPassword(value);
        }
      })
      .catch((e) => {
        if (active) setError(uiMessage('connections:couldNotReadPassword', { value1: e }));
      })
      .finally(() => {
        if (active) setPasswordLoading(false);
      });
    return () => {
      active = false;
      request.cancel();
      originalPassword.current = '';
    };
  }, [setError]);
  /* oxlint-enable react/exhaustive-deps */

  async function parseAddress() {
    if (!quickAddress.trim() || parsing) return;
    setParsing(true);
    setError('');
    try {
      const value = await ParseQuickConnection(quickAddress);
      clearSecrets();
      setProtocol('ssh');
      setAuthKind('password');
      setReplace(true);
      setParsed((prev) => ({ value, epoch: (prev?.epoch || 0) + 1 }));
      setTargetReady(true);
    } catch (e) {
      setError(e);
    } finally {
      setParsing(false);
    }
  }

  async function submit(mode: 'save' | 'connect' | 'both') {
    if (saving || busy || passwordLoading || !targetReady || !form.current?.reportValidity())
      return;
    const data = new FormData(form.current);
    const host = String(data.get('host')).trim();
    const config: Connection = {
      id: saved?.id || '',
      name: String(data.get('name') || host).trim(),
      host,
      port: Number(data.get('port')),
      protocol,
      username: String(data.get('username')),
      group_id: String(data.get('group') || ''),
      domain: String(data.get('domain') || ''),
      credential_id: saved?.credential_id || '',
      auth_method: protocol === 'ssh' ? (replace ? authKind : saved?.auth_method || '') : '',
      identity_agent:
        protocol === 'ssh' && authKind === 'agent'
          ? String(data.get('identity_agent') || saved?.identity_agent || '')
          : '',
      jump_id: protocol === 'ssh' ? String(data.get('jump') || '') : '',
    };
    config.mfa = protocol === 'ssh' && authKind !== 'keyboard_interactive' && mfa;
    config.certificate = protocol === 'ssh' && authKind === 'private_key' ? certificate : '';
    if (route !== 'jump') config.jump_id = '';
    config.proxy_address =
      protocol === 'ssh' && route === 'proxy' ? String(data.get('proxy_address') || '').trim() : '';
    const request: Request = {
      host,
      port: config.port,
      username: config.username,
      password: String(data.get('password') || ''),
      private_key: String(data.get('private_key') || ''),
      passphrase: String(data.get('passphrase') || ''),
      fingerprint: '',
      cols: 100,
      rows: 30,
      auth_method: protocol === 'ssh' ? authKind : '',
      identity_agent: config.identity_agent,
      private_key_token: privateKey?.id,
      jump_id: config.jump_id,
      mfa: config.mfa,
    };
    setError('');
    request.certificate = config.certificate;
    request.remote_shell = String(data.get('remote_shell') || '');
    request.proxy_address = config.proxy_address;
    try {
      if (mode !== 'connect') {
        if (request.password === originalPassword.current) request.password = '';
        setSaving(true);
        const result = referenceID
          ? await SaveConnectionWithCredential(config, request, referenceID)
          : await SaveConnection(config, request);
        setSaved(result);
        setStored(true);
        onSaved();
        try {
          const latest = (await GetConnectionPreferences())?.[result.id];
          const icon = String(data.get('platform_icon') || '');
          if (
            icon !== (latest?.platform_icon || '') ||
            request.remote_shell !== (latest?.remote_shell || '')
          )
            await SetPlatformOptions(result.id, icon, request.remote_shell);
          await SetConnectionPreference(
            result.id,
            !!latest?.favorite,
            String(data.get('environment') || ''),
          );
          await SetConnectionTags(
            result.id,
            String(data.get('tags') || '')
              .split(/[,，]/)
              .map((tag) => tag.trim())
              .filter(Boolean),
          );
          if (protocol === 'rdp') {
            await SetRDPResolution(result.id, rdpResolution);
            await SetRDPClient(result.id, rdpClient);
          }
        } catch (e) {
          setError(
            uiMessage('connections:configurationSavedButPreferencesCouldNotBeSaved', { value1: e }),
          );
          return;
        }
        onSaved();
        setSaving(false);
        if (mode === 'save') {
          onClose();
          return;
        }
        clearSecrets();
        request.password = '';
        request.private_key = '';
        request.passphrase = '';
        if (
          await onConnect(result, undefined, {
            clipboard: rdpClipboard,
            resolution: rdpResolution,
            client: rdpClient,
            gateway: rdpClient === 'internal' ? rdpGateway : '',
          })
        )
          onClose();
      } else if (
        await onConnect(config, request, {
          clipboard: rdpClipboard,
          resolution: rdpResolution,
          client: rdpClient,
          gateway: rdpClient === 'internal' ? rdpGateway : '',
        })
      )
        onClose();
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
      clearSecrets();
      request.password = '';
      request.private_key = '';
      request.passphrase = '';
    }
  }
  function clearSecrets() {
    setPassword('');
    setShowPassword(false);
    originalPassword.current = '';
    if (privateKeyRef.current) {
      ReleasePrivateKey(privateKeyRef.current.id);
      setPrivateKey(undefined);
    }
    for (const name of ['password', 'private_key', 'passphrase']) {
      const field = form.current?.elements.namedItem(name) as HTMLInputElement | null;
      if (field) field.value = '';
    }
    if (form.current) setCredentialEpoch((value) => value + 1);
  }
  return {
    connection,
    temporary,
    groups,
    busy,
    connectionError,
    connectionSteps,
    onClose,
    onCancel,
    preference,
    systemRDP,
    gateways,
    error,
    setError,
    saved,
    protocol,
    setProtocol,
    authKind,
    setAuthKind,
    mfa,
    setMFA,
    referenceID,
    setReferenceID,
    references,
    certificate,
    setCertificate,
    route,
    setRoute,
    connectionIndex,
    jumpCandidates,
    privateKey,
    setPrivateKey,
    replace,
    setReplace,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    passwordLoading,
    saving,
    stored,
    credentialEpoch,
    quickAddress,
    setQuickAddress,
    targetReady,
    setTargetReady,
    parsing,
    keySource,
    setKeySource,
    parsed,
    rdpClipboard,
    setRDPClipboard,
    rdpResolution,
    setRDPResolution,
    rdpClient,
    setRDPClient,
    rdpGateway,
    setRDPGateway,
    form,
    parseAddress,
    clearSecrets,
    submit,
  };
}
