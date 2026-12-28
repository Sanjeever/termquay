import type useConnectionForm from './useConnectionForm';

import { t as translate } from '../../i18n/index.ts';
import SelectControl from '../../components/SelectControl';
import { Input } from '../../components/ui';
import Icon from '../../components/Icon';

type FieldProps = { model: ReturnType<typeof useConnectionForm> };

export function ConnectionProtocol({ model }: FieldProps) {
  const { busy, saving, protocol, clearSecrets, setAuthKind, setProtocol, setReplace } = model;
  return (
    <div
      className="protocol-filters connection-protocol-picker"
      role="group"
      aria-label={translate('connections:protocol')}
    >
      {['ssh', 'rdp'].map((value) => (
        <button
          type="button"
          key={value}
          aria-pressed={protocol === value}
          disabled={busy || saving}
          onClick={() => {
            if (value === protocol) return;
            clearSecrets();
            setAuthKind('password');
            setProtocol(value);
            setReplace(true);
          }}
        >
          <Icon name={value === 'ssh' ? 'console' : 'desktop'} width="15" />
          {value.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function ConnectionIdentity({ model }: FieldProps) {
  const { saved, groups, busy, saving } = model;
  return (
    <div className="connection-identity">
      <Input
        name="name"
        label={translate('connections:name')}
        labelPlacement="outside"
        placeholder={translate('connections:defaultsToHostAddress')}
        defaultValue={saved?.name}
        size="sm"
        isDisabled={busy || saving}
      />
      <label className="form-field">
        {translate('connections:groups')}
        <SelectControl name="group" defaultValue={saved?.group_id || ''} disabled={busy || saving}>
          <option value="">{translate('connections:ungrouped')}</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </SelectControl>
      </label>
    </div>
  );
}

export default function ConnectionEndpointFields({ model }: FieldProps) {
  const {
    temporary,
    busy,
    systemRDP,
    gateways,
    saved,
    protocol,
    saving,
    parsed,
    rdpResolution,
    setRDPResolution,
    rdpClient,
    setRDPClient,
    rdpGateway,
    setRDPGateway,
  } = model;
  return (
    <>
      <div className="host-port" key={`address-${parsed?.epoch || 0}`}>
        <Input
          autoFocus={!temporary}
          name="host"
          label={translate('connections:host')}
          labelPlacement="outside"
          placeholder={translate('connections:hostnameOrIP')}
          defaultValue={parsed?.value.host ?? saved?.host}
          isRequired
          errorMessage={translate('connections:enterAHostnameOrIP')}
          size="sm"
          isDisabled={busy || saving}
          autoComplete="off"
        />
        <Input
          key={protocol}
          name="port"
          label={translate('connections:port')}
          labelPlacement="outside"
          placeholder={translate('connections:port')}
          type="number"
          defaultValue={String(
            protocol === 'ssh' && parsed
              ? parsed.value.port
              : saved?.protocol === protocol
                ? saved.port
                : protocol === 'ssh'
                  ? 22
                  : 3389,
          )}
          min={1}
          max={65535}
          isRequired
          errorMessage={translate('connections:enterAnIntegerFrom1To65535')}
          size="sm"
          isDisabled={busy || saving}
        />
      </div>
      <Input
        className="connection-username"
        key={`user-${parsed?.epoch || 0}`}
        name="username"
        label={translate('connections:username')}
        labelPlacement="outside"
        placeholder={translate('connections:username')}
        defaultValue={parsed?.value.username ?? saved?.username}
        isRequired
        errorMessage={translate('connections:enterAUsername')}
        size="sm"
        isDisabled={busy || saving}
        autoComplete="off"
      />
      {protocol === 'rdp' && (
        <Input
          className="connection-auth"
          name="domain"
          label={translate('connections:domainOptional')}
          labelPlacement="outside"
          placeholder={translate('connections:domain')}
          defaultValue={saved?.domain}
          size="sm"
          isDisabled={busy || saving}
        />
      )}
      {protocol === 'rdp' && (
        <label className="form-field connection-client">
          {translate('connections:client')}
          <SelectControl
            value={rdpClient}
            disabled={busy || saving}
            onChange={(e) => {
              setRDPClient(e.target.value);
              if (e.target.value !== 'system' && rdpResolution === 'multimon')
                setRDPResolution('dynamic');
            }}
          >
            <option value="internal">{translate('connections:builtInClient')}</option>
            <option value="system" disabled={!systemRDP}>
              {translate('connections:systemClientMstsc')}
            </option>
          </SelectControl>
        </label>
      )}
      {protocol === 'rdp' && rdpClient === 'internal' && (
        <label className="form-field connection-client">
          {translate('connections:connectionRoute')}
          <SelectControl
            value={rdpGateway}
            disabled={busy || saving}
            onChange={(event) => setRDPGateway(event.target.value)}
          >
            <option value="">{translate('connections:direct')}</option>
            {gateways.map((gateway) => (
              <option key={gateway.id} value={gateway.id}>
                {translate('connections:viaSSH')}
                {gateway.name}
              </option>
            ))}
          </SelectControl>
        </label>
      )}
    </>
  );
}
