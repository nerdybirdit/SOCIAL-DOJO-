import { join } from "node:path";
import { openStore } from "./store.mjs";

export const dataDirectory = process.env.SOCIAL_DOJO_DATA_DIR ||
  join(process.env.LOCALAPPDATA || process.cwd(), "SocialDojo");
export const store = openStore(dataDirectory);
export const user = { id: "local-owner", full_name: "Local workspace", role: "admin" };
const entities = new Proxy({}, {
  get: (_, name) => new Proxy(store.entities[name], {
    get: (entity, method) => async (...args) => entity[method](...args),
  }),
});

const sdk = { entities, auth: { me: async () => user } };
export function createClientFromRequest() {
  return { ...sdk, asServiceRole: sdk };
}
