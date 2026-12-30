const HELP = "See TEST_DATABASE_URL in .env.example.";

type Env = Record<string, string | undefined>;

/**
 * The address of the test database. It throws instead of falling back to
 * DATABASE_URL, because tests write and delete rows. No message has the
 * address, because it includes the password.
 */
export function getTestDatabaseUrl(env: Env): string {
  const url = env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      `TEST_DATABASE_URL is missing, so the database tests can't run. ${HELP}`,
    );
  }
  const testDatabase = identify(url);
  if (!testDatabase) {
    throw new Error(`TEST_DATABASE_URL is not a valid Postgres URL. ${HELP}`);
  }
  if (env.DATABASE_URL && identify(env.DATABASE_URL) === testDatabase) {
    throw new Error(
      `TEST_DATABASE_URL and DATABASE_URL are the same database. Tests need their own. ${HELP}`,
    );
  }
  return url;
}

/** The same value for the pooled and the direct address of one database. */
function identify(url: string): string | undefined {
  if (!URL.canParse(url)) return undefined;
  const { protocol, hostname, port, pathname } = new URL(url);
  if (!/^postgres(ql)?:$/.test(protocol)) return undefined;
  const host = hostname.toLowerCase().replace(/^([^.]+)-pooler\./, "$1.");
  return `${host}:${port || "5432"}${pathname}`;
}
