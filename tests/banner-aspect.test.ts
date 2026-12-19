import test from "node:test";
import assert from "node:assert/strict";
import {
  BANNER_ASPECT_OPTIONS,
  BANNER_ASPECT_RATIOS,
  DEFAULT_BANNER_ASPECT,
  bannerAspectCss,
  isBannerAspectRatio,
  normalizeBannerAspect,
} from "../lib/studyBanners";

test("BANNER_ASPECT_RATIOS only permits 16:9 and flatter landscape ratios", () => {
  assert.deepEqual(BANNER_ASPECT_RATIOS, ["16:9", "21:9", "3:1", "4:1"]);
  assert.equal(BANNER_ASPECT_OPTIONS.length, BANNER_ASPECT_RATIOS.length);

  for (const ratio of BANNER_ASPECT_RATIOS) {
    const [w, h] = ratio.split(":").map(Number);
    assert.ok(w / h >= 16 / 9, `${ratio} must be at least as wide as 16:9`);
  }

  for (const tallOrSquare of ["1:1", "4:3", "3:4", "9:16"]) {
    assert.equal(isBannerAspectRatio(tallOrSquare), false);
    assert.equal(normalizeBannerAspect(tallOrSquare), DEFAULT_BANNER_ASPECT);
  }
});

test("bannerAspectCss formats valid ratios and normalizes legacy/invalid values", () => {
  assert.equal(bannerAspectCss("16:9"), "16 / 9");
  assert.equal(bannerAspectCss("21:9"), "21 / 9");
  assert.equal(bannerAspectCss("3:1"), "3 / 1");
  assert.equal(bannerAspectCss("4:1"), "4 / 1");
  assert.equal(bannerAspectCss("3:4"), "16 / 9");
  assert.equal(bannerAspectCss("1:1"), "16 / 9");
  assert.equal(bannerAspectCss(null), "16 / 9");
  assert.equal(bannerAspectCss(undefined), "16 / 9");
});
