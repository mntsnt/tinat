import assert from "node:assert/strict";
import test from "node:test";
import { isTempTunnelOrLocalUrl, resolvePublicBaseUrl } from "../lib/siteUrl";
import { getBaseUrl } from "../lib/getRedirectUri";

test("resolvePublicBaseUrl blocks ngrok, tunnels, and localhost in production", () => {
  const env = process.env as Record<string, string | undefined>;
  const prevNodeEnv = env.NODE_ENV;
  try {
    env.NODE_ENV = "production";
    assert.equal(isTempTunnelOrLocalUrl("https://abc.ngrok-free.dev"), true);
    assert.equal(isTempTunnelOrLocalUrl("https://tinat.et"), false);

    assert.equal(
      resolvePublicBaseUrl("https://inconsiderately-unsarcastical-valentino.ngrok-free.dev/"),
      "https://tinat.et"
    );
    assert.equal(resolvePublicBaseUrl("https://demo.trycloudflare.com"), "https://tinat.et");
    assert.equal(resolvePublicBaseUrl("http://localhost:3000"), "https://tinat.et");
    assert.equal(resolvePublicBaseUrl("https://tinat.et/"), "https://tinat.et");

    env.NODE_ENV = "development";
    assert.equal(resolvePublicBaseUrl("http://localhost:3000/"), "http://localhost:3000");
  } finally {
    env.NODE_ENV = prevNodeEnv;
  }
});

test("getBaseUrl ignores ngrok headers and env vars in production", () => {
  const env = process.env as Record<string, string | undefined>;
  const prevNodeEnv = env.NODE_ENV;
  const prevAppUrl = env.APP_URL;
  const prevPublicUrl = env.NEXT_PUBLIC_APP_URL;
  try {
    env.NODE_ENV = "production";
    env.APP_URL = "https://inconsiderately-unsarcastical-valentino.ngrok-free.dev";
    env.NEXT_PUBLIC_APP_URL = "https://inconsiderately-unsarcastical-valentino.ngrok-free.dev";

    const fakeReq = new Request("https://inconsiderately-unsarcastical-valentino.ngrok-free.dev/api/test", {
      headers: {
        "x-forwarded-host": "inconsiderately-unsarcastical-valentino.ngrok-free.dev",
        "x-forwarded-proto": "https",
      },
    });
    assert.equal(getBaseUrl(fakeReq), "https://tinat.et");
    assert.equal(getBaseUrl(), "https://tinat.et");

    const realReq = new Request("https://tinat.et/api/test", {
      headers: {
        "x-forwarded-host": "tinat.et",
        "x-forwarded-proto": "https",
      },
    });
    assert.equal(getBaseUrl(realReq), "https://tinat.et");
  } finally {
    env.NODE_ENV = prevNodeEnv;
    if (prevAppUrl === undefined) delete env.APP_URL;
    else env.APP_URL = prevAppUrl;
    if (prevPublicUrl === undefined) delete env.NEXT_PUBLIC_APP_URL;
    else env.NEXT_PUBLIC_APP_URL = prevPublicUrl;
  }
});
