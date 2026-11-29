import { uploadFile } from './uploadFile.js';

async function request(path, init) {
  const response = await fetch(path, {
    ...init,
    headers: { "X-Social-Dojo": "local", ...init?.headers },
  });
  const data = await response.json();
  if (!response.ok) {
    throw Object.assign(new Error(data.error || "Local request failed."), {
      status: response.status,
      response: { status: response.status, data },
    });
  }
  return data;
}

function post(path, data) {
  return request(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
}

export const base44 = {
  auth: { me: () => request("/api/session"), logout: () => window.location.assign("/"), redirectToLogin: () => window.location.assign("/") },
  app: { getPublicSettings: async () => ({ id: "social-dojo-local", public_settings: {} }) },
  entities: new Proxy({}, {
    get: (_, name) => new Proxy({}, {
      get: (_, method) => (...args) => post(`/api/entity/${name}/${method}`, args),
    }),
  }),
  functions: { invoke: async (name, payload) => ({ data: await post(`/api/function/${name}`, payload) }) },
  integrations: { Core: { UploadPublicFile: ({ file }) => uploadFile(file) } },
};
