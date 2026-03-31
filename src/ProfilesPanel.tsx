import { useState } from "react";
import { Profile, useProfiles } from "./useProfiles";

function newProfile(): Profile {
  return { id: crypto.randomUUID(), name: "New Profile", envVars: {} };
}

interface EnvEditorProps {
  envVars: Record<string, string>;
  onChange: (vars: Record<string, string>) => void;
}

function EnvEditor({ envVars, onChange }: EnvEditorProps) {
  const entries = Object.entries(envVars);

  const update = (index: number, key: string, value: string) => {
    const next = [...entries];
    next[index] = [key, value];
    onChange(Object.fromEntries(next));
  };

  const remove = (index: number) => {
    const next = entries.filter((_, i) => i !== index);
    onChange(Object.fromEntries(next));
  };

  const add = () => {
    onChange({ ...envVars, "": "" });
  };

  return (
    <div className="env-editor">
      {entries.map(([k, v], i) => (
        <div key={i} className="env-row">
          <input
            className="env-key"
            value={k}
            placeholder="KEY"
            onChange={(e) => update(i, e.target.value, v)}
          />
          <span>=</span>
          <input
            className="env-val"
            value={v}
            placeholder="value"
            type={k.toLowerCase().includes("key") || k.toLowerCase().includes("secret") ? "password" : "text"}
            onChange={(e) => update(i, k, e.target.value)}
          />
          <button className="env-remove" onClick={() => remove(i)}>×</button>
        </div>
      ))}
      <button className="env-add" onClick={add}>+ Add variable</button>
    </div>
  );
}

export default function ProfilesPanel({ onClose }: { onClose: () => void }) {
  const { profiles, activeProfileId, saveProfile, deleteProfile, selectProfile } = useProfiles();
  const [editing, setEditing] = useState<Profile | null>(null);

  const startNew = () => setEditing(newProfile());

  const commitEdit = async () => {
    if (!editing) return;
    await saveProfile(editing);
    setEditing(null);
  };

  return (
    <div className="profiles-overlay">
      <div className="profiles-panel">
        <div className="profiles-header">
          <h2>Machine Profiles</h2>
          <button className="panel-close" onClick={onClose}>×</button>
        </div>

        {editing ? (
          <div className="profile-edit">
            <label>Name</label>
            <input
              className="profile-name-input"
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
            <label>Environment Variables</label>
            <EnvEditor
              envVars={editing.envVars}
              onChange={(vars) => setEditing({ ...editing, envVars: vars })}
            />
            <div className="edit-actions">
              <button className="btn-primary" onClick={commitEdit}>Save</button>
              <button className="btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </div>
        ) : (
          <>
            <div className="profiles-list">
              {profiles.length === 0 && (
                <p className="no-profiles">No profiles yet. Create one to inject API keys into new sessions.</p>
              )}
              {profiles.map((p) => (
                <div
                  key={p.id}
                  className={`profile-item ${p.id === activeProfileId ? "selected" : ""}`}
                >
                  <span
                    className="profile-item-name"
                    onClick={() => selectProfile(p.id === activeProfileId ? null : p.id)}
                  >
                    {p.id === activeProfileId ? "✓ " : ""}{p.name}
                  </span>
                  <span className="profile-item-vars">
                    {Object.keys(p.envVars).length} var{Object.keys(p.envVars).length !== 1 ? "s" : ""}
                  </span>
                  <button className="btn-icon" onClick={() => setEditing({ ...p })}>Edit</button>
                  <button className="btn-icon btn-danger" onClick={() => deleteProfile(p.id)}>Del</button>
                </div>
              ))}
            </div>
            <button className="btn-primary" onClick={startNew}>+ New Profile</button>
          </>
        )}
      </div>
    </div>
  );
}
