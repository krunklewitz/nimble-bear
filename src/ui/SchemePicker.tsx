import { usePlatform } from "./PlatformContext";
import { SCHEMES } from "./prefs";

/** Picks the colour scheme for this device (Lab Settings, user request 2026-12-10); the app recolours at once. */
export function SchemePicker() {
  const { scheme, setScheme } = usePlatform();
  return (
    <fieldset className="choice scheme-picker">
      <legend>Colour scheme <span className="small">(this computer only)</span></legend>
      {SCHEMES.map((s) => (
        <label key={s.id} className={`option scheme-option ${scheme === s.id ? "selected" : ""}`}>
          <input type="radio" name="color-scheme" checked={scheme === s.id} onChange={() => setScheme(s.id)} />
          <span className="scheme-swatch" aria-hidden="true">
            {s.theme ? [s.theme.background, s.theme.paper, s.theme.primary, s.theme.text].map((c) => <span key={c} style={{ background: c }} />) : <span className="owlbear-swatch" />}
          </span>
          <span>
            <strong>{s.name}</strong> <span className="small">{s.text}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
