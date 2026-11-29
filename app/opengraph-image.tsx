import { ImageResponse } from 'next/og';

export const alt = 'Zachelor Luis. Zach\'s bachelor weekend, Dec 18-19.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// ImageResponse cannot read CSS variables. Hex values mirror the tokens in app/globals.css.
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 24,
          padding: 96,
          background: 'linear-gradient(180deg, #2f2a7a, #241f62)', // --color-hero to --color-hero-deep
          color: '#ffffff', // --color-hero-text
        }}
      >
        <div style={{ fontSize: 32, letterSpacing: 6, textTransform: 'uppercase', color: '#ffd84d' /* --color-highlight */ }}>
          Zach&apos;s bachelor weekend
        </div>
        <div style={{ fontSize: 104, fontWeight: 700, lineHeight: 1, textTransform: 'uppercase' }}>Zachelor Luis</div>
        <div style={{ fontSize: 40, color: '#e2ddff' /* --color-hero-muted */ }}>Dec 18-19 · Portland and Hillsboro</div>
      </div>
    ),
    size,
  );
}
