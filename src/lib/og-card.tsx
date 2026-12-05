/* eslint-disable @next/next/no-img-element */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const OG_IMAGE_SIZE = {
  width: 1200,
  height: 630,
};

const PANEL_SLOTS = [
  {
    file: 'seat-1.jpg',
    name: 'Shri R.K. Deshmukh',
    role: 'Chairman',
    accent: '#4F46E5',
    bg: '#EEF2FF',
    border: '#C7D2FE',
  },
  {
    file: 'seat-2.jpg',
    name: 'Shri S. Narayanan',
    role: 'RBI Nominee',
    accent: '#0D9488',
    bg: '#ECFDF5',
    border: '#A7F3D0',
  },
  {
    file: 'seat-3.jpg',
    name: 'Dr. Kavita Verma',
    role: 'Economist',
    accent: '#E11D48',
    bg: '#FFF1F2',
    border: '#FECDD3',
  },
  {
    file: 'seat-4.jpg',
    name: 'Shri Rajeshwar Rao',
    role: 'CGM HR',
    accent: '#D97706',
    bg: '#FEFCE8',
    border: '#FDE68A',
  },
] as const;

let cachedAvatarsPromise: Promise<string[]> | null = null;

function loadPanelAvatars(): Promise<string[]> {
  if (!cachedAvatarsPromise) {
    cachedAvatarsPromise = Promise.all(
      PANEL_SLOTS.map(async (slot) => {
        const bytes = await readFile(join(process.cwd(), 'public', 'panelists', slot.file));
        return `data:image/jpeg;base64,${bytes.toString('base64')}`;
      })
    );
  }
  return cachedAvatarsPromise;
}

interface RenderOgCardOptions {
  eyebrow?: string;
  title: string;
  subtitle: string;
  footerNote?: string;
}

export async function renderOgCard({
  eyebrow = 'IBPS PO & SBI PO',
  title,
  subtitle,
  footerNote = 'meritboard.in · Independent AI Interview Practice',
}: RenderOgCardOptions): Promise<ImageResponse> {
  const avatars = await loadPanelAvatars();

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: '#FFFFFF',
          color: '#18181B',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '48px 56px 40px',
          fontFamily: 'sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ display: 'flex', gap: 5 }}>
                <div style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: '#4F46E5' }} />
                <div style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: '#0D9488' }} />
              </div>
              <div style={{ display: 'flex', gap: 5 }}>
                <div style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: '#E11D48' }} />
                <div style={{ width: 12, height: 12, borderRadius: 99, backgroundColor: '#D97706' }} />
              </div>
            </div>
            <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em', color: '#18181B' }}>
              Merit
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '8px 18px',
              borderRadius: 999,
              backgroundColor: '#EEF2FF',
              border: '1px solid #C7D2FE',
              color: '#4F46E5',
              fontSize: 18,
              fontWeight: 700,
            }}
          >
            {eyebrow}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 980 }}>
            <div
              style={{
                fontSize: 50,
                fontWeight: 800,
                lineHeight: 1.12,
                letterSpacing: '-0.03em',
                color: '#18181B',
              }}
            >
              {title}
            </div>
            <div
              style={{
                fontSize: 23,
                lineHeight: 1.4,
                color: '#52525B',
              }}
            >
              {subtitle}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 16, width: '100%' }}>
            {PANEL_SLOTS.map((slot, idx) => (
              <div
                key={slot.role}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  flex: 1,
                  padding: '12px 14px',
                  borderRadius: 18,
                  backgroundColor: slot.bg,
                  border: `1.5px solid ${slot.border}`,
                }}
              >
                <img
                  src={avatars[idx]}
                  alt={slot.name}
                  width={56}
                  height={56}
                  style={{
                    borderRadius: 12,
                    objectFit: 'cover',
                    border: `1.5px solid ${slot.border}`,
                  }}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <div style={{ fontSize: 16, fontWeight: 700, color: '#18181B' }}>
                    {slot.role}
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: slot.accent }}>
                    {`Seat ${idx + 1}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid #E4E4E7',
            paddingTop: 18,
            fontSize: 17,
            color: '#71717A',
          }}
        >
          <div>{footerNote}</div>
          <div style={{ fontWeight: 700, color: '#18181B' }}>
            English · Hinglish · Hindi
          </div>
        </div>
      </div>
    ),
    {
      ...OG_IMAGE_SIZE,
    }
  );
}

export function renderDefaultOgCard(): Promise<ImageResponse> {
  return renderOgCard({
    eyebrow: 'IBPS PO & SBI PO',
    title: '4-Member AI Practice Interview Board',
    subtitle:
      'Live voice interviews with DAF cross-questioning, RBI policy drills, and a 100-mark scorecard.',
  });
}
