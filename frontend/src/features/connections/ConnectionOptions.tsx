import type useConnectionForm from './useConnectionForm';

import { t as translate } from '../../i18n/index.ts';
import SelectControl from '../../components/SelectControl';
import { platforms } from './PlatformIcon';
import { Input } from '../../components/ui';

export default function ConnectionOptions({
  model,
}: {
  model: ReturnType<typeof useConnectionForm>;
}) {
  const {
    temporary,
    busy,
    preference,
    saved,
    protocol,
    route,
    setRoute,
    connectionIndex,
    jumpCandidates,
    saving,
    rdpClipboard,
    setRDPClipboard,
    rdpResolution,
    setRDPResolution,
    rdpClient,
  } = model;

  return (
    <>
      {!temporary && (
        <details
          className="connection-options"
          open={!!preference?.environment || !!preference?.tags?.length}
        >
          <summary>{translate('connections:environmentAndTags')}</summary>
          <div className="connection-options-fields">
            {protocol === 'ssh' && (
              <label className="form-field">
                {translate('connections:remoteShell')}
                <SelectControl
                  name="remote_shell"
                  defaultValue={preference?.remote_shell || ''}
                  disabled={busy || saving}
                >
                  <option value="">{translate('connections:serverShell')}</option>
                  <option value="cmd">cmd.exe</option>
                  <option value="powershell">Windows PowerShell</option>
                  <option value="pwsh">PowerShell 7</option>
                </SelectControl>
              </label>
            )}
            <label className="form-field">
              {translate('connections:platformIcon')}
              <SelectControl
                name="platform_icon"
                defaultValue={preference?.platform_icon || ''}
                disabled={busy || saving}
              >
                <option value="">{translate('connections:detectPlatform')}</option>
                {Object.entries(platforms).map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </SelectControl>
            </label>
            <label className="form-field">
              {translate('connections:environment')}
              <SelectControl
                name="environment"
                defaultValue={preference?.environment || ''}
                disabled={busy || saving}
              >
                <option value="">{translate('connections:notSet')}</option>
                <option value="production">{translate('connections:production')}</option>
                <option value="staging">{translate('connections:staging')}</option>
                <option value="development">{translate('connections:development')}</option>
              </SelectControl>
            </label>
            <Input
              name="tags"
              label={translate('connections:tagsCommaSeparated')}
              labelPlacement="outside"
              defaultValue={preference?.tags?.join(', ') || ''}
              maxLength={1040}
              size="sm"
              isDisabled={busy || saving}
            />
          </div>
        </details>
      )}
      {protocol === 'rdp' && (
        <details className="connection-options">
          <summary>{translate('connections:remoteDesktopOptions')}</summary>
          <div className="connection-options-fields">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={rdpClipboard}
                onChange={(e) => setRDPClipboard(e.target.checked)}
                disabled={busy || saving}
              />
              {translate('connections:textClipboard')}
            </label>
            <label className="form-field">
              {translate('connections:remoteResolution')}
              <SelectControl
                value={rdpResolution}
                onChange={(e) => setRDPResolution(e.target.value)}
                disabled={busy || saving}
              >
                <option value="dynamic">{translate('connections:fitWindow')}</option>
                <option value="1280x800">1280 × 800</option>
                <option value="1920x1080">1920 × 1080</option>
                {rdpClient === 'system' && (
                  <option value="multimon">{translate('connections:allMonitors')}</option>
                )}
              </SelectControl>
            </label>
          </div>
        </details>
      )}
      {protocol === 'ssh' && (
        <details open={route !== 'direct'}>
          <summary>{translate('connections:jumpHostsAndProxy')}</summary>
          <div className="connection-options-fields">
            <label className="form-field">
              {translate('connections:connectionRoute')}
              <SelectControl
                value={route}
                onChange={(event) => setRoute(event.target.value)}
                disabled={busy || saving}
              >
                <option value="direct">{translate('connections:direct')}</option>
                <option value="jump">{translate('connections:sSHJumpHost')}</option>
                <option value="proxy">{translate('connections:sOCKS5Proxy')}</option>
              </SelectControl>
            </label>
            {route === 'jump' && (
              <label className="form-field">
                {translate('connections:nextHop')}
                <SelectControl
                  name="jump"
                  defaultValue={saved?.jump_id || ''}
                  disabled={busy || saving}
                  required
                >
                  <option value="">{translate('connections:selectJumpHost')}</option>
                  {jumpCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.jump_id
                        ? translate('connections:via') +
                          (connectionIndex.get(c.jump_id)?.name ||
                            translate('connections:jumpHost'))
                        : ''}
                    </option>
                  ))}
                </SelectControl>
              </label>
            )}
            {route === 'proxy' && (
              <Input
                name="proxy_address"
                label={translate('connections:sOCKS5ProxyHostPort')}
                labelPlacement="outside"
                placeholder="127.0.0.1:1080"
                defaultValue={saved?.proxy_address}
                size="sm"
                isRequired
                errorMessage={translate('connections:enterASOCKS5ProxyAddress')}
                isDisabled={busy || saving}
              />
            )}
          </div>
        </details>
      )}
    </>
  );
}
