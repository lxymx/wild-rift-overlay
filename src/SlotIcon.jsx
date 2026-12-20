import { useId, useState } from "react";
import { uploadIcon } from "./uploadIcon.js";

// Small icon box for one pick or ban slot. Click it to upload an image.
export function SlotIcon({ icon, onChange }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setFailed(false);
    try {
      onChange(await uploadIcon(file));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="slot-icon">
      <input id={id} className="file-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleFile} />
      <label
        htmlFor={id}
        className={`icon-box ${icon ? "has" : ""} ${failed ? "error" : ""}`}
        title={failed ? "Upload failed. Use PNG, JPEG, WebP or GIF." : icon ? "Replace icon" : "Upload icon"}
      >
        {icon ? <img src={icon} alt="" /> : busy ? "…" : "+"}
      </label>
      {icon && (
        <button type="button" className="icon-remove" onClick={() => onChange("")} title="Remove icon">
          ×
        </button>
      )}
    </span>
  );
}
