import { useEffect, useState } from "react";
import QRCode from "qrcode";

interface QrCodeImgProps {
  value: string;
  size?: number;
  className?: string;
}

export function QrCodeImg({ value, size = 128, className = "" }: QrCodeImgProps) {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value || "GH-EMPTY", {
      width: size,
      margin: 1,
      color: { dark: "#0F172A", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 text-[10px] font-mono text-slate-400 ${className}`}
        style={{ width: size, height: size }}
      >
        QR
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR code for ${value}`}
      width={size}
      height={size}
      className={`rounded border border-slate-200 bg-white ${className}`}
    />
  );
}
