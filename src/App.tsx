import { useState, useCallback, useEffect, useRef } from "react";
import TerminalTab from "./TerminalTab";
import CommandBar, { CommandBarHandle } from "./CommandBar";
import ProfilesPanel from "./ProfilesPanel";
import { useProfiles } from "./useProfiles";
import "./App.css";

interface Tab {
  id: number;
  label: string;
}

// Stable counter lives outside the component so re-renders don't bump it.
// Only incremented deliberately — never as a side-effect of rendering.
let _nextId = 1;
const nextId = () => _nextId++;

function TabLabel({
  tab,
  isActive,
  onActivate,
  onClose,
  onRename,
}: {
  tab: Tab;
  isActive: boolean;
  onActivate: () => void;
  onClose: () => void;
  onRename: (label: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(tab.label);
  const inputRef = useRef<HTMLInputElement>(null);

  const startEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraft(tab.label);
    setEditing(true);
    setTimeout(() => inputRef.current?.select(), 0);
  };

  const commit = () => {
    const trimmed = draft.trim();
    onRename(trimmed || tab.label);
    setEditing(false);
  };

  return (
    <div
      className={`tab ${isActive ? "active" : ""}`}
      onClick={onActivate}
      onDoubleClick={startEdit}
    >
      {editing ? (
        <input
          ref={inputRef}
          className="tab-rename-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setEditing(false);
            e.stopPropagation();
          }}
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <span>{tab.label}</span>
      )}
      <button
        className="tab-close"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        ×
      </button>
    </div>
  );
}

export default function App() {
  const [tabs, setTabs] = useState<Tab[]>(() => {
    const id = nextId();
    return [{ id, label: "Terminal 1" }];
  });
  const [activeId, setActiveId] = useState<number>(() => tabs[0]?.id ?? 1);
  const [showProfiles, setShowProfiles] = useState(false);
  const commandBarRef = useRef<CommandBarHandle>(null);
  const { activeProfile } = useProfiles();

  const addTab = useCallback(() => {
    const id = nextId();
    setTabs((prev) => [...prev, { id, label: `Terminal ${id}` }]);
    setActiveId(id);
  }, []);

  const closeTab = useCallback(
    (id: number) => {
      setTabs((prev) => {
        const remaining = prev.filter((t) => t.id !== id);
        if (activeId === id && remaining.length > 0) {
          setActiveId(remaining[remaining.length - 1].id);
        }
        return remaining;
      });
    },
    [activeId]
  );

  const renameTab = useCallback((id: number, label: string) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, label } : t)));
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === "t") {
        e.preventDefault();
        addTab();
      }
      if (e.ctrlKey && e.key === "k") {
        e.preventDefault();
        commandBarRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [addTab]);

  return (
    <div className="app">
      <div className="tab-bar">
        {tabs.map((tab) => (
          <TabLabel
            key={tab.id}
            tab={tab}
            isActive={tab.id === activeId}
            onActivate={() => setActiveId(tab.id)}
            onClose={() => closeTab(tab.id)}
            onRename={(label) => renameTab(tab.id, label)}
          />
        ))}
        <button className="tab-new" onClick={addTab} title="New terminal (Ctrl+T)">
          +
        </button>
        <div className="tab-bar-spacer" />
        <button
          className={`profiles-btn ${activeProfile ? "profiles-btn-active" : ""}`}
          onClick={() => setShowProfiles(true)}
          title="Machine Profiles"
        >
          {activeProfile ? `⚙ ${activeProfile.name}` : "⚙ Profiles"}
        </button>
      </div>

      {showProfiles && <ProfilesPanel onClose={() => setShowProfiles(false)} />}

      <CommandBar ref={commandBarRef} activeSessionId={tabs.length > 0 ? activeId : null} />

      <div className="terminal-area">
        {tabs.length === 0 ? (
          <div className="empty-state">
            <p>No terminals open.</p>
            <button onClick={addTab}>Open Terminal</button>
          </div>
        ) : (
          tabs.map((tab) => (
            <TerminalTab
              key={tab.id}
              sessionId={tab.id}
              label={tab.label}
              active={tab.id === activeId}
              onClose={closeTab}
              envVars={activeProfile?.envVars}
            />
          ))
        )}
      </div>
    </div>
  );
}
