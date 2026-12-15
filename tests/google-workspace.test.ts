import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  createGoogleApiClient,
  createGoogleOAuthState,
  decryptGoogleToken,
  encryptGoogleToken,
  ensureProjectDriveFolder,
  GOOGLE_DRIVE_FILE_SCOPE,
  GOOGLE_TOKEN_ENDPOINT,
  prepareGoogleSpreadsheet,
  validateGoogleOAuthState,
  writeGoogleSheetRows,
} from "../lib/googleWorkspace";

const stateSecret = "google-workspace-state-test-secret";
const encryptionKey = Buffer.alloc(32, 7);

describe("Google Workspace OAuth and export helpers", () => {
  test("signed OAuth state is bound to the active user and CSRF cookie", () => {
    const now = 1_800_000_000_000;
    const { state, nonce } = createGoogleOAuthState(
      "researcher-1",
      "project-1",
      stateSecret,
      now
    );

    assert.deepEqual(
      validateGoogleOAuthState(state, nonce, "researcher-1", stateSecret, now + 1),
      {
        userId: "researcher-1",
        projectId: "project-1",
        nonce,
        expiresAt: now + 10 * 60 * 1000,
      }
    );
    assert.equal(
      validateGoogleOAuthState(state, nonce, "researcher-2", stateSecret, now + 1),
      null
    );
    assert.equal(
      validateGoogleOAuthState(state, "different-nonce", "researcher-1", stateSecret, now + 1),
      null
    );
    assert.equal(
      validateGoogleOAuthState(`${state}tampered`, nonce, "researcher-1", stateSecret, now + 1),
      null
    );
    assert.equal(
      validateGoogleOAuthState(state, nonce, "researcher-1", stateSecret, now + 10 * 60 * 1000),
      null
    );
  });

  test("Google tokens are encrypted and can be decrypted with the configured key", () => {
    const encrypted = encryptGoogleToken("refresh-token-value", encryptionKey);
    assert.notEqual(encrypted, "refresh-token-value");
    assert.equal(decryptGoogleToken(encrypted, encryptionKey), "refresh-token-value");
    assert.throws(() => decryptGoogleToken(encrypted, Buffer.alloc(32, 8)));
  });

  test("expired access tokens refresh before a Google API request", async () => {
    const originalClientId = process.env.GOOGLE_CLIENT_ID;
    const originalClientSecret = process.env.GOOGLE_CLIENT_SECRET;
    process.env.GOOGLE_CLIENT_ID = "test-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";

    const now = 1_800_000_000_000;
    type TestStoredTokens = {
      encryptedRefreshToken: string;
      encryptedAccessToken: string;
      expiryDate: Date;
      scopes: string[];
    };
    let storedTokens: TestStoredTokens | null = {
      encryptedRefreshToken: encryptGoogleToken("refresh-token", encryptionKey),
      encryptedAccessToken: encryptGoogleToken("expired-access-token", encryptionKey),
      expiryDate: new Date(now + 1_000),
      scopes: [GOOGLE_DRIVE_FILE_SCOPE],
    };
    const store = {
      async get() {
        return storedTokens;
      },
      async save(_userId: string, tokens: TestStoredTokens) {
        storedTokens = tokens;
      },
      async delete() {
        storedTokens = null;
      },
    };
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const client = createGoogleApiClient("researcher-1", {
      store,
      encryptionKey,
      now: () => now,
      sleep: async () => {},
      fetcher: async (input, init) => {
        const url = String(input);
        requests.push({ url, init });
        if (url === GOOGLE_TOKEN_ENDPOINT) {
          return new Response(
            JSON.stringify({ access_token: "fresh-access-token", expires_in: 3600 }),
            { status: 200 }
          );
        }
        return new Response("{}", { status: 200 });
      },
    });

    try {
      const response = await client.request("https://www.googleapis.com/drive/v3/files");
      assert.equal(response.status, 200);
      assert.equal(requests.length, 2);
      assert.equal(requests[0].url, GOOGLE_TOKEN_ENDPOINT);
      assert.equal(
        new Headers(requests[1].init?.headers).get("Authorization"),
        "Bearer fresh-access-token"
      );
      const savedTokens = storedTokens;
      assert.ok(savedTokens);
      assert.equal(
        decryptGoogleToken(savedTokens.encryptedAccessToken, encryptionKey),
        "fresh-access-token"
      );
    } finally {
      if (originalClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
      else process.env.GOOGLE_CLIENT_ID = originalClientId;
      if (originalClientSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
      else process.env.GOOGLE_CLIENT_SECRET = originalClientSecret;
    }
  });

  test("invalid_grant deletes the saved connection and requires reconnecting", async () => {
    const originalClientId = process.env.GOOGLE_CLIENT_ID;
    const originalClientSecret = process.env.GOOGLE_CLIENT_SECRET;
    process.env.GOOGLE_CLIENT_ID = "test-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";

    let deleted = false;
    const store = {
      async get() {
        return {
          encryptedRefreshToken: encryptGoogleToken("revoked-token", encryptionKey),
          encryptedAccessToken: encryptGoogleToken("expired-token", encryptionKey),
          expiryDate: new Date(0),
          scopes: [GOOGLE_DRIVE_FILE_SCOPE],
        };
      },
      async save() {},
      async delete() {
        deleted = true;
      },
    };
    const client = createGoogleApiClient("researcher-1", {
      store,
      encryptionKey,
      now: () => 1_800_000_000_000,
      sleep: async () => {},
      fetcher: async () =>
        new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }),
    });

    try {
      await assert.rejects(client.request("https://www.googleapis.com/drive/v3/files"), {
        code: "GOOGLE_RECONNECT_REQUIRED",
      });
      assert.equal(deleted, true);
    } finally {
      if (originalClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
      else process.env.GOOGLE_CLIENT_ID = originalClientId;
      if (originalClientSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
      else process.env.GOOGLE_CLIENT_SECRET = originalClientSecret;
    }
  });

  test("transient API failures retry with capped exponential delays", async () => {
    const delays: number[] = [];
    let attempts = 0;
    const now = 1_800_000_000_000;
    const store = {
      async get() {
        return {
          encryptedRefreshToken: encryptGoogleToken("refresh-token", encryptionKey),
          encryptedAccessToken: encryptGoogleToken("access-token", encryptionKey),
          expiryDate: new Date(now + 3600_000),
          scopes: [GOOGLE_DRIVE_FILE_SCOPE],
        };
      },
      async save() {},
      async delete() {},
    };
    const client = createGoogleApiClient("researcher-1", {
      store,
      encryptionKey,
      now: () => now,
      sleep: async (milliseconds) => {
        delays.push(milliseconds);
      },
      fetcher: async () => {
        attempts += 1;
        return attempts < 3
          ? new Response("temporary", { status: attempts === 1 ? 429 : 503 })
          : new Response("{}", { status: 200 });
      },
    });

    const response = await client.request("https://www.googleapis.com/drive/v3/files");
    assert.equal(response.status, 200);
    assert.equal(attempts, 3);
    assert.deepEqual(delays, [250, 500]);
  });

  test("an existing Drive folder is reused without creating another", async () => {
    let createCount = 0;
    let saveCount = 0;
    const folderId = await ensureProjectDriveFolder(
      "existing-folder",
      async () => {
        createCount += 1;
        return "new-folder";
      },
      async () => {
        saveCount += 1;
      }
    );

    assert.equal(folderId, "existing-folder");
    assert.equal(createCount, 0);
    assert.equal(saveCount, 0);
  });

  test("new Drive folders are persisted for later exports", async () => {
    let savedFolderId: string | null = null;
    const folderId = await ensureProjectDriveFolder(
      null,
      async () => "created-folder",
      async (id) => {
        savedFolderId = id;
      }
    );
    assert.equal(folderId, "created-folder");
    assert.equal(savedFolderId, "created-folder");
  });

  test("new spreadsheets are resized to fit the exported dataset", async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    await prepareGoogleSpreadsheet(
      {
        async request(input, init) {
          requests.push({ url: String(input), init });
          return requests.length === 1
            ? new Response(
                JSON.stringify({
                  sheets: [
                    {
                      properties: {
                        sheetId: 0,
                        gridProperties: { rowCount: 1000, columnCount: 26 },
                      },
                    },
                  ],
                }),
                { status: 200 }
              )
            : new Response("{}", { status: 200 });
        },
      },
      "spreadsheet-1",
      1200,
      30
    );

    const update = JSON.parse(String(requests[1].init?.body));
    const properties = update.requests[0].updateSheetProperties.properties;
    assert.equal(properties.title, "Tinat Dataset");
    assert.deepEqual(properties.gridProperties, {
      rowCount: 1200,
      columnCount: 30,
    });
  });

  test("sheet exports use RAW values so cell text is never interpreted as a formula", async () => {
    let capturedUrl = "";
    let capturedBody = "";
    await writeGoogleSheetRows(
      {
        async request(input, init) {
          capturedUrl = String(input);
          capturedBody = String(init?.body);
          return new Response("{}", { status: 200 });
        },
      },
      "spreadsheet-1",
      [["header"], ["=HYPERLINK(\"https://example.org\")"]]
    );

    assert.equal(new URL(capturedUrl).searchParams.get("valueInputOption"), "RAW");
    assert.equal(
      JSON.parse(capturedBody).values[1][0],
      '=HYPERLINK("https://example.org")'
    );
  });
});
