import { GlassButton, GlassSegmented, GlassSheet, GlassSwitch } from '@zakisheriff/liquid-glass';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import type { Settings, TextSize } from '../lib/types';

interface Props {
  open: boolean;
  settings: Settings;
  onChange: (next: Settings) => void;
  onClose: () => void;
}

const SIZES: TextSize[] = ['small', 'medium', 'large'];

export function SettingsSheet({ open, settings, onChange, onClose }: Props) {
  const { canInstall, install, standalone, isIOS } = useInstallPrompt();

  return (
    <GlassSheet open={open} onClose={onClose} aria-label="Settings">
      <div className="sheet-pad">
        <h2 className="sheet-title">Settings</h2>

        <div className="setting">
          <div>
            <div className="setting-name">Text size</div>
            <div className="setting-help">Scales the whole board.</div>
          </div>
          <GlassSegmented
            size="sm"
            options={['S', 'M', 'L']}
            value={Math.max(0, SIZES.indexOf(settings.size))}
            onChange={(i) => onChange({ ...settings, size: SIZES[i] })}
            aria-label="Text size"
          />
        </div>

        <div className="setting">
          <div>
            <div className="setting-name">Keep screen awake</div>
            <div className="setting-help">Good for a dock or desk display.</div>
          </div>
          <GlassSwitch checked={settings.keepAwake} onChange={(v) => onChange({ ...settings, keepAwake: v })} aria-label="Keep screen awake" />
        </div>

        <div className="setting">
          <div>
            <div className="setting-name">Demo data</div>
            <div className="setting-help">Simulated trains, useful offline or for trying the app.</div>
          </div>
          <GlassSwitch checked={settings.demo} onChange={(v) => onChange({ ...settings, demo: v })} tint="#ffb02e" aria-label="Demo data" />
        </div>

        {!standalone && (canInstall || isIOS) && (
          <div className="setting">
            <div>
              <div className="setting-name">Install app</div>
              <div className="setting-help">
                {canInstall ? 'Add Red Line Live to your home screen.' : 'In Safari, tap Share, then Add to Home Screen.'}
              </div>
            </div>
            {canInstall && (
              <GlassButton size="sm" variant="filled" tint="#ff2d55" onClick={install}>
                Install
              </GlassButton>
            )}
          </div>
        )}

        <p className="legal">
          Train data from the Chicago Transit Authority Train Tracker API. This is an independent project and is not
          affiliated with or endorsed by the CTA.
        </p>
      </div>
    </GlassSheet>
  );
}
