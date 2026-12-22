interface TwiggyLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export function TwiggyLogo({ size = 'md' }: TwiggyLogoProps) {
  const dims =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg'
      : size === 'lg'
        ? 'h-12 w-12 rounded-2xl'
        : 'h-10 w-10 rounded-xl';

  return (
    <img
      src="/images/twiggy-icon.png"
      alt="Twiggy"
      className={`shrink-0 object-cover transition-transform duration-200 group-hover:scale-105 ${dims}`}
    />
  );
}
