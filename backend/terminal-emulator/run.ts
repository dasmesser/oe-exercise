import { main } from "./emulator.ts";

type NodeProcess = {
  argv: string[];
  exit: (code: number) => never;
  stderr: { write: (message: string) => void };
};

const nodeProcess = (globalThis as { process?: NodeProcess }).process;
if (!nodeProcess) {
  throw new Error("the terminal emulator must be run with Node");
}

main(nodeProcess.argv.slice(2)).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  nodeProcess.stderr.write(`${message}\n`);
  nodeProcess.exit(1);
});
