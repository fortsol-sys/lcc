import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { saveSession } from "./useSessionDb";
import "@xterm/xterm/css/xterm.css";

interface Props {
  sessionId: number;
  label: string;
  active: boolean;
  onClose: (id: number) => void;
  envVars?: Record<string, string>;
}

/** Extract last N lines of plain text from xterm buffer (strips ANSI). */
function getSnapshot(term: Terminal, maxLines = 200): string {
  const buf = term.buffer.active;
  const lines: string[] = [];
  const start = Math.max(0, buf.length - maxLines);
  for (let i = start; i < buf.length; i++) {
    lines.push(buf.getLine(i)?.translateToString(true) ?? "");
  }
  return lines.join("\n");
}

export default function TerminalTab({
  sessionId,
  label,
  active,
  onClose,
  envVars,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const labelRef = useRef(label);
  labelRef.current = label;

  useEffect(() => {
    if (!containerRef.current) return;

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: "monospace",
      theme: {
        background: "#1a1a2e",
        foreground: "#e0e0e0",
        cursor: "#00d4ff",
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(containerRef.current);
    fit.fit();
    termRef.current = term;
    fitRef.current = fit;

    const { rows, cols } = term;

    invoke("create_pty", {
      sessionId,
      rows,
      cols,
      envVars: envVars ?? null,
    }).catch(console.error);

    const unlistenOutput = listen<string>(`pty-output-${sessionId}`, (e) => {
      term.write(e.payload);
    });

    const unlistenClosed = listen(`pty-closed-${sessionId}`, () => {
      // Save snapshot before removing the tab
      const snapshot = getSnapshot(term);
      saveSession(labelRef.current, snapshot).catch(console.error);
      term.write("\r\n\x1b[31m[session closed]\x1b[0m\r\n");
      onClose(sessionId);
    });

    term.onData((data) => {
      invoke("write_pty", { sessionId, data }).catch(console.error);
    });

    const ro = new ResizeObserver(() => {
      fit.fit();
      const { rows, cols } = term;
      invoke("resize_pty", { sessionId, rows, cols }).catch(console.error);
    });
    ro.observe(containerRef.current);

    return () => {
      unlistenOutput.then((f) => f());
      unlistenClosed.then((f) => f());
      ro.disconnect();
      term.dispose();
    };
  }, [sessionId]);

  useEffect(() => {
    if (active) {
      fitRef.current?.fit();
      termRef.current?.focus();
    }
  }, [active]);

  return (
    <div
      ref={containerRef}
      style={{ display: active ? "flex" : "none", flex: 1, overflow: "hidden" }}
    />
  );
}
