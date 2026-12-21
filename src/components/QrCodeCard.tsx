import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Check, Copy, Download, Maximize2, Printer, QrCode, X } from 'lucide-react';
import type { InstitutionProfile } from '../types';

interface QrCodeCardProps {
  institution: InstitutionProfile;
}

const LOGO_PATH = '/assets/aistudio/Logo_Pacigtan_26f6ba19.jpg';
const PUBLIC_GUESTBOOK_URL = 'https://bukutamudigital.pasa.workers.dev/';

function getGuestbookUrl(): string {
  return PUBLIC_GUESTBOOK_URL;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/);
  let line = '';
  let currentY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

export const QrCodeCard: React.FC<QrCodeCardProps> = ({ institution }) => {
  const [targetUrl] = useState<string>(() => getGuestbookUrl());
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!targetUrl) return;
    let active = true;
    QRCode.toDataURL(targetUrl, {
      width: 600,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#14201B',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [targetUrl]);

  useEffect(() => {
    document.body.classList.toggle('qr-printing', modalOpen);
    return () => {
      document.body.classList.remove('qr-printing');
    };
  }, [modalOpen]);

  const handleCopyUrl = async () => {
    if (!targetUrl) return;
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted frames
    }
  };

  const handleDownloadPoster = async () => {
    if (!qrDataUrl || downloading) return;
    setDownloading(true);
    try {
      const width = 900;
      const height = 1180;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Background
      ctx.fillStyle = '#F5F8F6';
      ctx.fillRect(0, 0, width, height);

      // Card surface
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, 48, 48, width - 96, height - 96, 36);
      ctx.fill();
      ctx.strokeStyle = '#D4E1D9';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Top accent bar
      ctx.save();
      drawRoundedRect(ctx, 48, 48, width - 96, 20, 10);
      ctx.clip();
      const grad = ctx.createLinearGradient(48, 0, width - 48, 0);
      grad.addColorStop(0, '#0D5C43');
      grad.addColorStop(0.75, '#1B7A5A');
      grad.addColorStop(1, '#C59B27');
      ctx.fillStyle = grad;
      ctx.fillRect(48, 48, width - 96, 20);
      ctx.restore();

      // Logo
      const logoImg = await loadImage(LOGO_PATH);
      if (logoImg) {
        ctx.drawImage(logoImg, width / 2 - 52, 98, 104, 104);
      }

      // Header text
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0D5C43';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(institution.subjudul.toUpperCase(), width / 2, 246);

      ctx.fillStyle = '#14201B';
      ctx.font = '700 38px Georgia, serif';
      ctx.fillText(institution.namaInstansi, width / 2, 298);

      ctx.fillStyle = '#4A5B53';
      ctx.font = '500 24px system-ui, -apple-system, sans-serif';
      ctx.fillText('Pindai Kode QR untuk Mengisi Buku Tamu Digital', width / 2, 344);

      // QR frame
      const qrBoxSize = 510;
      const qrBoxX = (width - qrBoxSize) / 2;
      const qrBoxY = 392;
      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 28);
      ctx.fill();
      ctx.strokeStyle = '#DCE5DF';
      ctx.lineWidth = 3;
      ctx.stroke();

      const qrImg = await loadImage(qrDataUrl);
      if (qrImg) {
        ctx.drawImage(qrImg, qrBoxX + 25, qrBoxY + 25, qrBoxSize - 50, qrBoxSize - 50);
      }

      // Instructions & URL
      ctx.fillStyle = '#14201B';
      ctx.font = '600 24px system-ui, -apple-system, sans-serif';
      ctx.fillText('Tanpa Login · Buka Kamera HP & Arahkan ke Kode QR', width / 2, 956);

      ctx.fillStyle = '#0D5C43';
      ctx.font = '500 20px monospace';
      wrapText(ctx, targetUrl, width / 2, 1002, width - 170, 28);

      ctx.fillStyle = '#61736B';
      ctx.font = '400 18px system-ui, -apple-system, sans-serif';
      wrapText(ctx, institution.alamat, width / 2, 1068, width - 180, 24);

      const link = document.createElement('a');
      link.download = 'qr-buku-tamu-puskesmas-kebonagung.png';
      link.href = canvas.toDataURL('image/png');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <section
        id="kode-qr"
        className="bg-white border border-[#D4E1D9] rounded-2xl p-6 no-print"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EBF0EC]">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#0D5C43] shrink-0" />
            <h3 className="text-sm font-semibold text-[#14201B]">
              Kode QR Buku Tamu
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            aria-label="Perbesar kode QR"
            className="p-1.5 text-[#4A5B53] hover:text-[#0D5C43] hover:bg-[#EEF3F0] rounded-lg transition-colors"
            title="Perbesar & Cetak Kartu QR"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center text-center">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="p-3 bg-white border border-[#DCE5DF] rounded-xl hover:border-[#0D5C43]/50 transition-colors cursor-pointer"
            title="Klik untuk memperbesar kode QR"
          >
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Kode QR Buku Tamu ${institution.namaInstansi}`}
                className="w-40 h-40 block"
              />
            ) : (
              <div className="w-40 h-40 bg-[#F1F5F2] rounded-lg animate-pulse" />
            )}
          </button>

          <p className="mt-3 text-xs text-[#4A5B53] leading-relaxed">
            Pindai dengan kamera HP untuk langsung membuka formulir buku tamu ini.
          </p>

          <div className="mt-4 w-full grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadPoster}
              disabled={!qrDataUrl || downloading}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{downloading ? 'Menyiapkan...' : 'Unduh QR'}</span>
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              disabled={!qrDataUrl}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#14201B] bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg hover:bg-[#EEF3F0] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Cetak</span>
            </button>
          </div>
        </div>
      </section>

      {modalOpen &&
        qrDataUrl &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-modal-title"
            className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:static print:bg-white print:p-0"
            onClick={() => setModalOpen(false)}
          >
            <div
              className="bg-white border border-[#D4E1D9] rounded-2xl max-w-md w-full overflow-hidden shadow-2xl print:shadow-none print:border-0 print:max-w-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="h-1.5 bg-gradient-to-r from-[#0D5C43] via-[#1B7A5A] to-[#C59B27]" />

              <div className="p-6 sm:p-7">
                <div className="flex items-start justify-between gap-3 no-print">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={LOGO_PATH}
                      alt="Logo Kabupaten Pacitan"
                      className="w-10 h-10 object-contain shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#0D5C43]">
                        {institution.subjudul}
                      </p>
                      <h2
                        id="qr-modal-title"
                        className="text-base font-semibold text-[#14201B] truncate"
                      >
                        {institution.namaInstansi}
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    aria-label="Tutup tampilan QR"
                    className="p-1.5 text-[#61736B] hover:text-[#14201B] rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Print-only clean header */}
                <div className="hidden print-only text-center mb-4">
                  <img
                    src={LOGO_PATH}
                    alt="Logo Kabupaten Pacitan"
                    className="w-16 h-16 object-contain mx-auto mb-2"
                  />
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#0D5C43]">
                    {institution.subjudul}
                  </p>
                  <h2 className="text-2xl font-bold text-black mt-0.5">
                    {institution.namaInstansi}
                  </h2>
                </div>

                <div className="mt-5 flex flex-col items-center text-center">
                  <p className="text-sm font-medium text-[#14201B]">
                    Pindai Kode QR untuk Mengisi Buku Tamu Digital
                  </p>
                  <div className="mt-4 p-4 bg-white border border-[#DCE5DF] rounded-2xl">
                    <img
                      src={qrDataUrl}
                      alt={`Kode QR Buku Tamu ${institution.namaInstansi}`}
                      className="w-64 h-64 block"
                    />
                  </div>
                  <p className="mt-3 text-xs text-[#4A5B53]">
                    Tanpa perlu login atau membuat akun.
                  </p>
                  <p className="mt-1.5 text-[11px] font-mono text-[#0D5C43] break-all px-2">
                    {targetUrl}
                  </p>
                  <p className="mt-2 text-[11px] text-[#61736B] leading-relaxed">
                    {institution.alamat}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-[#EBF0EC] flex flex-wrap items-center justify-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#14201B] bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg hover:bg-[#EEF3F0] transition-colors"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#0D5C43]" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin Tautan</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPoster}
                    disabled={downloading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#14201B] bg-[#F8FAF9] border border-[#CFDAD3] rounded-lg hover:bg-[#EEF3F0] disabled:opacity-50 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloading ? 'Menyiapkan...' : 'Unduh Poster PNG'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0D5C43] rounded-lg hover:bg-[#094331] transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
