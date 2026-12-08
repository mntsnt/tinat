import { ImageResponse } from "next/og";

export const alt = "Tinat health research and data collection platform";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#071c16",
          color: "#ffffff",
          padding: "70px",
          fontFamily: "Arial",
        }}
      >
        <div style={{ display: "flex", fontSize: 42, fontWeight: 700, color: "#86efac" }}>TINAT</div>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 980 }}>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 68, lineHeight: 1.05, fontWeight: 800 }}>
            Health research.
            <br />
            Reliable data.
          </div>
          <div style={{ fontSize: 32, marginTop: 24, color: "#d1fae5" }}>
            Publish studies and collect responses across Ethiopia.
          </div>
        </div>
        <div style={{ fontSize: 24, color: "#a7f3d0" }}>tinat.app.aletcloud.com</div>
      </div>
    ),
    size,
  );
}
