import { useInstallPrompt } from '../hooks/useInstallPrompt';
import type { Appearance, Settings, TextSize } from '../lib/types';
import { Segmented } from './ui/Segmented';
import { Slider } from './ui/Slider';
import { Sheet } from './ui/Sheet';
import { Switch } from './ui/Switch';

interface Props {
  open: boolean;
  settings: Settings;
  onChange: (next: Settings) => void;
  onClose: () => void;
}

const SIZES: TextSize[] = ['small', 'medium', 'large'];
const APPEARANCES: Appearance[] = ['system', 'light', 'dark'];

export function SettingsSheet({ open, settings, onChange, onClose }: Props) {
  const { canInstall, install, standalone, isIOS } = useInstallPrompt();

  return (
    <Sheet open={open} onClose={onClose} eyebrow="Red Line Live" title="Settings">
      <div className="sheet-body">
        {/* Inset grouped lists, as in the Settings app. */}
        <div className="group">
          <div className="setting">
            <div>
              <div className="setting-name">Appearance</div>
              <div className="setting-help">Auto follows your device. Dock stays dark.</div>
            </div>
            <Segmented
              label="Appearance"
              options={['Auto', 'Light', 'Dark']}
              value={Math.max(0, APPEARANCES.indexOf(settings.appearance))}
              onChange={(i) => onChange({ ...settings, appearance: APPEARANCES[i] })}
            />
          </div>

          <div className="setting">
            <div>
              <div className="setting-name">Text size</div>
              <div className="setting-help">Scales the whole board.</div>
            </div>
            <Segmented
              label="Text size"
              options={['S', 'M', 'L']}
              value={Math.max(0, SIZES.indexOf(settings.size))}
              onChange={(i) => onChange({ ...settings, size: SIZES[i] })}
            />
          </div>
        </div>

        <div className="group">
          <div className="setting stacked">
            <div>
              <div className="setting-name">Brightness</div>
              <div className="setting-help">Dims the whole screen.</div>
            </div>
            <Slider
              label="Brightness"
              min={0.2}
              max={1}
              value={settings.brightness}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(brightness) => onChange({ ...settings, brightness })}
            />
          </div>

          <div className="setting stacked">
            <div>
              <div className="setting-name">Warmth</div>
              <div className="setting-help">Shifts white toward amber, easier on the eyes at night.</div>
            </div>
            <Slider
              label="White warmth"
              min={0}
              max={1}
              value={settings.warmth}
              format={(v) => (v < 0.02 ? 'Off' : `${Math.round(v * 100)}%`)}
              onChange={(warmth) => onChange({ ...settings, warmth })}
            />
          </div>
        </div>

        <div className="group">
          <div className="setting">
            <div>
              <div className="setting-name">Keep screen awake</div>
              <div className="setting-help">Good for a dock or desk display.</div>
            </div>
            <Switch label="Keep screen awake" checked={settings.keepAwake} onChange={(v) => onChange({ ...settings, keepAwake: v })} />
          </div>

          <div className="setting">
            <div>
              <div className="setting-name">Demo data</div>
              <div className="setting-help">Simulated trains, useful offline or for trying the app.</div>
            </div>
            <Switch label="Demo data" checked={settings.demo} onChange={(v) => onChange({ ...settings, demo: v })} />
          </div>
        </div>

        {!standalone && (canInstall || isIOS) && (
          <div className="group">
            <div className="setting">
              <div>
                <div className="setting-name">Install app</div>
                <div className="setting-help">
                  {canInstall ? 'Add Red Line Live to your home screen.' : 'In Safari, tap Share, then Add to Home Screen.'}
                </div>
              </div>
              {canInstall && (
                <button className="btn solid" onClick={install}>
                  Install
                </button>
              )}
            </div>
          </div>
        )}

        <p className="legal">
          Train data from the Chicago Transit Authority Train Tracker API. This is an independent project and is not
          affiliated with or endorsed by the CTA.
        </p>
      </div>
    </Sheet>
  );
}
