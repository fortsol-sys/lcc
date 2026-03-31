import { useState, useRef, forwardRef, useImperativeHandle } from "react";
import { invoke } from "@tauri-apps/api/core";

interface Props {
  activeSessionId: number | null;
}

export interface CommandBarHandle {
  focus: () => void;
}

const CommandBar = forwardRef<CommandBarHandle, Props>(
  ({ activeSessionId }, ref) => {
    const [value, setValue] = useState("");
    const inputRef = useRef<HTMLInputElement>(null);

    useImperativeHandle(ref, () => ({
      focus: () => inputRef.current?.focus(),
    }));

    const send = async (raw: string) => {
      if (activeSessionId === null) return;
      const text = raw.trim();
      if (!text) return;

      if (text === "/error") {
        const prompt =
          "The previous command produced an error. Diagnose the issue and suggest a fix.\n";
        await invoke("write_pty", { sessionId: activeSessionId, data: prompt });
      } else if (text === "/alt-method") {
        await invoke("write_pty", {
          sessionId: activeSessionId,
          data: "/branch\n",
        });
      } else {
        await invoke("write_pty", {
          sessionId: activeSessionId,
          data: text + "\n",
        });
      }

      setValue("");
      inputRef.current?.focus();
    };

    return (
      <div className="command-bar">
        <span className="command-bar-prompt">›</span>
        <input
          ref={inputRef}
          className="command-bar-input"
          value={value}
          placeholder="Ctrl+K — type a command or /error  /alt-method …"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              send(value);
            }
            if (e.key === "Escape") inputRef.current?.blur();
          }}
        />
        <button
          className="command-bar-send"
          onClick={() => send(value)}
          disabled={!value.trim() || activeSessionId === null}
        >
          Send
        </button>
      </div>
    );
  }
);

export default CommandBar;
