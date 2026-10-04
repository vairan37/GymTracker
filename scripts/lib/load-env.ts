// Side-effect import: must come first in a script, before anything that
// imports the generated Prisma client, which loads .env on its own when
// imported and would otherwise win over .env.development.local.
import { loadEnv } from "./env";

loadEnv();
