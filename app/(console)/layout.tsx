import { ConsoleShell } from "@/components/console-shell";
import { requirePageActor } from "@/server/authorization";
import "./console.css";

export default async function ConsoleLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const actor = await requirePageActor();
  return (
    <ConsoleShell actor={actor}>
      <div className="page-content">{children}</div>
    </ConsoleShell>
  );
}
