const LOCAL_DATABASE_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
const REQUIRED_DATABASE_NAME = "tinat_test";

type LocalTestSeedEnvironment = {
  APP_ENV?: string;
  RUN_LOCAL_TEST_SEED?: string;
  LOCAL_TEST_DATABASE_URL?: string;
};

export function requireLocalTestDatabaseUrl(
  env: LocalTestSeedEnvironment
): string {
  if (env.APP_ENV !== "local-test") {
    throw new Error('Set APP_ENV="local-test" to run this seed script.');
  }

  if (env.RUN_LOCAL_TEST_SEED !== "YES") {
    throw new Error('Set RUN_LOCAL_TEST_SEED="YES" to confirm local test seeding.');
  }

  const connectionString = env.LOCAL_TEST_DATABASE_URL;
  if (!connectionString) {
    throw new Error("LOCAL_TEST_DATABASE_URL is required.");
  }

  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("LOCAL_TEST_DATABASE_URL must be a valid PostgreSQL URL.");
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (
    (url.protocol !== "postgres:" && url.protocol !== "postgresql:") ||
    !LOCAL_DATABASE_HOSTS.has(hostname)
  ) {
    throw new Error("The seed script only accepts PostgreSQL on localhost.");
  }

  let databaseName: string;
  try {
    databaseName = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  } catch {
    throw new Error("LOCAL_TEST_DATABASE_URL has an invalid database name.");
  }

  if (databaseName !== REQUIRED_DATABASE_NAME) {
    throw new Error('The local test database must be named "tinat_test".');
  }

  return connectionString;
}
