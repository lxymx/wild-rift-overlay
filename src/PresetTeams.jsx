import { useState } from "react";
import { SlotIcon } from "./SlotIcon.jsx";
import {
  ROSTER_ROLES,
  emptyPresetTeam,
  loadPresetTeams,
  newPresetId,
  normalizePreset,
  presetInTeams,
  savePresetTeams,
} from "./presetTeams.js";

function PresetTeamFields({ draft, setDraft }) {
  function setPlayer(i, field, value) {
    const players = draft.players.map((p, pi) => (pi === i ? { ...p, [field]: value } : p));
    setDraft({ ...draft, players });
  }
  return (
    <>
      <div className="modal-field">
        <label className="muted">Team Name</label>
        <input
          className="input"
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          placeholder="Fnatic"
          maxLength={24}
        />
      </div>
      <div className="modal-field">
        <label className="muted">Team Tag (3–4 Letters)</label>
        <input
          className="input"
          value={draft.tag}
          onChange={(e) => setDraft({ ...draft, tag: e.target.value.toUpperCase().slice(0, 4) })}
          placeholder="FNC"
          maxLength={4}
        />
      </div>
      <div className="modal-field">
        <label className="muted">Team Logo</label>
        <div className="setup-logo-row">
          <SlotIcon icon={draft.logo} onChange={(url) => setDraft({ ...draft, logo: url })} />
          <span className="muted" style={{ fontSize: 11 }}>Upload (resized and compressed) or paste an image URL.</span>
        </div>
        <input
          className="input"
          value={draft.logo}
          onChange={(e) => setDraft({ ...draft, logo: e.target.value.trim() })}
          placeholder="https://… or /icons/logo.png"
        />
      </div>
      <div className="modal-field">
        <label className="muted">Team Color</label>
        <div className="color-row">
          <input type="color" value={draft.color} onChange={(e) => setDraft({ ...draft, color: e.target.value })} />
          <input
            className="input"
            value={draft.color}
            onChange={(e) => setDraft({ ...draft, color: e.target.value })}
            placeholder="#FF5900"
            maxLength={7}
          />
        </div>
      </div>
      <div className="modal-field">
        <label className="muted">Region / Seed Label</label>
        <input
          className="input"
          value={draft.region}
          onChange={(e) => setDraft({ ...draft, region: e.target.value })}
          placeholder="SEA #1"
          maxLength={24}
        />
      </div>
      <div className="modal-field">
        <label className="muted">Coach Name</label>
        <input
          className="input"
          value={draft.coach}
          onChange={(e) => setDraft({ ...draft, coach: e.target.value })}
          placeholder="Coach name"
          maxLength={24}
        />
      </div>
      <div className="modal-field">
        <label className="muted">Roster (P1–P5 IGN + Role)</label>
        <div className="player-rows">
          {draft.players.map((p, i) => (
            <div className="player-row" key={i}>
              <select
                className="input player-role"
                value={p.role || ROSTER_ROLES[i]}
                onChange={(e) => setPlayer(i, "role", e.target.value)}
              >
                {ROSTER_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <input
                className="input"
                value={p.ign || ""}
                onChange={(e) => setPlayer(i, "ign", e.target.value)}
                placeholder={`P${i + 1} IGN`}
                maxLength={16}
              />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// Main Teams page: global preset teams library (localStorage, separate from Test Mode).
export function PresetTeamsManager() {
  const [presets, setPresets] = useState(() => loadPresetTeams());
  const [draft, setDraft] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  function commit(next) {
    setPresets(next);
    savePresetTeams(next);
  }

  function openAdd() {
    setDraft(emptyPresetTeam());
    setEditingId(null);
  }

  function openEdit(preset) {
    setDraft({
      ...preset,
      players: (preset.players || []).map((p, i) => ({ ign: p.ign || "", role: p.role || ROSTER_ROLES[i] })),
    });
    setEditingId(preset.id);
  }

  function save() {
    if (!draft) return;
    if (!draft.name.trim() || !draft.tag.trim()) return;
    const clean = normalizePreset({ ...draft, id: editingId || newPresetId() });
    if (editingId) {
      commit(presets.map((p) => (p.id === editingId ? clean : p)));
    } else {
      commit([...presets, clean]);
    }
    setDraft(null);
    setEditingId(null);
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    commit(presets.filter((p) => p.id !== deleteTarget.id));
    setDeleteTarget(null);
  }

  return (
    <section className="dash-view">
      <div className="dash-view-head">
        <div>
          <h2 className="dash-view-title">Teams</h2>
          <p className="dash-empty" style={{ marginTop: 4 }}>
            Preset teams you can import into any tournament. Saved on this device, separate from Test Mode.
          </p>
        </div>
        <button type="button" className="btn dash-add-btn" onClick={openAdd}>+ Add Preset Team</button>
      </div>

      {presets.length === 0 ? (
        <p className="dash-empty">No preset teams yet. Click "+ Add Preset Team" to create one.</p>
      ) : (
        <div className="team-card-grid">
          {presets.map((team) => (
            <div className="team-card" key={team.id} style={{ borderTopColor: team.color }}>
              <div className="team-card-head">
                <div className="team-card-logo">
                  {team.logo ? <img src={team.logo} alt="" /> : <span>{(team.name || "?").slice(0, 1).toUpperCase()}</span>}
                </div>
                <div>
                  <strong className="team-card-name">{team.name || "Unnamed team"}</strong>
                  <span className="team-card-tag">
                    {team.tag || "—"}
                    {team.region ? ` · ${team.region}` : ""}
                  </span>
                </div>
              </div>
              <div className="team-card-meta">
                <span>Roster: {team.players.filter((p) => p.ign).length} / 5</span>
                <span>Coach: {team.coach || "—"}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <i style={{ width: 10, height: 10, borderRadius: 3, background: team.color, display: "inline-block" }} />
                  {team.color}
                </span>
              </div>
              <div className="team-card-actions">
                <button type="button" className="btn small ghost" onClick={() => openEdit(team)}>Edit</button>
                <button type="button" className="btn small ghost" onClick={() => setDeleteTarget(team)}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {draft && (
        <div className="modal-backdrop" onClick={() => setDraft(null)}>
          <div className="modal-card" style={{ background: "#1B1D29" }} onClick={(e) => e.stopPropagation()}>
            <h2>{editingId ? "Edit Preset Team" : "Add Preset Team"}</h2>
            <PresetTeamFields draft={draft} setDraft={setDraft} />
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setDraft(null)}>Cancel</button>
              <button type="button" className="btn primary" onClick={save} disabled={!draft.name.trim() || !draft.tag.trim()}>
                Save Preset Team
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="modal-card" style={{ background: "#1B1D29", maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: 0 }}>Delete preset team?</h3>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Remove <strong style={{ color: "#fff" }}>{deleteTarget.name || deleteTarget.tag || "this team"}</strong> from your preset library?
              Tournaments that already imported it keep their own copy.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button type="button" className="btn danger" onClick={confirmDelete}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// Multi-select picker used in Tournament Setup → Teams and the tournament Teams tab.
export function PresetTeamPicker({ teams, teamCount, onImport }) {
  const [presets] = useState(() => loadPresetTeams());
  const [checked, setChecked] = useState([]);
  const current = Array.isArray(teams) ? teams : [];
  const full = current.length >= (Number(teamCount) || 0);
  const available = presets.filter((p) => !presetInTeams(p, current));
  const chosen = available.filter((p) => checked.includes(p.id));
  const room = Math.max(0, (Number(teamCount) || 0) - current.length);

  if (presets.length === 0) {
    return (
      <div className="preset-picker">
        <strong>Select Preset Team</strong>
        <p className="muted" style={{ fontSize: 12, margin: "6px 0 0" }}>
          No preset teams saved yet. Add them from Leagues → Teams.
        </p>
      </div>
    );
  }

  function toggle(id) {
    setChecked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  }

  function importSelected() {
    if (chosen.length === 0) return;
    onImport(chosen.slice(0, room));
    setChecked([]);
  }

  return (
    <div className="preset-picker">
      <div className="preset-picker-head">
        <strong>Select Preset Team</strong>
        <span className="muted" style={{ fontSize: 12 }}>
          {full ? "Tournament is full." : `${room} slot${room === 1 ? "" : "s"} left`}
        </span>
      </div>
      <div className="preset-picker-list">
        {presets.map((preset) => {
          const already = presetInTeams(preset, current);
          const on = checked.includes(preset.id);
          const disabled = already || full;
          return (
            <label key={preset.id} className={`preset-pick-row ${on ? "is-checked" : ""} ${disabled ? "is-disabled" : ""}`}>
              <input type="checkbox" checked={on} disabled={disabled} onChange={() => toggle(preset.id)} />
              <span className="preset-pick-logo">
                {preset.logo ? <img src={preset.logo} alt="" /> : (preset.name || "?").slice(0, 1).toUpperCase()}
              </span>
              <span className="preset-pick-text">
                <strong>{preset.name || "Unnamed team"}</strong>
                <span className="muted">{preset.tag || "—"}{preset.region ? ` · ${preset.region}` : ""}</span>
              </span>
              {already && <span className="preset-pick-tag">Already in tournament</span>}
            </label>
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
        <button type="button" className="btn small primary" disabled={chosen.length === 0 || full} onClick={importSelected}>
          Import selected ({Math.min(chosen.length, room)})
        </button>
      </div>
    </div>
  );
}
