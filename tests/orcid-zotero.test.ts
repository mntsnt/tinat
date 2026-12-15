import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  createIntegrationOAuthState,
  decryptIntegrationSecret,
  encryptIntegrationSecret,
  isValidIntegrationCallbackUri,
  validateIntegrationOAuthState,
} from "../lib/integrationSecurity";
import { normalizeOrcidId } from "../lib/orcid";
import { isPrismaSchemaError } from "../lib/prismaErrors";
import {
  createZoteroOAuth1AuthorizationHeader,
  createZoteroOAuth1Parameters,
  normalizeZoteroItem,
} from "../lib/zotero";

const stateSecret = "orcid-zotero-state-test-secret";
const encryptionKey = Buffer.alloc(32, 19);

describe("ORCID and Zotero integration helpers", () => {
  test("OAuth state is provider-, user-, nonce-, and expiry-bound", () => {
    const now = 1_800_000_000_000;
    const { state, nonce } = createIntegrationOAuthState(
      "orcid",
      "researcher-1",
      stateSecret,
      now
    );

    assert.equal(
      validateIntegrationOAuthState(
        state,
        nonce,
        "orcid",
        "researcher-1",
        stateSecret,
        now + 1
      ),
      true
    );
    assert.equal(
      validateIntegrationOAuthState(
        state,
        nonce,
        "zotero",
        "researcher-1",
        stateSecret,
        now + 1
      ),
      false
    );
    assert.equal(
      validateIntegrationOAuthState(
        state,
        "wrong-nonce",
        "orcid",
        "researcher-1",
        stateSecret,
        now + 1
      ),
      false
    );
    assert.equal(
      validateIntegrationOAuthState(
        state,
        nonce,
        "orcid",
        "researcher-1",
        stateSecret,
        now + 10 * 60 * 1000
      ),
      false
    );
  });

  test("ORCID identifiers are validated including their checksum", () => {
    assert.equal(normalizeOrcidId("0000-0002-1825-0097"), "0000-0002-1825-0097");
    assert.equal(
      normalizeOrcidId("https://orcid.org/0000-0002-1825-0097"),
      "0000-0002-1825-0097"
    );
    assert.equal(normalizeOrcidId("0000-0002-1825-0098"), null);
    assert.equal(normalizeOrcidId("not-an-orcid"), null);
  });

  test("integration secrets use authenticated encryption", () => {
    const encrypted = encryptIntegrationSecret("zotero-api-key", encryptionKey);
    assert.notEqual(encrypted, "zotero-api-key");
    assert.equal(
      decryptIntegrationSecret(encrypted, encryptionKey),
      "zotero-api-key"
    );
    assert.throws(() =>
      decryptIntegrationSecret(encrypted, Buffer.alloc(32, 20))
    );
  });

  test("production integration callbacks use the canonical Tinat origin", () => {
    assert.equal(
      isValidIntegrationCallbackUri(
        "https://tinat.et/api/integrations/orcid/callback",
        "/api/integrations/orcid/callback",
        "production"
      ),
      true
    );
    assert.equal(
      isValidIntegrationCallbackUri(
        "https://tinat-79499dd66b-df84g/api/integrations/orcid/callback",
        "/api/integrations/orcid/callback",
        "production"
      ),
      false
    );
  });

  test("database schema errors can be distinguished from other Prisma errors", () => {
    assert.equal(isPrismaSchemaError({ code: "P2021" }), true);
    assert.equal(isPrismaSchemaError({ code: "P2022" }), true);
    assert.equal(isPrismaSchemaError({ code: "P2002" }), false);
    assert.equal(isPrismaSchemaError(new Error("not a Prisma error")), false);
  });

  test("Zotero OAuth 1 signatures are deterministic and bind callback parameters", () => {
    const options = {
      url: "https://www.zotero.org/oauth/request",
      method: "POST",
      consumerKey: "client-key",
      consumerSecret: "client-secret",
      nonce: "fixed-nonce",
      timestamp: "1800000000",
      oauthParameters: {
        oauth_callback: "https://tinat.et/api/integrations/zotero/callback",
      },
    };
    const first = createZoteroOAuth1AuthorizationHeader(options);
    const second = createZoteroOAuth1AuthorizationHeader(options);
    const differentCallback = createZoteroOAuth1AuthorizationHeader({
      ...options,
      oauthParameters: { oauth_callback: "https://other.example/callback" },
    });
    const formParameters = createZoteroOAuth1Parameters(options);

    assert.equal(first, second);
    assert.notEqual(first, differentCallback);
    assert.equal(
      formParameters.oauth_callback,
      "https://tinat.et/api/integrations/zotero/callback"
    );
    assert.ok(formParameters.oauth_signature);
    const signature = first.match(/oauth_signature="([^"]+)"/)?.[1];
    assert.ok(signature);
    assert.match(decodeURIComponent(signature), /^[A-Za-z0-9+/]+=*$/);
    assert.match(first, /oauth_callback="https%3A%2F%2Ftinat\.et/);
  });

  test("Zotero citation normalization excludes notes and unsafe link schemes", () => {
    const item = normalizeZoteroItem({
      key: "AB12CD34",
      data: {
        itemType: "journalArticle",
        title: "A useful paper",
        creators: [
          { creatorType: "author", firstName: "Ada", lastName: "Lovelace" },
          { creatorType: "author", name: "Research Consortium" },
        ],
        date: "2025",
        publicationTitle: "Research Journal",
        DOI: "10.1234/example",
        url: "https://example.org/paper",
        abstractNote: "This field is intentionally not returned.",
      },
    });

    assert.deepEqual(item, {
      key: "AB12CD34",
      itemType: "journalArticle",
      title: "A useful paper",
      creators: ["Ada Lovelace", "Research Consortium"],
      date: "2025",
      publicationTitle: "Research Journal",
      doi: "10.1234/example",
      url: "https://example.org/paper",
    });
    assert.equal(
      normalizeZoteroItem({
        key: "AB12CD34",
        data: { itemType: "note", title: "Private notes" },
      }),
      null
    );
    assert.equal(
      normalizeZoteroItem({
        key: "AB12CD34",
        data: {
          itemType: "book",
          title: "Book",
          url: "javascript:alert(1)",
        },
      })?.url,
      null
    );
  });
});
