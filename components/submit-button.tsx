"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({ children, pending = "Saving…", className = "button primary small", name, value }: {
  children: React.ReactNode; pending?: string; className?: string; name?: string; value?: string;
}) {
  const status = useFormStatus();
  return <button type="submit" className={className} disabled={status.pending} aria-busy={status.pending} name={name} value={value}>
    {status.pending ? pending : children}
  </button>;
}
