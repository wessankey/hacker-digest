import path from "node:path";

/**
 * Runs a script from the repo root in a new process, so that every module is
 * imported afresh. No DATABASE_*, FIREBASE_* or VISITOR_ID_SECRET
 * variable is set unless passed in `env`, and no .env file can put one back.
 */
export function runInNewProcess(script: string, env: Record<string, string>) {
  const inherited = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !/^(DATABASE_|FIREBASE_|VISITOR_ID_SECRET$)/.test(name),
    ),
  );
  const result = Bun.spawnSync(
    [process.execPath, "--no-env-file", "-e", script],
    {
      cwd: path.join(import.meta.dir, "../.."),
      env: { ...inherited, ...env },
    },
  );

  return {
    exitCode: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  };
}
