interface VondicLogoProps {
  size?: number;
}

export function VondicLogo({ size = 34 }: VondicLogoProps) {
  return (
    <img
      src="/logo.png"
      alt="Vondic"
      width={size}
      height={size}
      className="rounded-xl object-cover shadow-sm"
      style={{ width: size, height: size }}
    />
  );
}
