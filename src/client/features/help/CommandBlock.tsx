import { CopyButton } from "@/client/components/optic";

/** A terminal command with a copy button on its centre line. */
export function CommandBlock({ command }: { command: string }) {
  return (
    <div className="o-ws-cmd">
      <pre>
        <code>{command}</code>
      </pre>
      <CopyButton
        value={command}
        successMessage="Command copied"
        label="Copy command"
        variant="quiet"
        iconOnly
      />
    </div>
  );
}
