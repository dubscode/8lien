import 'server-only';

import { Layer, ManagedRuntime } from 'effect';
import { Auth } from '@8lien/auth';
import { Database } from '@8lien/db';

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(Database.layer, Auth.layer)
);
