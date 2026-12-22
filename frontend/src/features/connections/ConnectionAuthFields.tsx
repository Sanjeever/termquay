import type useConnectionForm from './useConnectionForm';

import { t as translate } from '../../i18n/index.ts';
import SelectControl from '../../components/SelectControl';
import { Button, Input } from '../../components/ui';
import { SelectPrivateKey } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import Icon from '../../components/Icon';
import { SelectSSHCertificate } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';

export default function ConnectionAuthFields({
  model,
}: {
  model: ReturnType<typeof useConnectionForm>;
}) {
  const {
    temporary,
    busy,
    setError,
    saved,
    protocol,
    authKind,
    setAuthKind,
    mfa,
    setMFA,
    referenceID,
    setReferenceID,
    references,
    certificate,
    setCertificate,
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
    credentialEpoch,
    keySource,
    setKeySource,
    clearSecrets,
  } = model;

  return (
    <>
      {referenceID ? (
        <p className="muted">
          {translate('connections:reuseSelected')}
          {authKind === 'private_key'
            ? translate('connections:privateKey')
            : translate('connections:password')}
          {translate('connections:credentials')}
        </p>
      ) : saved?.credential_id && !replace ? (
        <div className="saved-credential">
          <span>{translate('connections:savedCredentials')}</span>
          <Button
            size="sm"
            variant="light"
            isDisabled={busy || saving}
            onPress={() => setReplace(true)}
          >
            {translate('connections:replaceCredentials')}
          </Button>
        </div>
      ) : authKind === 'keyboard_interactive' && protocol === 'ssh' ? (
        <label className="form-field">
          {translate('connections:authenticationMethod')}
          <SelectControl
            value={authKind}
            disabled={busy || saving}
            onChange={(event) => {
              clearSecrets();
              setAuthKind(event.target.value);
            }}
          >
            <option value="password">{translate('connections:password')}</option>
            <option value="private_key">{translate('connections:privateKey')}</option>
            <option value="agent">SSH Agent</option>
            <option value="keyboard_interactive">
              {translate('connections:interactiveAuthenticationVerificationCode')}
            </option>
          </SelectControl>
        </label>
      ) : (
        <>
          {saved?.credential_id && authKind === 'private_key' && (
            <div className="muted">
              {translate('connections:leaveBlankToReuseSavedCredentials')}
            </div>
          )}
          {protocol === 'ssh' && (
            <label className="form-field connection-auth">
              {translate('connections:authenticationMethod')}
              <SelectControl
                value={authKind}
                disabled={busy || saving}
                onChange={(e) => {
                  clearSecrets();
                  setAuthKind(e.target.value);
                }}
              >
                <option value="password">{translate('connections:password')}</option>
                <option value="private_key">{translate('connections:privateKey')}</option>
                <option value="agent">SSH Agent</option>
                <option value="keyboard_interactive">
                  {translate('connections:interactiveAuthenticationVerificationCode')}
                </option>
              </SelectControl>
            </label>
          )}
          {protocol === 'ssh' && authKind === 'agent' ? (
            <Input
              name="identity_agent"
              label={translate('connections:agentAddressOptional')}
              labelPlacement="outside"
              defaultValue={saved?.identity_agent}
              isDisabled={busy || saving}
              size="sm"
            />
          ) : protocol === 'ssh' && authKind === 'private_key' ? (
            <>
              <label className="form-field">
                {translate('connections:privateKeySource')}
                <SelectControl
                  value={keySource}
                  disabled={busy || saving}
                  onChange={(e) => {
                    clearSecrets();
                    setKeySource(e.target.value);
                  }}
                >
                  <option value="file">{translate('connections:localFile')}</option>
                  <option value="paste">{translate('connections:pasteContents')}</option>
                </SelectControl>
              </label>
              {keySource === 'file' ? (
                <div className="button-row">
                  <Button
                    size="sm"
                    variant="bordered"
                    isDisabled={busy || saving}
                    onPress={async () => {
                      try {
                        const selection = await SelectPrivateKey();
                        if (selection.id) {
                          clearSecrets();
                          setPrivateKey(selection);
                        }
                      } catch (e) {
                        setError(e);
                      }
                    }}
                  >
                    {translate('connections:selectPrivateKeyFile')}
                  </Button>
                  {privateKey && <span className="file-path">{privateKey.name}</span>}
                </div>
              ) : (
                <label className="form-field">
                  {translate('connections:privateKeyContents')}
                  <textarea
                    key={`key-${credentialEpoch}`}
                    name="private_key"
                    rows={3}
                    disabled={busy || saving}
                    spellCheck={false}
                    autoComplete="off"
                  />
                </label>
              )}
              <Input
                key={`passphrase-${credentialEpoch}`}
                name="passphrase"
                label={translate('connections:privateKeyPassphrase')}
                labelPlacement="outside"
                placeholder={translate('connections:optional')}
                type="password"
                size="sm"
                autoComplete="off"
                isDisabled={busy || saving}
              />
            </>
          ) : (
            <Input
              key={`password-${credentialEpoch}`}
              name="password"
              label={translate('connections:password')}
              labelPlacement="outside"
              placeholder={
                passwordLoading
                  ? translate('connections:reading')
                  : translate('connections:password')
              }
              type={showPassword ? 'text' : 'password'}
              value={password}
              onValueChange={setPassword}
              size="sm"
              autoComplete="off"
              isDisabled={busy || saving || passwordLoading}
              endContent={
                <button
                  type="button"
                  className="password-toggle"
                  aria-label={
                    showPassword
                      ? translate('connections:hidePassword')
                      : translate('connections:showPassword')
                  }
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  <Icon name={showPassword ? 'eyeOff' : 'eye'} width="17" />
                </button>
              }
            />
          )}
        </>
      )}
      {protocol === 'ssh' && authKind !== 'keyboard_interactive' && (
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={mfa}
            disabled={busy || saving}
            onChange={(event) => setMFA(event.target.checked)}
          />
          {translate('connections:continueInteractiveAuthenticationMFA')}
        </label>
      )}
      {protocol === 'ssh' && authKind === 'private_key' && (
        <details>
          <summary>{translate('connections:sSHUserCertificate')}</summary>
          <div className="connection-options-fields">
            <Button
              size="sm"
              variant="light"
              isDisabled={busy || saving}
              onPress={async () => {
                try {
                  const value = await SelectSSHCertificate();
                  if (value) setCertificate(value);
                } catch (e) {
                  setError(e);
                }
              }}
            >
              {translate('connections:selectCertificateFile')}
            </Button>
            <label className="form-field">
              {translate('connections:userCertificate')}
              <textarea
                aria-label={translate('connections:sSHUserCertificate')}
                rows={3}
                value={certificate}
                maxLength={65536}
                onChange={(event) => setCertificate(event.target.value)}
                disabled={busy || saving}
                spellCheck={false}
              />
            </label>
          </div>
        </details>
      )}
      {!temporary && !!references.length && (
        <details>
          <summary>{translate('connections:reuseExistingCredentials')}</summary>
          <label className="form-field">
            {translate('connections:credentials')}
            <SelectControl
              aria-label={translate('connections:reuseExistingCredentials')}
              value={referenceID}
              disabled={busy || saving}
              onChange={(event) => {
                const value = references.find((reference) => reference.id === event.target.value);
                clearSecrets();
                setReferenceID(event.target.value);
                setAuthKind(value?.kind || saved?.auth_method || 'password');
              }}
            >
              <option value="">
                {translate('connections:configureIndependentlyForThisConnection')}
              </option>
              {references
                .filter((reference) => protocol === 'ssh' || reference.kind === 'password')
                .map((reference) => (
                  <option key={reference.id} value={reference.id}>
                    {reference.names?.[0] || translate('connections:noLinkedCredentials')} ·{' '}
                    {reference.kind === 'password'
                      ? translate('connections:password')
                      : translate('connections:privateKey')}{' '}
                    · {reference.connection_ids?.length || 0} {translate('connections:connections')}
                  </option>
                ))}
            </SelectControl>
          </label>
        </details>
      )}
    </>
  );
}
