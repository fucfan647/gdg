export interface DatabaseConfig {
  url: string;
  options: { path?: string };
}

export function readDatabaseConfig(environment: NodeJS.ProcessEnv): DatabaseConfig {
  const url = environment.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is required.");
  }

  const socketPath = environment.DATABASE_SOCKET_PATH;
  return {
    url,
    options: socketPath ? { path: socketPath } : {},
  };
}
