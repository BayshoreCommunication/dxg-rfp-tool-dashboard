// Settings > General (shape from the backend's modal/settingsModel.ts). By default the stub has
// no saved settings and leaves `/api/settings` unanswered, as before this fixture existed, so the
// dashboard shows its own defaults in every other spec. A spec that needs saved settings seeds
// them with `POST /__e2e/settings { seed: "northwind" }`; a POST without a seed clears them, and
// so does the stub's `/__e2e/reset`. A GET returns the settings and what the dashboard last saved.
// The seeded `linkPrefix` is a value saved before the field left the screen.
// A save that carries a `logoFile` part is kept and served back from `/__e2e/settings/logo/<n>`,
// the way the backend stores the upload and answers with its URL; the GET also lists `uploads`.

const northwind = () => ({
  branding: {
    brandName: "Northwind Events",
    linkPrefix: "northwind-legacy",
    defaultFont: "Inter",
    signatureColor: "#2FC6F5",
    logoFile: null,
  },
  proposals: {
    proposalLanguage: "English",
    defaultCurrency: "$",
    expiryDate: "None",
    priceSeparator: "NONE",
    dateFormat: "MM/DD/YYYY",
    decimalPrecision: "2",
    contacts: {
      email: { enabled: true, value: "planner@example.com" },
      call: { enabled: false, value: "" },
    },
    downloadPreview: "Yes",
    teammateEmail: "",
  },
  signatures: {
    signatureType: "Draw",
    signatureImageUrl: "",
    signatureText: "Avery Planner",
    signatureStyle: "",
  },
});

/** @type {{ settings: ReturnType<typeof northwind> | null, saved: unknown[], uploads: Array<{ filename: string, type: string, size: number }>, logos: Array<{ filename: string, type: string, data: Buffer }> }} */
const state = { settings: null, saved: [], uploads: [], logos: [] };

export const resetSettings = () => {
  state.settings = null;
  state.saved.length = 0;
  state.uploads.length = 0;
  state.logos.length = 0;
};

const json = (response, status, body) => {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
};

const readBytes = async (request) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
};

const readBody = async (request) => (await readBytes(request)).toString("utf8");

// The dashboard sends multipart form data with the document as a JSON `settings` field. The body
// is searched as latin1, where one character is one byte, so the offsets also index the bytes.
const settingsField = (bytes) => {
  const match = /name="settings"\r\n\r\n([\s\S]*?)\r\n--/.exec(bytes.toString("latin1"));
  if (!match) return null;
  try {
    return JSON.parse(Buffer.from(match[1], "latin1").toString("utf8"));
  } catch {
    return null;
  }
};

// The optional `logoFile` part: its filename, type and exact bytes.
const logoPart = (bytes, contentType) => {
  const boundary = /boundary=("?)([^";]+)\1/.exec(contentType || "")?.[2];
  if (!boundary) return null;
  const text = bytes.toString("latin1");
  const head = /name="logoFile"; filename="([^"]*)"\r\nContent-Type: ([^\r]*)\r\n\r\n/.exec(text);
  if (!head) return null;
  const start = head.index + head[0].length;
  const end = text.indexOf(`\r\n--${boundary}`, start);
  if (end < 0) return null;
  return { filename: head[1], type: head[2], data: bytes.subarray(start, end) };
};

export async function handleSettings(request, response, url) {
  const { pathname } = url;
  const method = request.method;

  if (pathname === "/__e2e/settings") {
    if (method === "POST") {
      /** @type {{ seed?: string }} */
      let body = {};
      try {
        body = JSON.parse((await readBody(request)) || "{}");
      } catch {
        body = {};
      }
      resetSettings();
      if (body.seed === "northwind") state.settings = northwind();
    }
    json(response, 200, { settings: state.settings, saved: state.saved, uploads: state.uploads });
    return true;
  }

  const logoMatch = /^\/__e2e\/settings\/logo\/(\d+)$/.exec(pathname);
  if (logoMatch && method === "GET") {
    const logo = state.logos[Number(logoMatch[1])];
    if (!logo) return false;
    response.writeHead(200, { "Content-Type": logo.type, "Cache-Control": "no-store" });
    response.end(logo.data);
    return true;
  }

  // Not seeded: fall through to the stub's 404, which the dashboard treats as "use defaults".
  if (pathname !== "/api/settings" || !state.settings) return false;

  if (method === "GET") {
    json(response, 200, { success: true, message: "Settings fetched successfully", data: state.settings });
    return true;
  }

  if (method === "PUT") {
    const bytes = await readBytes(request);
    const next = settingsField(bytes);
    if (!next) {
      json(response, 400, { success: false, message: "Settings could not be read." });
      return true;
    }
    const logo = logoPart(bytes, request.headers["content-type"]);
    if (logo) {
      state.logos.push(logo);
      state.uploads.push({ filename: logo.filename, type: logo.type, size: logo.data.length });
      next.branding = {
        ...(next.branding || {}),
        logoFile: `http://${request.headers.host}/__e2e/settings/logo/${state.logos.length - 1}`,
      };
    }
    state.saved.push(next);
    state.settings = next;
    json(response, 200, { success: true, message: "Settings updated successfully", data: state.settings });
    return true;
  }

  return false;
}
